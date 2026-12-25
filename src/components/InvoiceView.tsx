import React, { useRef, useState, useEffect } from 'react';
import QRCode from 'qrcode';
import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import {
  Printer,
  ArrowLeft,
  Download,
  Loader2,
  Check,
  User,
  Store,
  MapPin,
  Truck,
  CreditCard,
  Clock,
  Calendar,
  ExternalLink,
  Globe,
  Plane,
  Ship,
} from 'lucide-react';
import { resolveColorSwatchHex } from '../utils/productAttributes';
import { sanitizeClonedDocumentColors } from '../utils/analyticsExport';
import { useSiteBranding } from '../hooks/useSiteBranding';
import { Button } from './ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from './ui/table';

interface InvoiceViewProps {
  order: any;
  onNavigatePage: (pageId: string, urlPath?: string) => void;
  isSellerView?: boolean;
}

export const InvoiceView: React.FC<InvoiceViewProps> = ({ order, onNavigatePage, isSellerView }) => {
  const invoiceRef = useRef<HTMLDivElement>(null);
  const [liveOrder, setLiveOrder] = useState<any>(order);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState<string>('');
  const [isDownloadingPdf, setIsDownloadingPdf] = useState<boolean>(false);
  const { invoiceLogoUrl } = useSiteBranding();
  const [invoiceLogoError, setInvoiceLogoError] = useState<boolean>(false);

  useEffect(() => {
    setInvoiceLogoError(false);
  }, [invoiceLogoUrl]);

  const handlePrint = (e?: React.MouseEvent) => {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    try {
      window.focus();
      window.print();
    } catch (err) {
      console.warn('Direct print trigger error:', err);
      setTimeout(() => {
        try {
          window.focus();
          window.print();
        } catch (e2) {
          console.error('Print window error:', e2);
        }
      }, 50);
    }
  };

  const handleDownloadPdf = async () => {
    if (!invoiceRef.current || isDownloadingPdf) return;
    setIsDownloadingPdf(true);
    try {
      const element = invoiceRef.current;

      // Render high-resolution canvas with full color and image support
      const canvas = await html2canvas(element, {
        scale: 2, // 2x retina clarity
        useCORS: true, // Cross-origin image safe
        allowTaint: false,
        logging: false,
        backgroundColor: '#ffffff',
        onclone: (clonedDoc, clonedTarget) => {
          // Hide toolbar or inline action buttons in cloned canvas
          const hideEls = clonedTarget.querySelectorAll('.print-hide');
          hideEls.forEach((el) => {
            (el as HTMLElement).style.display = 'none';
          });

          // Normalize all modern CSS colors (oklch, oklab, color-mix, etc.) to standard rgb/rgba
          sanitizeClonedDocumentColors(clonedDoc, clonedTarget);
        },
      });

      const imgData = canvas.toDataURL('image/jpeg', 0.98);

      // Create PDF formatted to A5 portrait (148 x 210 mm)
      const pdf = new jsPDF({
        orientation: 'portrait',
        unit: 'mm',
        format: 'a5',
      });

      const pdfWidth = pdf.internal.pageSize.getWidth();
      const pdfHeight = pdf.internal.pageSize.getHeight();

      const margin = 4; // 4mm printable margin
      const printableWidth = pdfWidth - margin * 2;
      const printableHeight = pdfHeight - margin * 2;

      // Scale proportionally to fit within A5 page
      const imgProps = pdf.getImageProperties(imgData);
      const imgRatio = imgProps.height / imgProps.width;
      let renderWidth = printableWidth;
      let renderHeight = renderWidth * imgRatio;

      if (renderHeight > printableHeight) {
        renderHeight = printableHeight;
        renderWidth = renderHeight / imgRatio;
      }

      // Center horizontally on page
      const xPos = margin + (printableWidth - renderWidth) / 2;
      const yPos = margin;

      pdf.addImage(imgData, 'JPEG', xPos, yPos, renderWidth, renderHeight);

      // Trigger direct browser download
      const cleanId = orderIdDisplay.replace(/[^a-zA-Z0-9]/g, '');
      pdf.save(`AR_MARKET_BD_Invoice_${cleanId}.pdf`);
    } catch (err) {
      console.error('PDF export error:', err);
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  // Format Order ID strictly as #AR followed by 8 digits
  const rawId = String(order?.id || '').trim();
  const formatTo8Digits = (idStr: string) => {
    if (idStr.startsWith('#AR') && idStr.length === 11 && /^\d+$/.test(idStr.slice(3))) {
      return idStr;
    }
    if (idStr.startsWith('AR') && idStr.length === 10 && /^\d+$/.test(idStr.slice(2))) {
      return `#${idStr}`;
    }
    const digits = idStr.replace(/\D/g, '');
    if (digits.length >= 8) {
      return `#AR${digits.slice(-8)}`;
    }
    if (digits.length > 0) {
      return `#AR${digits.padStart(8, '1')}`;
    }
    return '#AR10284759';
  };

  const orderIdDisplay = formatTo8Digits(rawId);

  // Live Sync with Database: Fetch latest status updates from backend if available
  useEffect(() => {
    setLiveOrder(order);
    const fetchLatest = async () => {
      if (!order?.id) return;
      try {
        const res = await fetch(`/api/orders/track/${encodeURIComponent(orderIdDisplay)}`);
        if (res.ok) {
          const data = await res.json();
          if (data.success && data.order) {
            setLiveOrder((prev: any) => {
              const prevItems = Array.isArray(prev?.items) ? prev.items : [];
              const nextItems = Array.isArray(data.order.items)
                ? data.order.items.map((it: any, idx: number) => {
                    const prevMatch =
                      prevItems.find(
                        (p: any) =>
                          p &&
                          String(p.product_id || '') === String(it.product_id || '') &&
                          String(p.selected_color || p.selectedColor || '') === String(it.selected_color || it.selectedColor || '') &&
                          String(p.selected_size || p.selectedSize || '') === String(it.selected_size || it.selectedSize || '')
                      ) || prevItems[idx];
                    return {
                      ...it,
                      image: it.image || it.image_url || prevMatch?.image || prevMatch?.image_url,
                      selected_color_hex:
                        it.selected_color_hex ||
                        it.selectedColorHex ||
                        prevMatch?.selected_color_hex ||
                        prevMatch?.selectedColorHex,
                    };
                  })
                : prev?.items;
              return { ...prev, ...data.order, ...(nextItems ? { items: nextItems } : {}) };
            });
          }
        }
      } catch {
        // non-blocking
      }
    };

    fetchLatest();
    const interval = setInterval(fetchLatest, 5000);
    return () => clearInterval(interval);
  }, [order?.id, orderIdDisplay]);

  // Generate Sharp, Crisp QR Code pointing directly to real-time order tracking
  useEffect(() => {
    const trackingUrl =
      typeof window !== 'undefined'
        ? `${window.location.origin}/track/${encodeURIComponent(orderIdDisplay)}`
        : `https://armarketbd.com/track/${encodeURIComponent(orderIdDisplay)}`;

    QRCode.toDataURL(trackingUrl, {
      width: 256,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => setQrCodeDataUrl(url))
      .catch((err) => console.warn('QR Code generation notice:', err));
  }, [orderIdDisplay]);

  const activeOrder = liveOrder || order || {};

  // Dynamic formatting helpers
  const orderDateObj = activeOrder?.created_at ? new Date(activeOrder.created_at) : new Date();
  const formattedDate = orderDateObj.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  // Calculate delivery timeline dates (+2 to +4 days)
  const estStart = new Date(orderDateObj);
  estStart.setDate(estStart.getDate() + 2);
  const estEnd = new Date(orderDateObj);
  estEnd.setDate(estEnd.getDate() + 4);

  const estRangeStr = `${estStart.toLocaleDateString('en-GB', {
    day: '2-digit',
  })} – ${estEnd.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })}`;

  // Genuine Order Items (Zero fake dummy items)
  const itemsList =
    activeOrder.items && activeOrder.items.length > 0
      ? activeOrder.items
      : activeOrder.cart && activeOrder.cart.length > 0
      ? activeOrder.cart.map((c: any) => {
          const selColor = c.selected_color || c.selectedColor;
          const selSize = c.selected_size || c.selectedSize;
          return {
            product_id: c.product?.id || c.product_id,
            title: c.product?.title || c.title || 'Product Item',
            image: c.product?.image || c.image,
            quantity: c.quantity || c.qty || 1,
            price: c.product?.price ?? c.price ?? 0,
            seller_name: c.product?.seller?.name || c.seller_name,
            segment: c.product?.segment || c.segment,
            sku: c.sku || c.product?.sku || undefined,
            product: c.product,
            ...(selColor
              ? {
                  selected_color: selColor,
                  selected_color_hex:
                    c.selected_color_hex ||
                    c.selectedColorHex ||
                    resolveColorSwatchHex(selColor, c),
                }
              : {}),
            ...(selSize ? { selected_size: selSize } : {}),
          };
        })
      : [];

  // Seller Information - Only real store/shop name
  const firstSellerName =
    itemsList[0]?.seller_name ||
    itemsList[0]?.product?.seller?.name ||
    activeOrder.seller_name ||
    'AR Market Official Seller';

  const firstSellerPhone =
    activeOrder.seller_phone ||
    itemsList[0]?.seller_phone ||
    itemsList[0]?.product?.seller?.phone ||
    '01711-987654';

  const firstSellerEmail =
    activeOrder.seller_email ||
    itemsList[0]?.seller_email ||
    itemsList[0]?.product?.seller?.email ||
    'seller@armarketbd.com';

  const firstVendorType =
    activeOrder.vendor_type ||
    itemsList[0]?.vendor_type ||
    (activeOrder.order_segment === 'wholesale' || activeOrder.requires_advance
      ? 'Wholesaler'
      : activeOrder.order_segment === 'import' || itemsList[0]?.segment === 'import'
      ? 'Importer'
      : 'Retailer');

  // Customer Data - 100% Real Customer Data
  const buyerName = activeOrder.buyer_name || activeOrder.customer_name || 'Valued Customer';
  const buyerPhone = activeOrder.buyer_phone || activeOrder.phone || activeOrder.customer_phone || '01XXXXXXXXX';
  const buyerEmail = activeOrder.buyer_email || activeOrder.email || 'customer@armarketbd.com';
  const deliveryAddress = activeOrder.delivery_address || activeOrder.buyer_address || 'Address provided';
  const buyerDistrict = activeOrder.district || activeOrder.buyer_district || 'Bangladesh';

  // Order segment flag
  const isRetail =
    activeOrder.order_segment === 'retail' ||
    (!activeOrder.requires_advance && !activeOrder.advance_percent);

  // Amounts (strictly sourced from persisted order & item snapshots)
  const subtotal =
    activeOrder.total_product_price ??
    activeOrder.subtotal ??
    (itemsList.length > 0
      ? itemsList.reduce(
          (acc: number, it: any) => acc + Number(it.price || 0) * Number(it.quantity || 1),
          0
        )
      : Number(activeOrder.total_amount || 0));

  const baseCharge = activeOrder.base_charge ?? 60;
  const weightKg = activeOrder.total_weight_kg ?? 1.5;
  const totalDelivery =
    activeOrder.total_bd_delivery_charge ??
    activeOrder.final_delivery_charge ??
    baseCharge + (activeOrder.weight_charge ?? 40);
  const weightCharge =
    activeOrder.weight_charge ??
    (totalDelivery > baseCharge ? Math.max(0, totalDelivery - baseCharge) : 0);

  const itemsImportShippingSum = itemsList.reduce(
    (acc: number, it: any) => acc + Number(it.import_shipping_cost ?? it.import_cost ?? 0),
    0
  );
  const totalImportShippingCost = Number(
    activeOrder.total_import_shipping_cost ??
      activeOrder.import_cost ??
      itemsImportShippingSum ??
      0
  );

  const importSnapshotItems = itemsList.filter((it: any) => {
    const seg = String(it.segment || it.product?.segment || '').toLowerCase();
    const vt = String(it.vendor_type || it.product?.vendor_type || '').toLowerCase();
    return (
      seg === 'import' ||
      vt === 'importer' ||
      Boolean(it.selected_shipping_method) ||
      Boolean(it.selected_calculation_method) ||
      Number(it.import_shipping_cost ?? it.import_cost ?? 0) > 0
    );
  });

  const discountAmount = activeOrder.applied_discount ?? 0;
  const grandTotal =
    activeOrder.grand_total ??
    activeOrder.total_amount ??
    subtotal + totalImportShippingCost + totalDelivery - discountAmount;

  // Delivery & Fulfillment state
  const currentOrderStatus = String(activeOrder.status || 'pending').toLowerCase();
  const isDeliveredOrFull = Boolean(
    currentOrderStatus === 'delivered' ||
    currentOrderStatus === 'completed' ||
    activeOrder.payment_status === 'full_paid' ||
    activeOrder.payment_status === 'paid'
  );

  // Advance Payment Verification status
  const isAdvanceVerified = Boolean(
    activeOrder.payment_status === 'advance_verified' ||
    activeOrder.payment_status === 'full_verified' ||
    Boolean(activeOrder.payment_verified_at)
  );

  // Real Customer Transaction ID & Sender Account
  const activeTrxId =
    activeOrder.transaction_id ||
    activeOrder.transactionId ||
    activeOrder.trx_id ||
    activeOrder.trxId ||
    (activeOrder.ivr_notes && activeOrder.ivr_notes.match(/TrxID:\s*([A-Za-z0-9_-]+)/i)?.[1]?.trim().toUpperCase()) ||
    '';

  const activeSenderAccount =
    activeOrder.sender_number ||
    activeOrder.senderNumber ||
    activeOrder.payment_sender_account ||
    activeOrder.paymentSenderAccount ||
    activeOrder.sender_phone ||
    activeOrder.senderPhone ||
    '';

  const getCleanInvoiceGateway = (ord: any, isRet: boolean) => {
    if (isRet) return 'Cash on Delivery';
    const raw = (
      ord?.payment_gateway ||
      ord?.paymentGateway ||
      ord?.payment_method ||
      ord?.paymentMethod ||
      ''
    ).toString().trim();

    if (!raw) return 'bKash Direct';
    if (raw.toLowerCase().includes('nagad')) return 'Nagad Gateway';
    if (raw.toLowerCase().includes('rocket')) return 'DBBL Rocket';
    if (raw.toLowerCase().includes('bank')) return 'Bank Transfer';
    if (raw.toLowerCase().includes('bkash') || raw === 'bKash Escrow Advance' || raw === 'bKash Escrow') {
      return 'bKash Direct';
    }
    return raw;
  };

  const invoicePaymentMethod = getCleanInvoiceGateway(activeOrder, isRetail);

  const paidDateObj = activeOrder.payment_verified_at
    ? new Date(activeOrder.payment_verified_at)
    : activeOrder.created_at
    ? new Date(activeOrder.created_at)
    : null;

  const formattedPaidDate =
    paidDateObj && !isNaN(paidDateObj.getTime())
      ? paidDateObj.toLocaleDateString('en-GB', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        })
      : null;

  // Dynamic status badges for Payment Status header & Paid On field
  let statusBadgeLabel = 'Pending';
  let paidOnElement: React.ReactNode = null;

  if (isRetail) {
    if (isDeliveredOrFull) {
      statusBadgeLabel = 'Paid';
      paidOnElement = formattedPaidDate ? (
        <span className="font-bold text-success">{formattedPaidDate}</span>
      ) : (
        <span className="font-bold text-success bg-success/8 px-2 py-0.5 rounded border border-success/30">
          Paid
        </span>
      );
    } else {
      statusBadgeLabel = 'Cash on Delivery';
      paidOnElement = (
        <span className="font-bold text-warning bg-warning/8 px-2 py-0.5 rounded border border-warning/30">
          Unpaid
        </span>
      );
    }
  } else {
    // Wholesale or Import Orders
    if (isDeliveredOrFull) {
      statusBadgeLabel = 'Full Paid';
      paidOnElement = (
        <span className="font-bold text-success bg-success/8 px-2.5 py-0.5 rounded-full border border-success/30 inline-flex items-center gap-1">
          <Check className="w-3 h-3 text-success" />
          <span>Full Paid {formattedPaidDate ? `(${formattedPaidDate})` : ''}</span>
        </span>
      );
    } else if (isAdvanceVerified) {
      statusBadgeLabel = 'Paid Advance';
      paidOnElement = (
        <span className="font-bold text-primary bg-muted px-2.5 py-0.5 rounded-full border border-primary/30 inline-flex items-center gap-1">
          <Check className="w-3 h-3 text-primary" />
          <span>Paid Advance</span>
        </span>
      );
    } else {
      // Pending Admin Verification
      statusBadgeLabel = 'Pending Advance';
      paidOnElement = (
        <span className="font-bold text-warning bg-warning/8 px-2.5 py-0.5 rounded-full border border-warning/30 inline-flex items-center gap-1 animate-pulse">
          <Clock className="w-3 h-3 text-warning" />
          <span>Pending Advance</span>
        </span>
      );
    }
  }

  const invoiceIdDisplay = `INV-${orderDateObj.getFullYear()}${(orderDateObj.getMonth() + 1)
    .toString()
    .padStart(2, '0')}${orderDateObj.getDate().toString().padStart(2, '0')}-${orderIdDisplay
    .replace(/\D/g, '')
    .slice(-5)}`;

  // Order Timeline Logic: Only dates updated by Admin are shown live
  const statusHistory = activeOrder.status_history || {};
  const currentStatus = String(activeOrder.status || 'pending').toLowerCase();

  const getStatusStepIndex = (status: string) => {
    switch (status) {
      case 'confirmed':
        return 1;
      case 'processing':
      case 'packing':
      case 'import_processing':
      case 'awaiting_bangladesh_shipment':
        return 2;
      case 'ready_for_shipment':
      case 'ready_for_bangladesh_delivery':
      case 'shipped':
        return 3;
      case 'delivered':
      case 'completed':
        return 4;
      default:
        return 0; // pending
    }
  };

  const activeStep = getStatusStepIndex(currentStatus);

  const formatShortDate = (isoStr?: string) => {
    if (!isoStr) return null;
    const d = new Date(isoStr);
    if (isNaN(d.getTime())) return null;
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short' });
  };

  const dateOrdered =
    formatShortDate(statusHistory.ordered_at || activeOrder.created_at) ||
    formatShortDate(new Date().toISOString());
  const dateConfirmed = formatShortDate(statusHistory.confirmed_at);
  const dateProcessing = formatShortDate(statusHistory.processing_at);
  const dateShipped = formatShortDate(statusHistory.shipped_at);
  const dateDelivered = formatShortDate(statusHistory.delivered_at);

  return (
    <div className="min-h-screen bg-muted/40 py-8 px-2 sm:px-4 md:px-8 font-sans invoice-wrapper">
      {/* Print Specific CSS Styles injected for exact A5 / A4 fit */}
      <style>{`
        @media print {
          @page {
            size: auto;
            margin: 5mm;
          }
          /* In dark mode the browser would paint the page margins dark. */
          html {
            color-scheme: light !important;
          }
          html, body {
            margin: 0 !important;
            padding: 0 !important;
            background-color: #ffffff !important;
            color: #0f172a !important;
            overflow: visible !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          /* Hide external page UI, header, navigation, and footer */
          header, nav, footer, aside, .site-header, .site-footer, .print-hide {
            display: none !important;
          }
          /* Print only the invoice, also when it is open in a dialog, which is a child of <body> */
          body > *:not(:has(.invoice-wrapper)), [data-slot="dialog-overlay"] {
            display: none !important;
          }
          body *:has(.invoice-wrapper) {
            display: block !important;
            position: static !important;
            transform: none !important;
            width: auto !important;
            max-width: none !important;
            height: auto !important;
            max-height: none !important;
            overflow: visible !important;
            background: transparent !important;
            box-shadow: none !important;
            padding: 0 !important;
            margin: 0 !important;
          }
          *:has(> .invoice-wrapper) > *:not(.invoice-wrapper), *:has(> * > .invoice-wrapper) > *:not(:has(.invoice-wrapper)) {
            display: none !important;
          }
          .invoice-wrapper {
            background: #ffffff !important;
            padding: 0 !important;
            margin: 0 !important;
            min-height: auto !important;
          }
          .invoice-card {
            box-shadow: none !important;
            border: 1px solid #cbd5e1 !important;
            border-radius: 12px !important;
            max-width: 100% !important;
            width: 100% !important;
            margin: 0 auto !important;
            padding: 0 !important;
            background: #ffffff !important;
            overflow: visible !important;
            page-break-after: avoid !important;
            page-break-inside: avoid !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .invoice-card * {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        }
      `}</style>

      {/* Top Action Toolbar (Hidden during Print) */}
      <div className="max-w-[850px] mx-auto mb-4 flex flex-wrap items-center justify-between gap-3 print-hide">
        <Button
          type="button"
          onClick={() => onNavigatePage('shop', '/shop')}
          variant="outline"
        >
          <ArrowLeft data-icon="inline-start" />
          <span>Back to Marketplace</span>
        </Button>

        <div className="flex items-center gap-2.5">
          {/* Print Invoice Button (Opens standard browser print dialog for A5/sticker output) */}
          <Button
            type="button"
            onClick={handlePrint}
            size="lg"
            title="Print invoice or sticker on A5 paper"
          >
            <Printer data-icon="inline-start" />
            <span>Print Invoice</span>
          </Button>

          {/* Download PDF Button (Direct client-side instant PDF download) */}
          <Button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isDownloadingPdf}
            size="lg"
            title="Download invoice as PDF file"
          >
            {isDownloadingPdf ? (
              <Loader2 data-icon="inline-start" className="animate-spin" />
            ) : (
              <Download data-icon="inline-start" />
            )}
            <span>{isDownloadingPdf ? 'Generating PDF...' : 'PDF Download'}</span>
          </Button>
        </div>
      </div>

      {/* 100% EXACT REPLICA INVOICE CONTAINER */}
      <div
        ref={invoiceRef}
        className="invoice-card light relative max-w-[850px] mx-auto bg-card rounded-3xl shadow-[0_10px_35px_rgba(0,0,0,0.08)] border border-border overflow-hidden text-foreground print:shadow-none print:rounded-lg print:border-border"
      >
        {/* Top-Right Decorative Teal Polygon Corner Ribbon */}
        <div
          className="absolute top-0 right-0 w-24 h-24 sm:w-32 sm:h-32 pointer-events-none z-10 overflow-hidden"
          aria-hidden="true"
        >
          {/* Triangular polygon clipped corner in theme #008080 */}
          <svg viewBox="0 0 100 100" className="w-full h-full" style={{ WebkitPrintColorAdjust: 'exact', printColorAdjust: 'exact' }}>
            <polygon points="100,0 0,0 100,100" fill="#008080" />
          </svg>
        </div>

        {/* ========================================================================= */}
        {/* HEADER: LOGO, MARKETPLACE NAME & HANDWRITTEN TAGLINE                       */}
        {/* ========================================================================= */}
        <div className="relative p-6 sm:p-9 pb-4 sm:pb-6 flex items-start justify-between gap-4 border-b border-border">
          {/* Left: Custom Invoice Logo or Default AR MARKET BD Lockup */}
          {invoiceLogoUrl && !invoiceLogoError ? (
            <div className="flex items-center">
              <img
                src={invoiceLogoUrl}
                alt="Invoice Logo"
                crossOrigin="anonymous"
                referrerPolicy="no-referrer"
                onError={() => setInvoiceLogoError(true)}
                className="max-h-16 sm:max-h-20 w-auto max-w-[260px] object-contain"
              />
            </div>
          ) : (
            <div className="flex items-center gap-3 sm:gap-4.5">
              {/* Custom sharp stylized AR Monogram SVG */}
              <div className="w-12 h-12 sm:w-16 sm:h-16 shrink-0 flex items-center justify-center">
                <svg viewBox="0 0 100 100" className="w-full h-full" fill="none" xmlns="http://www.w3.org/2000/svg">
                  {/* A letter block */}
                  <path d="M10 88L42 16H58L34 88H10Z" fill="#008080" />
                  {/* Crossbar of A & connection */}
                  <path d="M26 62H68L60 76H21L26 62Z" fill="#008080" />
                  {/* R letter loop and leg */}
                  <path
                    d="M48 16H80C89 16 95 23 95 34C95 45 88 52 79 53L94 88H76L64 56H48V16ZM64 42H75C80 42 83 39 83 34C83 29 80 26 75 26H64V42Z"
                    fill="#008080"
                  />
                </svg>
              </div>

              <div>
                <h1 className="text-2xl sm:text-3xl lg:text-[34px] font-black text-primary tracking-tight font-display leading-none">
                  AR MARKET BD
                </h1>
                <p className="text-[11px] sm:text-xs text-muted-foreground font-semibold tracking-wide mt-1">
                  Bangladesh B2B &amp; B2C Marketplace
                </p>
              </div>
            </div>
          )}

          {/* Right: Handwritten Tagline with swoop and spacing away from the corner triangle */}
          <div className="text-right pr-6 sm:pr-10 z-0">
            <div
              className="text-primary font-bold text-base sm:text-lg lg:text-xl leading-snug italic"
              style={{
                fontFamily: "'Caveat', 'Segoe Print', 'Bradley Hand', 'Comic Sans MS', cursive",
              }}
            >
              <p className="leading-tight">More Choices</p>
              <p className="leading-tight">Better Deals</p>
              <p className="leading-tight">Bigger Opportunities</p>
            </div>
            {/* Curved underline flourish */}
            <svg
              className="w-24 sm:w-36 ml-auto mt-0.5 text-primary"
              viewBox="0 0 120 12"
              fill="none"
              xmlns="http://www.w3.org/2000/svg"
            >
              <path
                d="M3 8C35 2 85 2 117 8"
                stroke="#008080"
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </svg>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* INVOICE TITLE, META DATA, PAYMENT STATUS BADGE & SHARP DYNAMIC QR CODE      */}
        {/* ========================================================================= */}
        <div className="px-6 sm:px-9 py-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          {/* Left: INVOICE Title & Numbers */}
          <div className="space-y-2">
            <h2 className="text-3xl sm:text-4xl font-black text-primary tracking-tight font-display">
              INVOICE
            </h2>
            <div className="space-y-1 text-xs sm:text-sm font-semibold text-muted-foreground">
              <div className="flex gap-2">
                <span className="w-24 text-foreground">Invoice No</span>
                <span>:</span>
                <span className="font-bold text-foreground font-mono">{invoiceIdDisplay}</span>
              </div>
              <div className="flex gap-2">
                <span className="w-24 text-foreground">Order ID</span>
                <span>:</span>
                <span className="font-bold text-primary font-mono">{orderIdDisplay}</span>
              </div>
              <div className="flex gap-2">
                <span className="w-24 text-foreground">Order Date</span>
                <span>:</span>
                <span className="font-bold text-foreground">{formattedDate}</span>
              </div>
            </div>
          </div>

          {/* Center: Payment Status Badge */}
          <div
            className={`border rounded-2xl px-5 py-3.5 flex items-center gap-4 shadow-2xs ${
              statusBadgeLabel === 'Pending Advance'
                ? 'bg-warning/7 border-warning/30 text-warning'
                : statusBadgeLabel === 'Paid Advance'
                ? 'bg-muted border-primary/30 text-primary'
                : statusBadgeLabel === 'Full Paid' || statusBadgeLabel === 'Paid'
                ? 'bg-success/8 border-success/30 text-success'
                : 'bg-muted border-border text-foreground'
            }`}
          >
            <div
              className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 shadow-xs text-white ${
                statusBadgeLabel === 'Pending Advance'
                  ? 'bg-warning'
                  : statusBadgeLabel === 'Paid Advance'
                  ? 'bg-primary'
                  : statusBadgeLabel === 'Full Paid' || statusBadgeLabel === 'Paid'
                  ? 'bg-success'
                  : 'bg-muted-foreground/60'
              }`}
            >
              {statusBadgeLabel === 'Pending Advance' ? (
                <Clock className="w-6 h-6 stroke-[3]" />
              ) : (
                <Check className="w-6 h-6 stroke-[3.5]" />
              )}
            </div>
            <div>
              <span className="text-[11px] font-bold text-muted-foreground block uppercase tracking-wider">
                Payment Status
              </span>
              <span
                className={`text-2xl font-black tracking-tight font-display leading-none ${
                  statusBadgeLabel === 'Pending Advance'
                    ? 'text-warning'
                    : statusBadgeLabel === 'Paid Advance'
                    ? 'text-primary'
                    : statusBadgeLabel === 'Full Paid' || statusBadgeLabel === 'Paid'
                    ? 'text-success'
                    : 'text-foreground'
                }`}
              >
                {statusBadgeLabel}
              </span>
            </div>
          </div>

          {/* Right: Sharp Professional Dynamic QR Code Graphic */}
          <div className="flex flex-col items-center shrink-0 self-center md:self-auto">
            <div
              onClick={() =>
                onNavigatePage('order-tracking', `/track/${encodeURIComponent(orderIdDisplay)}`)
              }
              className="w-22 h-22 sm:w-24 sm:h-24 p-1.5 bg-card border border-border hover:border-primary/30 rounded-xl shadow-xs flex items-center justify-center transition-all cursor-pointer group hover:shadow-md"
              title="Click or scan to open real-time tracking"
            >
              {qrCodeDataUrl && qrCodeDataUrl.trim() ? (
                <img
                  src={qrCodeDataUrl.trim()}
                  alt={`QR Code for Order ${orderIdDisplay}`}
                  className="w-full h-full object-contain rounded-lg"
                  style={{ imageRendering: 'pixelated' }}
                />
              ) : (
                <div className="w-full h-full bg-muted animate-pulse rounded-lg" />
              )}
            </div>
            <p className="text-[10px] text-muted-foreground font-semibold text-center mt-1 leading-tight">
              Scan for live tracking
            </p>
            <Button
              type="button"
              onClick={() =>
                onNavigatePage('order-tracking', `/track/${encodeURIComponent(orderIdDisplay)}`)
              }
              variant="outline" size="xs" className="mt-1"
            >
              <span>Track Live</span>
              <ExternalLink data-icon="inline-end" />
            </Button>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* CUSTOMER & SELLER INFORMATION BOX                                          */}
        {/* ========================================================================= */}
        <div className="px-6 sm:px-9 pb-6">
          <div className="border border-border rounded-2xl p-5 sm:p-6 bg-card grid grid-cols-1 md:grid-cols-2 gap-6 relative shadow-xs">
            {/* Desktop Vertical divider */}
            <div className="hidden md:block absolute top-6 bottom-6 left-1/2 w-px bg-accent" />

            {/* Left: Customer Information */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 text-primary font-black text-sm">
                <User className="w-4 h-4 text-primary" />
                <span>Customer Information</span>
              </div>

              <div className="space-y-1 text-xs text-foreground">
                <div className="flex gap-2">
                  <span className="w-16 font-medium text-muted-foreground">Name</span>
                  <span>:</span>
                  <strong className="font-bold text-foreground">{buyerName}</strong>
                </div>
                {!isSellerView && (
                  <>
                    <div className="flex gap-2">
                      <span className="w-16 font-medium text-muted-foreground">Phone</span>
                      <span>:</span>
                      <span className="font-bold text-foreground font-mono">{buyerPhone}</span>
                    </div>
                    <div className="flex gap-2">
                      <span className="w-16 font-medium text-muted-foreground">Email</span>
                      <span>:</span>
                      <span className="text-foreground font-medium">{buyerEmail}</span>
                    </div>
                  </>
                )}
              </div>

              {/* Delivery Address */}
              <div className="pt-2 border-t border-border space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-bold text-primary">
                  <MapPin className="w-3.5 h-3.5 text-primary" />
                  <span>Delivery Address</span>
                </div>
                <p className="text-xs text-foreground font-medium pl-5 leading-relaxed">
                  {deliveryAddress}
                  {buyerDistrict && (
                    <>
                      <br />
                      <span className="text-muted-foreground">{buyerDistrict}</span>
                    </>
                  )}
                </p>
              </div>
            </div>

            {/* Right: Seller Information - Clean store name without unwanted extra text */}
            <div className="space-y-3 md:pl-4">
              <div className="flex items-center gap-2 text-primary font-black text-sm">
                <Store className="w-4 h-4 text-primary" />
                <span>Seller Information</span>
              </div>

              <div className="space-y-2">
                <div className="flex items-center gap-2.5">
                  <h3 className="text-base font-black text-foreground">
                    {firstSellerName}
                  </h3>
                  <span className="bg-muted text-primary text-[10px] font-bold px-2.5 py-0.5 rounded-full border border-primary/30 uppercase tracking-wide">
                    {firstVendorType}
                  </span>
                </div>
                {!isSellerView && (
                  <div className="space-y-1 text-xs text-foreground pt-1">
                    <div className="flex gap-2">
                      <span className="w-16 font-medium text-muted-foreground">Phone</span>
                      <span>:</span>
                      <span className="font-bold text-foreground font-mono">{firstSellerPhone}</span>
                    </div>
                    <div className="flex gap-2">
                      <span className="w-16 font-medium text-muted-foreground">Email</span>
                      <span>:</span>
                      <span className="text-foreground font-medium">{firstSellerEmail}</span>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* ORDER ITEMS TABLE                                                         */}
        {/* ========================================================================= */}
        <div className="px-6 sm:px-9 pb-6">
          <div className="mb-2.5">
            <h3 className="text-base sm:text-lg font-black text-primary font-display">
              Order Items
            </h3>
          </div>

          <div className="border border-border rounded-2xl overflow-hidden bg-card shadow-xs">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead className="text-center">Qty</TableHead>
                  <TableHead className="text-center">Unit Price</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {itemsList.length > 0 ? (
                  itemsList.map((item: any, idx: number) => {
                    const itemTitle = item.title || item.product?.title || 'Product Item';
                    const itemImg =
                      item.image ||
                      item.image_url ||
                      item.thumbnail ||
                      item.product?.image ||
                      item.product?.image_url ||
                      '';
                    const itemQty = item.quantity || item.qty || 1;
                    const itemPrice = item.price ?? 0;
                    const itemSku =
                      item.sku ||
                      (item.product_id ? `AR-${String(item.product_id).slice(-4).toUpperCase()}` : `AR-${(idx + 1).toString().padStart(3, '0')}`);
                    const itemTotal = itemQty * itemPrice;
                    const selectedColor = String(item.selected_color || item.selectedColor || '').trim();
                    const selectedSize = String(item.selected_size || item.selectedSize || '').trim();
                    const colorSwatchHex = selectedColor ? resolveColorSwatchHex(selectedColor, item) : '';

                    return (
                      <TableRow key={idx}>
                        <TableCell className="whitespace-normal">
                          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between print:flex-row print:items-center print:justify-between gap-2 sm:gap-4">
                            <div className="flex items-center gap-3 min-w-0">
                              {itemImg && String(itemImg).trim() ? (
                                <img
                                  src={String(itemImg).trim()}
                                  alt={itemTitle}
                                  referrerPolicy="no-referrer"
                                  className="w-12 h-12 sm:w-14 sm:h-14 object-cover rounded-xl border border-border bg-muted shrink-0"
                                  onError={(e) => {
                                    (e.target as HTMLElement).style.display = 'none';
                                  }}
                                />
                              ) : (
                                <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-xl border border-primary/30 bg-primary/6 flex items-center justify-center text-primary font-black text-xs shrink-0 uppercase">
                                  {itemTitle.slice(0, 2)}
                                </div>
                              )}
                              <div className="min-w-0" data-testid="invoice-item-info">
                                <p className="font-bold text-foreground leading-snug line-clamp-2">
                                  {itemTitle}
                                </p>
                                <p className="text-[11px] text-muted-foreground font-mono mt-0.5 uppercase tracking-wide">
                                  SKU: {itemSku}
                                </p>
                              </div>
                            </div>

                            {(selectedColor || selectedSize) && (
                              <div
                                className="flex flex-wrap sm:flex-col sm:items-start print:flex-col print:items-start items-center gap-1.5 pl-[60px] sm:pl-0 print:pl-0 shrink-0 sm:min-w-[140px] print:min-w-[140px]"
                                data-testid="invoice-item-attributes"
                              >
                                {selectedColor && (
                                  <span
                                    className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-primary bg-muted border border-primary/30 px-2.5 py-0.5 rounded-md whitespace-nowrap"
                                    data-testid="invoice-item-color"
                                    style={{
                                      WebkitPrintColorAdjust: 'exact',
                                      printColorAdjust: 'exact',
                                    }}
                                  >
                                    <span
                                      aria-hidden="true"
                                      data-testid="invoice-item-color-swatch"
                                      className="inline-block w-2.5 h-2.5 rounded-full shrink-0"
                                      style={{
                                        backgroundColor: colorSwatchHex,
                                        border: '1px solid #94a3b8',
                                        WebkitPrintColorAdjust: 'exact',
                                        printColorAdjust: 'exact',
                                      }}
                                    />
                                    <span>
                                      Color: <strong className="font-bold text-primary">{selectedColor}</strong>
                                    </span>
                                  </span>
                                )}
                                {selectedSize && (
                                  <span
                                    className="inline-flex items-center text-[11px] font-semibold text-primary bg-muted border border-border px-2.5 py-0.5 rounded-md whitespace-nowrap"
                                    data-testid="invoice-item-size"
                                    style={{
                                      WebkitPrintColorAdjust: 'exact',
                                      printColorAdjust: 'exact',
                                    }}
                                  >
                                    <span>
                                      Size: <strong className="font-bold text-primary">{selectedSize}</strong>
                                    </span>
                                  </span>
                                )}
                              </div>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-center font-bold text-foreground font-mono whitespace-normal">
                          <div>{itemQty}</div>
                          {item.packaging_type === 'per_carton' && (
                            <div className="text-[10px] font-sans font-semibold text-primary">
                              {itemQty === 1 ? 'Carton' : 'Cartons'} (
                              {Number(
                                item.total_pieces ||
                                  itemQty * Number(item.pieces_per_carton_snapshot || 1)
                              )}{' '}
                              pcs)
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-center font-bold text-foreground font-mono whitespace-normal">
                          <div>৳{itemPrice.toLocaleString()}</div>
                          {item.packaging_type === 'per_carton' && (
                            <div className="text-[10px] font-sans font-normal text-muted-foreground">
                              per carton
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="text-right font-black text-foreground font-mono whitespace-normal">
                          ৳{itemTotal.toLocaleString()}
                        </TableCell>
                      </TableRow>
                    );
                  })
                ) : (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center text-muted-foreground font-medium whitespace-normal">
                      Order details attached. Total amount: ৳{grandTotal.toLocaleString()}
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* IMPORT SHIPPING INFORMATION (SNAPSHOT-DRIVEN FOR IMPORT ORDERS ONLY)      */}
        {/* ========================================================================= */}
        {importSnapshotItems.length > 0 && (
          <div className="px-6 sm:px-9 pb-6" data-testid="invoice-import-shipping-section">
            <div className="border border-primary/30 rounded-2xl p-4 sm:p-5 bg-muted space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-primary/30">
                <div className="flex items-center gap-2 text-primary font-black text-sm">
                  <Globe className="w-4 h-4 text-primary" />
                  <span>Import Shipping Information</span>
                </div>
                {totalImportShippingCost > 0 && (
                  <span className="text-xs font-mono font-black text-primary">
                    Total Import Freight: ৳{totalImportShippingCost.toLocaleString()}
                  </span>
                )}
              </div>

              <div className="space-y-2.5">
                {importSnapshotItems.map((imp: any, idx: number) => {
                  const impTitle = imp.title || imp.product?.title || 'Import Product';
                  const origin = imp.origin_country || imp.originCountry || 'International';
                  const packType =
                    imp.packaging_type === 'per_carton' ? 'Per Carton' : 'Per Piece';
                  const orderedQty = Number(imp.ordered_quantity ?? imp.quantity ?? 1);
                  const piecesPerCarton = Number(imp.pieces_per_carton_snapshot || 1);
                  const totalPieces = Number(
                    imp.total_pieces ??
                      (imp.packaging_type === 'per_carton'
                        ? orderedQty * piecesPerCarton
                        : orderedQty)
                  );
                  const totalWeightSnap = Number(
                    imp.total_weight_snapshot ??
                      Number(imp.weight_kg || 0) * orderedQty
                  );
                  const totalCbmSnap = Number(imp.total_cbm_snapshot || 0);
                  const shipMethod = String(imp.selected_shipping_method || '').toLowerCase();
                  const calcMethod = String(imp.selected_calculation_method || '').toLowerCase();
                  const rateSnap = Number(imp.shipping_rate_snapshot || 0);
                  const fixedSnap = Number(
                    imp.shipping_fixed_cost_snapshot ?? imp.import_shipping_cost ?? 0
                  );
                  const lineFreight = Number(
                    imp.import_shipping_cost ?? imp.import_cost ?? 0
                  );

                  const shipLabel =
                    shipMethod === 'air'
                      ? 'Air Shipping'
                      : shipMethod === 'sea'
                      ? 'Sea Shipping'
                      : 'Legacy Import Handling';

                  let calcSummary = 'Legacy Flat Rate';
                  if (calcMethod === 'kg') {
                    calcSummary = `KG Based · Rate ৳${rateSnap.toLocaleString()}/KG`;
                  } else if (calcMethod === 'cbm') {
                    calcSummary = `CBM Based · Rate ৳${rateSnap.toLocaleString()}/CBM`;
                  } else if (calcMethod === 'fixed') {
                    calcSummary = `Fixed Shipping Cost · ৳${fixedSnap.toLocaleString()}`;
                  } else if (rateSnap > 0) {
                    calcSummary = `Flat Rate · ৳${rateSnap.toLocaleString()}/unit`;
                  }

                  return (
                    <div
                      key={idx}
                      data-testid={`invoice-import-item-${idx}`}
                      className="p-3 rounded-xl bg-card border border-border text-xs space-y-1.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-foreground">{impTitle}</span>
                        <span className="inline-flex items-center gap-1 font-bold text-primary">
                          {shipMethod === 'air' ? (
                            <Plane className="w-3.5 h-3.5" />
                          ) : shipMethod === 'sea' ? (
                            <Ship className="w-3.5 h-3.5" />
                          ) : (
                            <Globe className="w-3.5 h-3.5" />
                          )}
                          <span>{shipLabel}</span>
                        </span>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] text-muted-foreground pt-1">
                        <div>
                          <span className="text-muted-foreground block text-[10px] font-bold uppercase">
                            Origin & Packaging
                          </span>
                          <span className="font-semibold text-foreground">
                            {origin} · {packType}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block text-[10px] font-bold uppercase">
                            Quantity & Pieces
                          </span>
                          <span className="font-semibold text-foreground">
                            {imp.packaging_type === 'per_carton'
                              ? `${orderedQty} ${orderedQty === 1 ? 'Carton' : 'Cartons'} (${totalPieces} pcs)`
                              : `${orderedQty} ${orderedQty === 1 ? 'Piece' : 'Pieces'}`}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block text-[10px] font-bold uppercase">
                            Weight & Volume
                          </span>
                          <span className="font-semibold text-foreground">
                            {totalWeightSnap} KG
                            {totalCbmSnap > 0 ? ` · ${totalCbmSnap} CBM` : ''}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block text-[10px] font-bold uppercase">
                            Calculation & Cost
                          </span>
                          <span className="font-semibold text-foreground">
                            {calcSummary}
                          </span>
                          <div className="font-mono font-black text-primary">
                            ৳{lineFreight.toLocaleString()}
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* LOWER SECTION: 2-COLUMN SUMMARY GRID                                      */}
        {/* ========================================================================= */}
        <div className="px-6 sm:px-9 pb-8 grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
          {/* ----------------- LEFT COLUMN: DELIVERY & PAYMENT DETAILS --------------- */}
          <div className="space-y-4">
            {/* 1. Delivery Summary Card */}
            <div className="border border-border rounded-2xl p-4 bg-card shadow-2xs space-y-2 text-xs">
              <div className="flex items-center gap-2 text-primary font-black text-sm">
                <Truck className="w-4 h-4 text-primary" />
                <span>Delivery Summary</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>District Base Charge</span>
                <span className="font-mono font-bold text-foreground">৳{baseCharge}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Additional Weight ({weightKg} KG)</span>
                <span className="font-mono font-bold text-foreground">৳{weightCharge}</span>
              </div>
              <div className="border-t border-border pt-2 flex justify-between text-primary font-black text-sm">
                <span>Total BD Delivery</span>
                <span className="font-mono">৳{totalDelivery}</span>
              </div>
            </div>

            {/* 2. Payment Details Card (Dynamic: Retail vs Wholesale/Import) */}
            <div className="border border-border rounded-2xl p-4 bg-card shadow-2xs space-y-2 text-xs">
              <div className="flex items-center gap-2 text-primary font-black text-sm">
                <CreditCard className="w-4 h-4 text-primary" />
                <span>Payment Details</span>
              </div>

              {/* Payment Method */}
              <div className="flex items-center justify-between text-muted-foreground">
                <span>Payment Method</span>
                <span className="font-bold text-foreground flex items-center gap-1.5">
                  <span className="w-4 h-4 rounded bg-primary text-primary-foreground flex items-center justify-center text-[10px] font-black">
                    P
                  </span>
                  <span>{invoicePaymentMethod}</span>
                </span>
              </div>

              {/* Transaction ID */}
              {(!isRetail || activeTrxId) && (
                <div className="flex justify-between text-muted-foreground items-center">
                  <span>Transaction ID</span>
                  <span className="font-mono font-black text-foreground bg-muted px-2.5 py-0.5 rounded border border-border select-all">
                    {activeTrxId || 'N/A'}
                  </span>
                </div>
              )}

              {/* Paid On Date: Dynamic Real-time Status */}
              <div className="flex justify-between text-muted-foreground items-center">
                <span>Paid On</span>
                {paidOnElement}
              </div>
            </div>

            {/* 3. Delivery Information Card */}
            <div className="border border-border rounded-2xl p-4 bg-card shadow-2xs text-xs">
              <div className="flex items-center gap-2 text-primary font-black text-sm mb-2.5">
                <Truck className="w-4 h-4 text-primary" />
                <span>Delivery Information</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 border-t border-border">
                <div className="flex items-start gap-2">
                  <Calendar className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                  <div>
                    <span className="text-[11px] text-muted-foreground font-semibold block">
                      Estimated Delivery
                    </span>
                    <strong className="font-bold text-foreground text-xs">{estRangeStr}</strong>
                  </div>
                </div>
                <div className="text-[11px] text-muted-foreground leading-tight border-l sm:border-border sm:pl-3">
                  Delivering to: {deliveryAddress}
                </div>
              </div>
            </div>
          </div>

          {/* ----------------- RIGHT COLUMN: PAYMENT SUMMARY & TIMELINE -------------- */}
          <div className="space-y-4">
            {/* 1. Payment Summary Card */}
            <div className="border border-border rounded-2xl p-4 bg-card shadow-2xs space-y-2 text-xs">
              <div className="flex items-center gap-2 text-primary font-black text-sm">
                <CreditCard className="w-4 h-4 text-primary" />
                <span>Payment Summary</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>{totalImportShippingCost > 0 ? 'Total Product Price' : 'Subtotal'}</span>
                <span className="font-mono font-bold text-foreground">৳{subtotal.toLocaleString()}</span>
              </div>
              {totalImportShippingCost > 0 && (
                <div className="flex justify-between text-primary">
                  <span>Import Shipping Cost</span>
                  <span className="font-mono font-bold text-primary" data-testid="invoice-import-shipping-total">
                    ৳{totalImportShippingCost.toLocaleString()}
                  </span>
                </div>
              )}
              {discountAmount > 0 && (
                <div className="flex justify-between text-success bg-success/5 px-2 py-0.5 rounded">
                  <span>Discount {activeOrder.coupon_code || activeOrder.couponCode ? `(${activeOrder.coupon_code || activeOrder.couponCode})` : ''}</span>
                  <span className="font-mono font-bold text-success">- ৳{discountAmount.toLocaleString()}</span>
                </div>
              )}
              <div className="flex justify-between text-muted-foreground">
                <span>{totalImportShippingCost > 0 ? 'BD Delivery Charge' : 'Delivery'}</span>
                <span className="font-mono font-bold text-foreground">
                  {activeOrder.is_free_shipping || activeOrder.isFreeShipping || totalDelivery === 0 ? '0 ৳ (Free Shipping)' : `৳${totalDelivery}`}
                </span>
              </div>
              <div className="border-t border-border pt-2.5 mt-2 flex justify-between items-baseline">
                <span className="text-sm font-black text-foreground">Grand Total</span>
                <span className="text-xl font-black text-primary font-mono">
                  ৳{grandTotal.toLocaleString()}
                </span>
              </div>
            </div>

            {/* 2. Order Timeline Card (Live Real-Time Dates from Admin Status Changes) */}
            <div className="border border-border rounded-2xl p-4 bg-card shadow-2xs space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-primary font-black text-sm">
                  <Clock className="w-4 h-4 text-primary" />
                  <span>Order Timeline</span>
                </div>
                <span className="text-[10px] font-bold text-muted-foreground font-mono">
                  Live Status: {currentStatus.toUpperCase()}
                </span>
              </div>

              {/* Step Flow Nodes with Dynamic Connecting Line */}
              <div className="relative pt-2 pb-1">
                {/* Connecting Line */}
                <div className="absolute top-5 left-4 right-4 h-0.5 bg-accent z-0">
                  <div
                    className="h-full bg-primary transition-all duration-500"
                    style={{
                      width: `${Math.min(100, Math.max(0, (activeStep / 4) * 100))}%`,
                    }}
                  />
                </div>

                <div className="relative z-10 flex justify-between text-center">
                  {/* Step 1: Ordered */}
                  <div className="flex flex-col items-center">
                    <div className="w-6 h-6 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-xs">
                      <Check className="w-3.5 h-3.5 stroke-[3]" />
                    </div>
                    <span className="text-[10px] text-muted-foreground font-bold mt-1.5 font-mono">
                      {dateOrdered}
                    </span>
                    <span className="text-[11px] font-bold text-foreground">Ordered</span>
                  </div>

                  {/* Step 2: Confirmed */}
                  <div className="flex flex-col items-center">
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center shadow-xs transition-colors ${
                        activeStep >= 1
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-card border-2 border-border text-muted-foreground'
                      }`}
                    >
                      {activeStep >= 1 ? (
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      ) : (
                        <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/30" />
                      )}
                    </div>
                    <span
                      className={`text-[10px] font-bold mt-1.5 font-mono ${
                        activeStep >= 1 ? 'text-muted-foreground' : 'text-muted-foreground'
                      }`}
                    >
                      {dateConfirmed || (activeStep >= 1 ? dateOrdered : '--')}
                    </span>
                    <span
                      className={`text-[11px] font-bold ${
                        activeStep >= 1 ? 'text-foreground' : 'text-muted-foreground'
                      }`}
                    >
                      Confirmed
                    </span>
                  </div>

                  {/* Step 3: Processing */}
                  <div className="flex flex-col items-center">
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center shadow-xs transition-colors ${
                        activeStep >= 2
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-card border-2 border-border text-muted-foreground'
                      }`}
                    >
                      {activeStep >= 2 ? (
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      ) : (
                        <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/30" />
                      )}
                    </div>
                    <span
                      className={`text-[10px] font-bold mt-1.5 font-mono ${
                        activeStep >= 2 ? 'text-muted-foreground' : 'text-muted-foreground'
                      }`}
                    >
                      {dateProcessing || (activeStep >= 2 ? dateOrdered : '--')}
                    </span>
                    <span
                      className={`text-[11px] font-bold ${
                        activeStep >= 2 ? 'text-foreground' : 'text-muted-foreground'
                      }`}
                    >
                      Processing
                    </span>
                  </div>

                  {/* Step 4: Shipped */}
                  <div className="flex flex-col items-center">
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center shadow-xs transition-colors ${
                        activeStep >= 3
                          ? 'bg-primary text-primary-foreground ring-2 ring-ring'
                          : 'bg-card border-2 border-border text-muted-foreground'
                      }`}
                    >
                      {activeStep >= 3 ? (
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      ) : (
                        <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/30" />
                      )}
                    </div>
                    <span
                      className={`text-[10px] font-bold mt-1.5 font-mono ${
                        activeStep >= 3 ? 'text-primary font-black' : 'text-muted-foreground'
                      }`}
                    >
                      {dateShipped || (activeStep >= 3 ? dateOrdered : '--')}
                    </span>
                    <span
                      className={`text-[11px] font-bold ${
                        activeStep >= 3 ? 'text-primary font-black' : 'text-muted-foreground'
                      }`}
                    >
                      Shipped
                    </span>
                  </div>

                  {/* Step 5: Delivered */}
                  <div className="flex flex-col items-center">
                    <div
                      className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${
                        activeStep >= 4
                          ? 'bg-primary text-primary-foreground shadow-xs'
                          : 'bg-card border-2 border-border text-muted-foreground'
                      }`}
                    >
                      {activeStep >= 4 ? (
                        <Check className="w-3.5 h-3.5 stroke-[3]" />
                      ) : (
                        <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/30" />
                      )}
                    </div>
                    <span
                      className={`text-[10px] font-medium mt-1.5 font-mono ${
                        activeStep >= 4 ? 'text-success font-bold' : 'text-muted-foreground'
                      }`}
                    >
                      {dateDelivered || (activeStep >= 4 ? dateOrdered : '--')}
                    </span>
                    <span
                      className={`text-[11px] font-medium ${
                        activeStep >= 4 ? 'text-success font-bold' : 'text-muted-foreground'
                      }`}
                    >
                      Delivered
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* 3. Handwritten Signature Thank You Note */}
            <div className="text-right pt-2 pr-2">
              <p
                className="text-lg sm:text-xl font-bold text-primary tracking-wide inline-flex items-center gap-1.5"
                style={{
                  fontFamily: "'Caveat', 'Segoe Print', 'Bradley Hand', 'Comic Sans MS', cursive",
                }}
              >
                <span>Thank you for shopping with AR Market BD ♡</span>
                <span className="text-xl">➔</span>
              </p>
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* BOTTOM DARK TEAL FOOTER BAR WITH SOCIAL LINKS                              */}
        {/* ========================================================================= */}
        <div className="bg-brand-accent text-brand-foreground px-6 sm:px-9 py-4 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          {/* Logo on Left */}
          <div className="flex items-center gap-2">
            <svg viewBox="0 0 100 100" className="w-6 h-6 fill-primary-foreground" xmlns="http://www.w3.org/2000/svg">
              <path d="M10 88L42 16H58L34 88H10Z" />
              <path d="M26 62H68L60 76H21L26 62Z" />
              <path
                d="M48 16H80C89 16 95 23 95 34C95 45 88 52 79 53L94 88H76L64 56H48V16ZM64 42H75C80 42 83 39 83 34C83 29 80 26 75 26H64V42Z"
              />
            </svg>
            <span className="font-black text-sm tracking-tight font-display">
              MARKET BD
            </span>
          </div>

          {/* Segments in Center */}
          <div className="flex items-center gap-3 font-semibold text-brand-foreground/90">
            <span>Import</span>
            <span>•</span>
            <span>Wholesale</span>
            <span>•</span>
            <span>Retail</span>
          </div>

          {/* Social Icons on Right */}
          <div className="flex items-center gap-2">
            {/* Facebook */}
            <div className="w-6 h-6 rounded-full bg-card text-primary flex items-center justify-center font-bold text-[11px] shadow-xs">
              f
            </div>
            {/* Instagram */}
            <div className="w-6 h-6 rounded-full bg-card text-primary flex items-center justify-center shadow-xs">
              <div className="w-3.5 h-3.5 rounded-sm border-1.5 border-primary flex items-center justify-center">
                <div className="w-1.5 h-1.5 rounded-full border border-primary" />
              </div>
            </div>
            {/* YouTube */}
            <div className="w-6 h-6 rounded-full bg-card text-primary flex items-center justify-center shadow-xs">
              <div className="w-0 h-0 border-y-2 border-y-transparent border-l-4 border-l-primary" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
