import { Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { db } from '../db';
import { tokenService } from '../services/tokenService';
import { enqueueOrderForIvr } from '../services/ivrService';
import {
  calculateImportLineMetrics,
  isImporterProductRecord,
  roundMoney,
  ShippingMethod,
} from '../../src/utils/importShipping';
import {
  deliverySettingsService,
  DeliverySettingsConfig,
} from '../../src/services/deliverySettings';
import { locationService } from '../services/locationService';

export function getServerDeliverySettings(): DeliverySettingsConfig {
  try {
    return locationService.getSyncedDeliverySettings({ configuredOnly: true });
  } catch (err) {
    console.warn('Could not read synced delivery settings, using fallback:', err);
    const settingsFile = path.join(process.cwd(), 'data', 'platform_settings.json');
    try {
      if (fs.existsSync(settingsFile)) {
        const raw = fs.readFileSync(settingsFile, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed?.deliverySettings && Array.isArray(parsed.deliverySettings.district_base_rates)) {
          return {
            global_extra_per_kg: Number(parsed.deliverySettings.global_extra_per_kg ?? 30),
            district_base_rates: parsed.deliverySettings.district_base_rates,
            updated_at: parsed.deliverySettings.updated_at || new Date().toISOString(),
          };
        }
      }
    } catch {}
    return deliverySettingsService.getSettings();
  }
}

// Strict In-Flight Checkout Lock Map (prevents concurrent double-click race conditions)
const inFlightCheckouts = new Map<string, Promise<{ status: number; body: any }>>();

export async function handleCheckout(req: Request, res: Response) {
  try {
    // 1. Strict Backend Authentication Guard for Checkout API
    const token =
      req.cookies?.access_token ||
      (req.headers['authorization']?.startsWith('Bearer ')
        ? req.headers['authorization'].substring(7)
        : undefined);
    let authUser = null;
    if (token) {
      const payload = tokenService.verifyAccessToken(token);
      if (payload) {
        authUser = db.findUserById(payload.userId);
      }
    }

    if (!authUser) {
      return res.status(401).json({
        success: false,
        error: 'Authentication required. Please sign in or register to place an order.',
        code: 'AUTH_REQUIRED',
      });
    }

    if (authUser.role !== 'admin' && authUser.is_banned) {
      return res.status(403).json({
        success: false,
        error: authUser.ban_reason || 'Your account has been banned by Admin.',
        code: 'ACCOUNT_BANNED',
      });
    }

    const idempotencyKey = (
      req.headers['x-idempotency-key'] ||
      req.body.idempotency_key ||
      req.body.idempotencyKey ||
      ''
    )
      .toString()
      .trim()
      .slice(0, 128);

    const {
      cart = [],
      items = [],
      selectedDistrict = 'Dhaka',
      selectedThana,
      buyer_thana,
      thana,
      paymentMethod,
      payment_method,
      paymentGateway,
      payment_gateway,
      paymentChoice = 'advance', // 'advance' | 'full'
      senderNumber = '',
      sender_number,
      transactionId = '',
      transaction_id,
      coupon_code,
      couponCode,
    } = req.body;

    const requestedThana = String(selectedThana || buyer_thana || thana || '').trim();
    const locationCheck = locationService.validateCheckoutLocation({
      districtInput: selectedDistrict,
      thanaInput: requestedThana,
    });
    if (locationCheck.valid === false) {
      return res.status(400).json({
        success: false,
        error: locationCheck.error,
        code: 'INVALID_DELIVERY_LOCATION',
      });
    }
    const validatedDistrictName = locationCheck.district.name;
    const validatedThanaName = locationCheck.thanaName || requestedThana || undefined;

    // 2. Strict Real Customer Input Validation
    const buyerName = (req.body.buyer_name || req.body.customerName || authUser.name || '').toString().trim();
    if (!buyerName || buyerName.length < 2) {
      return res.status(400).json({
        success: false,
        error: 'Full customer name is required.',
      });
    }

    const deliveryAddress = (req.body.delivery_address || req.body.deliveryAddress || '').toString().trim();
    if (!deliveryAddress || deliveryAddress.length < 5) {
      return res.status(400).json({
        success: false,
        error: 'Full delivery address is required.',
      });
    }

    const rawPhone = (req.body.buyer_phone || req.body.phone || req.body.customerPhone || authUser.phone || '')
      .toString()
      .trim();
    const cleanPhone = rawPhone.replace(/[\s-]/g, '');
    if (!cleanPhone || !/^(?:\+?8801|01)[3-9]\d{8}$/.test(cleanPhone)) {
      return res.status(400).json({
        success: false,
        error: 'Valid Bangladeshi mobile phone number is required.',
      });
    }
    const buyerPhone = cleanPhone;

    // Cart Item Validation (integer quantity check; no partial cartons/pieces allowed)
    const orderItems = cart.length > 0 ? cart : items;
    if (!Array.isArray(orderItems) || orderItems.length === 0) {
      return res.status(400).json({ success: false, error: 'Your cart is empty. No products were selected.' });
    }

    for (const rawItem of orderItems) {
      const prod = rawItem.product || rawItem;
      const pid = String(prod?.id || rawItem?.product_id || '').trim();
      const qty = Number(rawItem?.quantity);
      if (!pid || !Number.isFinite(qty) || !Number.isInteger(qty) || qty < 1) {
        return res.status(400).json({
          success: false,
          error: 'Order item quantity must be a whole number of at least 1 (partial quantities are not allowed).',
        });
      }
    }

    const rawReqIdCheck = req.body.id ? String(req.body.id).trim() : '';
    if (rawReqIdCheck && db.isSyntheticOrderId(rawReqIdCheck)) {
      return res.status(400).json({
        success: false,
        error: 'Dummy or synthetic order IDs are not permitted.',
      });
    }

    // Strict Coupon Validation on Server
    let verifiedCouponObj: any = null;
    const appliedCouponCode = (coupon_code || couponCode || req.body.coupon_code || req.body.couponCode || '')
      .toString()
      .trim()
      .toUpperCase();
    if (appliedCouponCode) {
      try {
        const couponObj = db.findCouponByCode(appliedCouponCode);
        if (!couponObj) {
          return res.status(400).json({
            success: false,
            error: `Coupon "${appliedCouponCode}" does not exist or has been deleted.`,
          });
        }

        if (couponObj.status === 'inactive') {
          return res.status(400).json({
            success: false,
            error: `Coupon "${appliedCouponCode}" is currently inactive. No discount or free shipping applies.`,
          });
        }

        const todayDateStr = new Date().toISOString().split('T')[0];
        if (couponObj.status === 'expired' || (couponObj.expiryDate && todayDateStr > couponObj.expiryDate)) {
          return res.status(400).json({
            success: false,
            error: `Coupon "${appliedCouponCode}" has expired.`,
          });
        }

        if (couponObj.popupDeadlineHours) {
          const userJoinTime = authUser.created_at ? new Date(authUser.created_at).getTime() : 0;
          const couponCreatedTime = new Date(couponObj.created_at || Date.now()).getTime();
          const baseTime = couponObj.firstOrderOnly && userJoinTime ? userJoinTime : couponCreatedTime;
          const hoursElapsed = (Date.now() - baseTime) / (3600 * 1000);
          if (hoursElapsed > couponObj.popupDeadlineHours) {
            return res.status(400).json({
              success: false,
              error: `Coupon "${appliedCouponCode}" offer validity window (${couponObj.popupDeadlineHours} hours) has expired.`,
            });
          }
        }

        if (couponObj.firstOrderOnly) {
          const allOrders = db.getAllOrders();
          const hasExistingOrder = allOrders.some(
            (o: any) =>
              o.buyer_id === authUser.id ||
              (authUser.customer_id && o.buyer_customer_id === authUser.customer_id) ||
              o.buyer_phone === buyerPhone ||
              o.sender_number === buyerPhone
          );
          if (hasExistingOrder) {
            return res.status(400).json({
              success: false,
              error: `Coupon "${appliedCouponCode}" is valid for new customers on their first order only.`,
            });
          }
        }

        verifiedCouponObj = couponObj;
      } catch (couponErr) {
        console.error('Server-side coupon validation error:', couponErr);
      }
    }

    const resolvedTransactionId = (
      req.body.transaction_id ||
      req.body.transactionId ||
      req.body.trx_id ||
      req.body.trxId ||
      transactionId ||
      transaction_id ||
      ''
    )
      .toString()
      .trim()
      .toUpperCase();

    const resolvedSenderNumber = (
      req.body.sender_number ||
      req.body.senderNumber ||
      req.body.payment_sender_account ||
      req.body.paymentSenderAccount ||
      req.body.sender_phone ||
      req.body.senderPhone ||
      senderNumber ||
      sender_number ||
      ''
    )
      .toString()
      .trim();

    const rawGateway = (
      req.body.payment_gateway ||
      req.body.paymentGateway ||
      req.body.payment_method ||
      req.body.paymentMethod ||
      payment_gateway ||
      paymentGateway ||
      payment_method ||
      paymentMethod ||
      ''
    )
      .toString()
      .trim();

    const settingsFile = path.join(process.cwd(), 'data', 'platform_settings.json');
    let minAdvancePercent = 20;
    let allowFullPayment = true;
    try {
      if (fs.existsSync(settingsFile)) {
        const raw = fs.readFileSync(settingsFile, 'utf-8');
        const parsed = JSON.parse(raw);
        if (parsed?.advancePayment?.minAdvancePercent !== undefined) {
          minAdvancePercent = Number(parsed.advancePayment.minAdvancePercent) || 20;
        }
        if (parsed?.advancePayment?.allowFullPayment !== undefined) {
          allowFullPayment = Boolean(parsed.advancePayment.allowFullPayment);
        }
      }
    } catch (_) {}

    // 3. Strict Backend Authoritative Scan: Product lookup, MOQ enforcement, Import Shipping calculation
    let hasWholesaleOrImport = false;
    let wholesaleCount = 0;
    let importCount = 0;

    const dbProducts = db.getAllProducts();
    const serverCartItems: any[] = [];
    const resolvedItemsMeta: {
      raw: any;
      prod: any;
      dbProd: any;
      authoritativeProd: any;
      qty: number;
      isImporter: boolean;
      importMetrics: ReturnType<typeof calculateImportLineMetrics> | null;
    }[] = [];

    for (const rawItem of orderItems) {
      const prod = rawItem.product || rawItem;
      const prodId = String(prod?.id || rawItem?.product_id || '').trim();
      const dbProd = dbProducts.find((p) => p.id === prodId);
      const authoritativeProd: any = dbProd || prod;
      const qty = Math.floor(Number(rawItem?.quantity));

      if (dbProd) {
        if (dbProd.status === 'draft' || dbProd.status === 'archived') {
          return res.status(400).json({
            success: false,
            error: `"${dbProd.title}" is currently unavailable for purchase.`,
            code: 'PRODUCT_UNAVAILABLE',
          });
        }
        const currentStock = Math.max(0, Math.floor(Number(dbProd.stock || 0)));
        if (currentStock <= 0 || dbProd.status === 'out_of_stock') {
          return res.status(400).json({
            success: false,
            error: `"${dbProd.title}" is currently Out of Stock.`,
            code: 'OUT_OF_STOCK',
          });
        }
        if (qty > currentStock) {
          return res.status(400).json({
            success: false,
            error: `Only ${currentStock} ${isImporterProductRecord(dbProd) && dbProd.packaging_type === 'per_carton' ? 'cartons' : 'units'} remaining for "${dbProd.title}".`,
            code: 'INSUFFICIENT_STOCK',
          });
        }
      }

      const segment = String(authoritativeProd?.segment || authoritativeProd?.vendor_type || '').toLowerCase();
      const vType = String(authoritativeProd?.vendor_type || '').toLowerCase();
      const isImporter = isImporterProductRecord(authoritativeProd) || segment === 'import';
      const isWholesale = !isImporter && (segment === 'wholesale' || vType.includes('wholesal'));

      if (isImporter) {
        hasWholesaleOrImport = true;
        importCount++;

        const requestedMethodRaw =
          rawItem?.selected_shipping_method ||
          rawItem?.selectedShippingMethod ||
          prod?.selectedShippingMethod ||
          undefined;
        const requestedMethod =
          requestedMethodRaw !== undefined
            ? (String(requestedMethodRaw).trim().toLowerCase() as ShippingMethod)
            : undefined;

        const importMetrics = calculateImportLineMetrics(authoritativeProd, qty, requestedMethod);

        if (!importMetrics.isMoqValid) {
          return res.status(400).json({
            success: false,
            error: `"${authoritativeProd.title || 'Import Product'}" requires a minimum order quantity (MOQ) of ${importMetrics.minimumOrderQuantity} ${importMetrics.minimumOrderUnit}.`,
            code: 'MOQ_NOT_MET',
          });
        }

        if (importMetrics.isSmartConfigured && importMetrics.requestedMethodInvalid) {
          return res.status(400).json({
            success: false,
            error: `Selected shipping method "${requestedMethodRaw}" is not enabled for "${authoritativeProd.title || 'Import Product'}".`,
            code: 'INVALID_SHIPPING_METHOD',
          });
        }

        serverCartItems.push({
          product: {
            ...authoritativeProd,
            segment: 'import',
            vendor_type: 'Importer',
          },
          quantity: qty,
          selectedShippingMethod:
            importMetrics.selectedShippingMethod === 'legacy'
              ? undefined
              : importMetrics.selectedShippingMethod,
        });

        resolvedItemsMeta.push({
          raw: rawItem,
          prod,
          dbProd,
          authoritativeProd,
          qty,
          isImporter: true,
          importMetrics,
        });
      } else if (isWholesale) {
        hasWholesaleOrImport = true;
        wholesaleCount++;

        const minMoq = Math.max(1, Math.floor(Number(authoritativeProd?.moq ?? 1) || 1));
        if (qty < minMoq) {
          return res.status(400).json({
            success: false,
            error: `"${authoritativeProd.title || 'Wholesale Product'}" requires a minimum order quantity (MOQ) of ${minMoq} units.`,
            code: 'MOQ_NOT_MET',
          });
        }

        serverCartItems.push({
          product: authoritativeProd,
          quantity: qty,
        });
        resolvedItemsMeta.push({
          raw: rawItem,
          prod,
          dbProd,
          authoritativeProd,
          qty,
          isImporter: false,
          importMetrics: null,
        });
      } else {
        serverCartItems.push({
          product: authoritativeProd,
          quantity: qty,
        });
        resolvedItemsMeta.push({
          raw: rawItem,
          prod,
          dbProd,
          authoritativeProd,
          qty,
          isImporter: false,
          importMetrics: null,
        });
      }
    }

    const requiresAdvance = hasWholesaleOrImport;
    const isFullPaymentChosen = requiresAdvance && paymentChoice === 'full' && allowFullPayment;

    const resolvedGatewayName = !requiresAdvance
      ? 'Cash on Delivery'
      : rawGateway.toLowerCase().includes('nagad')
      ? 'Nagad Gateway'
      : rawGateway.toLowerCase().includes('rocket')
      ? 'DBBL Rocket'
      : rawGateway.toLowerCase().includes('bank')
      ? 'Bank Transfer'
      : rawGateway.toLowerCase().includes('bkash') ||
        rawGateway === 'bKash Escrow Advance' ||
        rawGateway === 'bKash Escrow' ||
        !rawGateway
      ? 'bKash Direct'
      : rawGateway;

    if (requiresAdvance) {
      if (!resolvedTransactionId || resolvedTransactionId.length < 4) {
        return res.status(400).json({
          success: false,
          error: 'A valid Transaction ID (TrxID) is required for Wholesale and Import advance payments.',
        });
      }
      const cleanSender = resolvedSenderNumber.replace(/[\s-]/g, '');
      if (!cleanSender || cleanSender.length < 10) {
        return res.status(400).json({
          success: false,
          error: 'Payment sender phone or account number is required.',
        });
      }
    }

    // 4. Authoritative Server Subtotal, Import Shipping, Bangladesh Delivery & Discount Computation
    const totalProductPrice = roundMoney(
      resolvedItemsMeta.reduce((sum, entry) => {
        const unitPrice = Number(entry.authoritativeProd?.price ?? 0);
        return sum + (Number.isFinite(unitPrice) && unitPrice > 0 ? unitPrice * entry.qty : 0);
      }, 0)
    );

    if (!Number.isFinite(totalProductPrice) || totalProductPrice <= 0) {
      return res.status(400).json({
        success: false,
        error: 'Order product subtotal must be greater than zero.',
      });
    }

    const serverDeliverySettings = getServerDeliverySettings();
    const serverDeliverySummary = deliverySettingsService.calculateCheckoutDelivery(
      serverCartItems,
      validatedDistrictName,
      serverDeliverySettings
    );

    let verifiedDiscountAmount = 0;
    let verifiedIsFreeShipping = false;
    if (verifiedCouponObj) {
      const minPurchase = Number(verifiedCouponObj.min_purchase ?? verifiedCouponObj.minPurchase ?? 0);
      if (minPurchase > 0 && totalProductPrice < minPurchase) {
        return res.status(400).json({
          success: false,
          error: `Coupon "${verifiedCouponObj.code}" requires minimum order subtotal of ৳${minPurchase.toLocaleString()}.`,
        });
      }
      const dType = String(verifiedCouponObj.discount_type || verifiedCouponObj.discountType || 'percentage');
      const cVal = Number(verifiedCouponObj.value || 0);
      const maxDisc = Number(verifiedCouponObj.max_discount ?? verifiedCouponObj.maxDiscount ?? 0);
      if (dType === 'free_shipping') {
        verifiedIsFreeShipping = true;
      } else if (dType === 'percentage') {
        let disc = Math.round((totalProductPrice * cVal) / 100);
        if (maxDisc > 0 && disc > maxDisc) disc = maxDisc;
        verifiedDiscountAmount = disc;
      } else if (dType === 'fixed') {
        verifiedDiscountAmount = Math.min(totalProductPrice, cVal);
      }
    }

    const totalImportShippingCost = roundMoney(serverDeliverySummary.totalImportCost);
    const totalBdDeliveryCharge = verifiedIsFreeShipping ? 0 : roundMoney(serverDeliverySummary.totalBdDeliveryCharge);
    const calculatedTotal = Math.max(
      0,
      roundMoney(totalProductPrice - verifiedDiscountAmount + totalBdDeliveryCharge + totalImportShippingCost)
    );

    if (!Number.isFinite(calculatedTotal) || calculatedTotal <= 0) {
      return res.status(400).json({
        success: false,
        error: 'Order total must be greater than zero.',
      });
    }

    const activeAdvancePercent = requiresAdvance ? (minAdvancePercent || 20) : 0;
    const calculatedAdvanceAmount = requiresAdvance ? Math.round((calculatedTotal * activeAdvancePercent) / 100) : 0;

    const finalPaidAmount = !requiresAdvance
      ? 0
      : isFullPaymentChosen
      ? calculatedTotal
      : calculatedAdvanceAmount;

    const finalDueAmount = !requiresAdvance
      ? calculatedTotal
      : isFullPaymentChosen
      ? 0
      : Math.max(0, roundMoney(calculatedTotal - finalPaidAmount));

    const random8 = Math.floor(10000000 + Math.random() * 90000000);
    const rawReqId = req.body.id ? String(req.body.id).trim() : '';
    const orderId = rawReqId
      ? rawReqId.startsWith('#AR')
        ? rawReqId
        : rawReqId.startsWith('AR')
        ? `#${rawReqId}`
        : `#AR${random8}`
      : `#AR${random8}`;

    const orderSegment = hasWholesaleOrImport
      ? importCount > 0
        ? 'import'
        : 'wholesale'
      : 'retail';

    const formattedItems = resolvedItemsMeta.map(({ raw, prod, dbProd, authoritativeProd, qty, isImporter, importMetrics }) => {
      const prodId = String(authoritativeProd?.id || raw.product_id || `prod_${Date.now()}`);
      const selectedColor = String(raw.selected_color ?? raw.selectedColor ?? '').trim() || undefined;
      const selectedSize = String(raw.selected_size ?? raw.selectedSize ?? '').trim() || undefined;
      let selectedColorHex = String(raw.selected_color_hex ?? raw.selectedColorHex ?? '').trim() || undefined;
      if (selectedColor && !selectedColorHex) {
        let candidateColors: any[] = [];
        if (Array.isArray(authoritativeProd?.colors)) {
          candidateColors = authoritativeProd.colors;
        } else if (dbProd && typeof (dbProd as any).colors_json === 'string') {
          try {
            const parsed = JSON.parse((dbProd as any).colors_json);
            if (Array.isArray(parsed)) candidateColors = parsed;
          } catch {
            // ignore
          }
        }
        const matchedColor = candidateColors.find(
          (c) => c && String(c.name || '').trim().toLowerCase() === selectedColor.toLowerCase()
        );
        if (matchedColor?.hex) {
          selectedColorHex = String(matchedColor.hex).trim();
        }
      }
      return {
        product_id: prodId,
        title: authoritativeProd?.title || prod?.title || raw.title || 'Product Item',
        quantity: qty,
        price: Number(authoritativeProd?.price ?? 0) || 0,
        seller_id: dbProd?.seller_id || prod?.seller?.id || prod?.seller_id || raw.seller_id || 'usr_demo_seller',
        seller_name: dbProd?.seller_name || prod?.seller?.name || raw.seller_name,
        shop_id: prod?.shop_id || raw.shop_id,
        image: dbProd?.image_url || prod?.image || prod?.image_url || raw.image || '',
        segment: isImporter
          ? 'import'
          : prod?.segment || (dbProd?.vendor_type ? String(dbProd.vendor_type).toLowerCase() : 'retail'),
        vendor_type: dbProd?.vendor_type || prod?.vendor_type || raw.vendor_type,
        weight_kg: isImporter && importMetrics
          ? importMetrics.effectiveUnitOrCartonWeightKg
          : Number(authoritativeProd?.weight_kg ?? 0.5),
        ...(selectedColor ? { selected_color: selectedColor } : {}),
        ...(selectedColor && selectedColorHex ? { selected_color_hex: selectedColorHex } : {}),
        ...(selectedSize ? { selected_size: selectedSize } : {}),
        ...(isImporter && importMetrics
          ? {
              ...importMetrics.snapshot,
              import_cost: importMetrics.snapshot.import_shipping_cost,
            }
          : {}),
      };
    });

    const paymentMethodCalculated = resolvedGatewayName;
    const paymentStatus = !requiresAdvance ? 'pending' : 'advance_pending';
    const initialStatus =
      requiresAdvance || orderSegment === 'wholesale' || orderSegment === 'import'
        ? 'pending_for_advance'
        : 'pending';

    const initialIvrStatus = requiresAdvance ? 'pending_advance_verification' : 'pending_call';
    const initialIvrNotes = requiresAdvance
      ? `Wholesale/Import order placed (${resolvedGatewayName}). Advance payment (৳${finalPaidAmount.toLocaleString()}) recorded with TrxID: ${resolvedTransactionId}. Sender: ${resolvedSenderNumber}. Awaiting Admin verification.`
      : 'Retail Cash on Delivery order placed by verified customer. Ready for manual confirmation.';

    const normalizedItemSig = formattedItems
      .map(
        (i: any) =>
          `${String(i.product_id).trim()}:${i.selected_color || ''}:${i.selected_size || ''}:${i.selected_shipping_method || ''}:${i.quantity}`
      )
      .sort()
      .join('|');
    const keyLockId = idempotencyKey ? `key:${authUser.id}:${idempotencyKey}` : null;
    const fpLockId = `fp:${authUser.id}:${buyerPhone}:${Math.round(calculatedTotal)}:${normalizedItemSig}`;

    const existingFlight = (keyLockId && inFlightCheckouts.get(keyLockId)) || inFlightCheckouts.get(fpLockId);
    if (existingFlight) {
      const inFlightResult = await existingFlight;
      return res.status(inFlightResult.status).json({
        ...inFlightResult.body,
        duplicatePrevented: true,
      });
    }

    const executionPromise = (async (): Promise<{ status: number; body: any }> => {
      const orderCreatedAtIso = new Date().toISOString();
      const combinedShippingAndImportCost = roundMoney(totalBdDeliveryCharge + totalImportShippingCost);
      const isCodOrder = !requiresAdvance;
      const commissionBreakdown = db.calculateOrderCommissionBreakdown({
        items: formattedItems,
        orderCreatedAt: orderCreatedAtIso,
        isCod: isCodOrder,
        deliveryFee: totalBdDeliveryCharge,
        fallbackTotalAmount: calculatedTotal,
      });

      const { order: createdOrder, duplicatePrevented } = db.createOrderWithInventoryStrict({
        id: orderId,
        idempotency_key: idempotencyKey || undefined,
        buyer_id: authUser.id,
        buyer_name: buyerName,
        buyer_customer_id: authUser.customer_id || req.body.buyer_customer_id || 'CUST-10001',
        buyer_phone: buyerPhone,
        buyer_address: deliveryAddress,
        buyer_district: validatedDistrictName,
        ...(validatedThanaName ? { buyer_thana: validatedThanaName } : {}),
        items: formattedItems,
        total_product_price: totalProductPrice,
        total_import_shipping_cost: totalImportShippingCost,
        total_bd_delivery_charge: totalBdDeliveryCharge,
        base_charge: verifiedIsFreeShipping ? 0 : serverDeliverySummary.totalBaseCharge,
        weight_charge: verifiedIsFreeShipping ? 0 : serverDeliverySummary.totalWeightCharge,
        total_weight_kg: serverDeliverySummary.totalWeightKg,
        final_delivery_charge: totalBdDeliveryCharge,
        grand_total: calculatedTotal,
        total_amount: calculatedTotal,
        sale_amount: commissionBreakdown.sale_amount,
        shipping_cost: combinedShippingAndImportCost,
        is_cod: isCodOrder,
        marketplace_commission_type: commissionBreakdown.marketplace_commission_type,
        marketplace_commission_percent: commissionBreakdown.marketplace_commission_percent,
        marketplace_commission_amount: commissionBreakdown.marketplace_commission_amount,
        commission_free_applied: commissionBreakdown.commission_free_applied,
        cod_fee: commissionBreakdown.cod_fee,
        cod_commission_amount: commissionBreakdown.cod_commission_amount,
        seller_earnings: commissionBreakdown.seller_earnings,
        payment_method: paymentMethodCalculated,
        paymentMethod: paymentMethodCalculated,
        payment_gateway: paymentMethodCalculated,
        paymentGateway: paymentMethodCalculated,
        payment_choice: isFullPaymentChosen ? 'full' : requiresAdvance ? 'advance' : 'cod',
        sender_number: requiresAdvance ? resolvedSenderNumber : undefined,
        senderNumber: requiresAdvance ? resolvedSenderNumber : undefined,
        payment_sender_account: requiresAdvance ? resolvedSenderNumber : undefined,
        paymentSenderAccount: requiresAdvance ? resolvedSenderNumber : undefined,
        sender_phone: requiresAdvance ? resolvedSenderNumber : undefined,
        senderPhone: requiresAdvance ? resolvedSenderNumber : undefined,
        transaction_id: requiresAdvance ? resolvedTransactionId : undefined,
        transactionId: requiresAdvance ? resolvedTransactionId : undefined,
        trx_id: requiresAdvance ? resolvedTransactionId : undefined,
        trxId: requiresAdvance ? resolvedTransactionId : undefined,
        payment_status: paymentStatus,
        is_advance_paid: requiresAdvance,
        requires_advance: requiresAdvance,
        advance_percent: activeAdvancePercent,
        advance_amount: calculatedAdvanceAmount,
        paid_amount: finalPaidAmount,
        due_amount: finalDueAmount,
        order_segment: orderSegment,
        coupon_code: verifiedCouponObj ? verifiedCouponObj.code : undefined,
        couponCode: verifiedCouponObj ? verifiedCouponObj.code : undefined,
        coupon_discount: verifiedDiscountAmount,
        applied_discount: verifiedDiscountAmount,
        is_free_shipping: verifiedIsFreeShipping,
        coupon_funded_by: verifiedCouponObj ? (verifiedCouponObj.funded_by || verifiedCouponObj.fundedBy) : undefined,
        ivr_status: initialIvrStatus,
        ivr_notes: initialIvrNotes,
        status: initialStatus,
      });

      if (!duplicatePrevented) {
        const finalAppliedCode = (coupon_code || couponCode || req.body.coupon_code || req.body.couponCode || '')
          .toString()
          .trim()
          .toUpperCase();
        if (finalAppliedCode) {
          db.recordCouponUsage(finalAppliedCode);
        }

        if (!requiresAdvance || orderSegment === 'retail') {
          enqueueOrderForIvr(createdOrder.id, buyerPhone).catch((err) => {
            console.error('Auto IVR enqueue error for retail order:', err);
          });
          db.notifyAdmins(
            'New Order Awaiting Confirmation Call',
            `Retail Order #${createdOrder.id} for customer ${buyerName} (${buyerPhone}) queued for IVR verification call.`,
            'alert',
            'confirmation-calls'
          );
        } else if (requiresAdvance) {
          db.notifyAdmins(
            'New Advance Payment Order Placed',
            `Order #${createdOrder.id} (${resolvedGatewayName}) awaiting advance payment verification (৳${finalPaidAmount.toLocaleString()}). TrxID: ${resolvedTransactionId}`,
            'payment',
            'advance-payment-orders'
          );
        }
      }

      return {
        status: 200,
        body: {
          success: true,
          order: createdOrder,
          duplicatePrevented,
          message: !requiresAdvance
            ? 'Order placed successfully! Our team will contact you shortly.'
            : isFullPaymentChosen
            ? '100% full payment order submitted successfully. It will be processed after admin verification.'
            : `Order submitted with advance payment (৳${finalPaidAmount.toLocaleString()}, TrxID: ${resolvedTransactionId}). Processing will begin after admin verification.`,
        },
      };
    })();

    if (keyLockId) inFlightCheckouts.set(keyLockId, executionPromise);
    inFlightCheckouts.set(fpLockId, executionPromise);

    try {
      const result = await executionPromise;
      return res.status(result.status).json(result.body);
    } finally {
      if (keyLockId) inFlightCheckouts.delete(keyLockId);
      inFlightCheckouts.delete(fpLockId);
    }
  } catch (err: any) {
    if (err?.name === 'InventoryError' || err?.statusCode === 400) {
      return res.status(400).json({
        success: false,
        error: err.message,
        code: err.code || 'OUT_OF_STOCK',
      });
    }
    console.error('Checkout processing error:', err);
    res.status(500).json({ success: false, error: 'Internal server error during checkout processing.' });
  }
}
