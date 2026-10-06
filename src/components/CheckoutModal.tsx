import React, { useState, useEffect } from 'react';
import {
  X,
  Truck,
  ShieldCheck,
  MapPin,
  Scale,
  DollarSign,
  PackageCheck,
  Building2,
  Globe,
  Boxes,
  ArrowRight,
  CheckCircle2,
  Layers,
  AlertTriangle,
  Zap,
  Lock,
} from 'lucide-react';
import { CartItem } from '../types/marketplace';
import { deliverySettingsService, INITIAL_DISTRICTS } from '../services/deliverySettings';
import {
  analyzeCartComposition,
  calculateAdvanceBreakdown,
  submitCheckoutOrder,
} from '../services/checkoutService';

interface CheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  cart: CartItem[];
  onClearCart: () => void;
  onShowToast: (message: string) => void;
  onOrderPlaced?: (order: any) => void;
}

export const CheckoutModal: React.FC<CheckoutModalProps> = ({
  isOpen,
  onClose,
  cart,
  onClearCart,
  onShowToast,
  onOrderPlaced,
}) => {
  const [selectedDistrict, setSelectedDistrict] = useState<string>('Dhaka');
  const [deliveryAddress, setDeliveryAddress] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<string>('Cash on Delivery (COD)');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  // Cart composition analysis (checks Retail, Wholesale, Import, Mixed Cart)
  const composition = analyzeCartComposition(cart);

  // Perform server-side calculation & smart order grouping
  const calcResult = deliverySettingsService.calculateCheckoutDelivery(cart, selectedDistrict);
  const itemsSubtotal = cart.reduce((sum, i) => sum + i.product.price * i.quantity, 0);
  const grandTotal = itemsSubtotal + calcResult.finalTotalDeliveryCharge;

  // Calculate Advance Breakdown (20% for wholesale / import orders)
  const financial = calculateAdvanceBreakdown(cart, grandTotal, composition.advancePercent);

  // Synchronize default payment method when cart composition changes
  useEffect(() => {
    if (composition.requiresAdvance) {
      setPaymentMethod('bKash Direct Escrow (20% Advance)');
    } else {
      setPaymentMethod('Cash on Delivery (COD)');
    }
  }, [composition.requiresAdvance]);

  if (!isOpen) return null;

  const handlePlaceOrder = async () => {
    if (cart.length === 0) {
      onShowToast('Your cart is empty.');
      return;
    }

    // Client-side guard for Wholesale / Import pure COD
    if (
      composition.requiresAdvance &&
      paymentMethod === 'Cash on Delivery (COD)'
    ) {
      onShowToast(
        '⚠️ আপনার কার্টে হোলসেল/ইমপোর্ট প্রোডাক্ট রয়েছে, তাই অর্ডারটি নিশ্চিত করতে অ্যাডভান্স পেমেন্ট সম্পন্ন করুন।'
      );
      return;
    }

    setIsSubmitting(true);

    const orderPayload = {
      id: `ORD-2026-${Math.floor(10000 + Math.random() * 90000)}`,
      created_at: new Date().toISOString(),
      district: selectedDistrict,
      delivery_address: deliveryAddress || `${selectedDistrict}, Bangladesh`,
      payment_method: paymentMethod,
      total_items: cart.length,
      subtotal: itemsSubtotal,
      total_weight_kg: calcResult.totalWeightKg,
      base_charge: calcResult.totalBaseCharge,
      weight_charge: calcResult.totalWeightCharge,
      import_cost: calcResult.totalImportCost,
      final_delivery_charge: calcResult.finalTotalDeliveryCharge,
      grand_total: grandTotal,
      is_advance_paid: composition.requiresAdvance,
      requires_advance: composition.requiresAdvance,
      advance_percent: financial.advancePercent,
      advance_amount: financial.advanceAmount,
      due_amount: financial.dueAmount,
      is_mixed_cart: composition.isMixedCart,
      shipment_groups: calcResult.shipmentGroups,
      cart: cart,
      items: cart.map((i) => ({
        product_id: i.product.id,
        title: i.product.title,
        quantity: i.quantity,
        price: i.product.price,
        segment: i.product.segment,
        vendor_type: (i.product as any).vendor_type || i.product.segment,
        seller_id: i.product.seller?.id || 'admin_store',
        seller_name: i.product.seller?.name || 'AR Market Official Store',
        weight_kg: i.product.weight_kg || (i.product.segment === 'import' ? 1.5 : 0.5),
        import_cost: i.product.bd_import_cost || 0,
      })),
      status: composition.requiresAdvance ? 'processing' : 'pending',
    };

    // Submit to backend checkout API with strict server validation
    const response = await submitCheckoutOrder(orderPayload);

    setIsSubmitting(false);

    if (!response.success) {
      onShowToast(response.error || 'Failed to place order. Please try again.');
      return;
    }

    const confirmedOrder = response.order || orderPayload;

    if (composition.requiresAdvance) {
      onShowToast(
        `অ্যাডভান্স পেমেন্ট (৳${financial.advanceAmount.toLocaleString()}) কনফার্ম হয়েছে! Order #${confirmedOrder.id} প্রসেস হচ্ছে।`
      );
    } else {
      onShowToast(
        `Order #${confirmedOrder.id} placed successfully! Delivery calculated for ${selectedDistrict}.`
      );
    }

    if (onOrderPlaced) {
      onOrderPlaced(confirmedOrder);
    }
    onClearCart();
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="bg-white w-full max-w-4xl rounded-3xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-[#008080]/10 text-[#008080] border border-[#008080]/20">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-black text-slate-900 tracking-tight font-display">
                  Multi-Vendor Escrow Checkout
                </h2>
                {composition.isMixedCart && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-100 text-amber-900 border border-amber-300">
                    Mixed Cart Order
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500">
                District base rates, cumulative weight rules & import cost calculation
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Scrollable Body */}
        <div className="p-6 overflow-y-auto space-y-6 text-xs flex-1">
          {/* Prominent Advance Payment Warning / Alert Box for Mixed / Wholesale / Import Carts */}
          {composition.requiresAdvance && (
            <div className="p-4 bg-gradient-to-r from-amber-50 via-amber-50/90 to-orange-50/80 border-2 border-amber-300 rounded-2xl space-y-2 shadow-2xs animate-in fade-in">
              <div className="flex items-start gap-3">
                <div className="p-2 bg-gradient-to-br from-amber-500 to-amber-600 text-white rounded-xl shrink-0 mt-0.5 shadow-xs">
                  <Zap className="w-5 h-5 fill-current" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-xs font-black text-amber-950 uppercase tracking-wider">
                      অ্যাডভান্স পেমেন্ট নীতিমালা (Mixed Cart Advance Payment Rule)
                    </h4>
                    <span className="px-2 py-0.5 text-[10px] font-extrabold bg-amber-200 text-amber-900 rounded-md">
                      Mandatory 20% Escrow Deposit
                    </span>
                  </div>

                  <p className="text-xs font-black text-amber-900 mt-1.5 leading-relaxed">
                    ⚠️ আপনার কার্টে হোলসেল/ইমপোর্ট প্রোডাক্ট রয়েছে, তাই অর্ডারটি নিশ্চিত করতে অ্যাডভান্স পেমেন্ট সম্পন্ন করুন।
                  </p>

                  <p className="text-[11px] text-amber-800/95 mt-1 leading-snug">
                    কার্টের হোলসেল ({composition.wholesaleItems.length}) বা ইমপোর্ট ({composition.importItems.length}) প্রোডাক্টের প্রস্তুতকরণ ও কাস্টমস ক্লিয়ারেন্স নিশ্চিতে ন্যূনতম <strong>২০% (৳{financial.advanceAmount.toLocaleString()})</strong> এসক্রো অ্যাডভান্স ডিপোজিট বাধ্যতামূলক। বাকি <strong>৮০% (৳{financial.dueAmount.toLocaleString()})</strong> ডেলিভারির সময় ক্যাশ অন ডেলিভারিতে দিতে পারবেন।
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* Step 1: Destination District Selection */}
          <div className="bg-teal-50/60 border border-teal-200 p-4 rounded-2xl space-y-3">
            <div className="flex items-center gap-2 text-xs font-black text-[#008080] uppercase tracking-wider">
              <MapPin className="w-4 h-4 text-[#008080]" />
              <span>Select Delivery Destination District (৬৪টি জেলা)</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Delivery District <span className="text-rose-500">*</span>
                </label>
                <select
                  value={selectedDistrict}
                  onChange={(e) => setSelectedDistrict(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-teal-300 font-extrabold text-slate-900 bg-white focus:outline-none focus:ring-2 focus:ring-[#008080]/20 text-xs cursor-pointer"
                >
                  {INITIAL_DISTRICTS.map((d) => (
                    <option key={d.id} value={d.name}>
                      {d.name} ({d.bn_name}) - Base ৳{d.base_charge} ({d.division} Div)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 mb-1">
                  Street / Area Address Detail
                </label>
                <input
                  type="text"
                  value={deliveryAddress}
                  onChange={(e) => setDeliveryAddress(e.target.value)}
                  placeholder="e.g. House 12, Road 4, Sector 7, Uttara"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 bg-white focus:outline-none focus:border-[#008080]"
                />
              </div>
            </div>

            <p className="text-[11px] text-teal-800 font-medium">
              Selected District Base Charge: <strong>৳{calcResult.totalBaseCharge > 0 ? (calcResult.shipmentGroups[0]?.baseCharge || 60) : 60}</strong> (First 1.0 KG included). Extra weight charged at <strong>৳{calcResult.extraPerKgRate}/KG</strong>.
            </p>
          </div>

          {/* Step 2: Smart Order Grouping - Per Seller Shipment Breakdown */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-black text-sm text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <Boxes className="w-4 h-4 text-[#008080]" />
                <span>Smart Order Grouping & Seller Shipments ({calcResult.shipmentGroups.length} Separate Shipments)</span>
              </h3>
              <span className="text-[11px] font-bold text-slate-500 bg-slate-100 px-2.5 py-1 rounded-lg">
                Total Weight: {calcResult.totalWeightKg} KG
              </span>
            </div>

            <div className="space-y-4">
              {calcResult.shipmentGroups.map((group, groupIdx) => (
                <div
                  key={group.sellerId + groupIdx}
                  className="p-4 rounded-2xl border border-slate-200 bg-white shadow-2xs space-y-3"
                >
                  {/* Seller Header */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-slate-100">
                    <div className="flex items-center gap-2">
                      <Building2 className="w-4 h-4 text-[#008080]" />
                      <span className="font-extrabold text-xs text-slate-900">{group.sellerName}</span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-black bg-teal-50 text-[#008080] border border-teal-200">
                        Shipment #{groupIdx + 1}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-[11px] font-bold text-slate-600">
                      <span>Combined Weight: <strong>{group.combinedWeightKg} KG</strong></span>
                    </div>
                  </div>

                  {/* Items List in this Shipment */}
                  <div className="space-y-2 divide-y divide-slate-100">
                    {group.items.map((item, idx) => (
                      <div key={idx} className="pt-2 first:pt-0 flex items-center justify-between gap-3 text-xs">
                        <div className="flex items-center gap-2 flex-1">
                          <PackageCheck className="w-4 h-4 text-slate-400 shrink-0" />
                          <div>
                            <p className="font-bold text-slate-800 line-clamp-1">{item.productTitle}</p>
                            <p className="text-[10px] text-slate-500 flex items-center gap-2 flex-wrap">
                              <span className="flex items-center gap-1">
                                Segment:
                                <strong className={`capitalize px-1.5 py-0.5 rounded text-[10px] ${
                                  item.segment === 'wholesale'
                                    ? 'bg-amber-100 text-amber-900 font-bold'
                                    : item.segment === 'import'
                                    ? 'bg-teal-100 text-teal-900 font-bold'
                                    : 'bg-slate-100 text-slate-700'
                                }`}>
                                  {item.segment}
                                </strong>
                              </span>
                              <span>•</span>
                              <span>Weight: {item.unitWeightKg} KG/unit</span>
                              {item.segment === 'import' && (
                                <>
                                  <span>•</span>
                                  <span className="text-indigo-600 font-bold flex items-center gap-1">
                                    <Globe className="w-3 h-3" /> {item.originCountry} (Import Cost: ৳{item.importCostUnit})
                                  </span>
                                </>
                              )}
                            </p>
                          </div>
                        </div>

                        <div className="text-right">
                          <p className="font-bold text-slate-900">
                            {item.quantity} × ৳{item.price.toLocaleString()}
                          </p>
                          <p className="text-[10px] text-slate-500 font-mono">
                            Subtotal: ৳{(item.quantity * item.price).toLocaleString()}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Shipment Group Cost Breakdown Box */}
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1.5 text-[11px]">
                    <div className="flex justify-between text-slate-600">
                      <span>District Base Delivery Charge ({selectedDistrict})</span>
                      <span className="font-bold text-slate-900">৳{group.baseCharge}</span>
                    </div>

                    <div className="flex justify-between text-slate-600">
                      <span>
                        Extra Weight Charge ({group.extraWeightKg > 0 ? `${group.extraWeightKg} KG extra × ৳${calcResult.extraPerKgRate}` : 'First 1.0 KG Included'})
                      </span>
                      <span className="font-bold text-slate-900">৳{group.weightCharge}</span>
                    </div>

                    {group.importCost > 0 && (
                      <div className="flex justify-between text-indigo-700 font-medium">
                        <span className="flex items-center gap-1">
                          <Globe className="w-3.5 h-3.5" /> Bangladesh Import Duty & Port Handling Cost
                        </span>
                        <span className="font-black text-indigo-900">৳{group.importCost}</span>
                      </div>
                    )}

                    <div className="flex justify-between font-extrabold text-slate-900 pt-1.5 border-t border-slate-200 text-xs">
                      <span>Shipment Total Delivery Fee</span>
                      <span className="text-[#008080]">৳{group.totalDeliveryCharge.toLocaleString()}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Payment Method Selection */}
          <div className="bg-slate-50 border border-slate-200 p-4 rounded-2xl space-y-3">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-black text-slate-800 uppercase tracking-wider">
                Select Payment Gateway
              </label>
              {composition.requiresAdvance && (
                <span className="text-[11px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-md flex items-center gap-1">
                  <Zap className="w-3 h-3 fill-current text-amber-600" />
                  <span>20% Advance Escrow Required</span>
                </span>
              )}
            </div>

            {composition.requiresAdvance ? (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  {
                    id: 'bKash Direct Escrow (20% Advance)',
                    label: 'bKash Escrow Advance',
                    subtitle: `Pay 20% (৳${financial.advanceAmount.toLocaleString()}) Deposit`,
                    badge: 'Recommended',
                    activeColor: 'border-pink-500 bg-pink-50/50 text-pink-700 ring-pink-500/20',
                  },
                  {
                    id: 'Nagad Payment Gateway (20% Advance)',
                    label: 'Nagad Escrow Gateway',
                    subtitle: `Pay 20% (৳${financial.advanceAmount.toLocaleString()}) Deposit`,
                    badge: 'Instant',
                    activeColor: 'border-orange-500 bg-orange-50/50 text-orange-700 ring-orange-500/20',
                  },
                  {
                    id: 'Full Online Payment (100% Escrow)',
                    label: '100% Full Payment',
                    subtitle: `Pay ৳${grandTotal.toLocaleString()} Full Escrow`,
                    badge: 'Zero Due',
                    activeColor: 'border-[#008080] bg-teal-50/50 text-[#008080] ring-[#008080]/20',
                  },
                ].map((pm) => (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setPaymentMethod(pm.id)}
                    className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer relative ${
                      paymentMethod === pm.id
                        ? `${pm.activeColor} ring-2 shadow-xs`
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100/70'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="font-extrabold text-xs">{pm.label}</span>
                      <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-white/80 border border-slate-200 text-slate-700">
                        {pm.badge}
                      </span>
                    </div>
                    <p className="text-[11px] font-medium opacity-90">{pm.subtitle}</p>
                  </button>
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { id: 'Cash on Delivery (COD)', label: 'Cash on Delivery (COD)' },
                  { id: 'bKash Direct Escrow', label: 'bKash Direct Escrow' },
                  { id: 'Nagad Payment Gateway', label: 'Nagad Payment Gateway' },
                ].map((pm) => (
                  <button
                    key={pm.id}
                    type="button"
                    onClick={() => setPaymentMethod(pm.id)}
                    className={`p-3 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                      paymentMethod === pm.id
                        ? 'bg-white text-[#008080] border-[#008080] ring-2 ring-[#008080]/20 shadow-xs'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    {pm.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Modal Sticky Footer - Grand Totals & Place Order Button */}
        <div className="p-5 border-t border-slate-200 bg-white space-y-3">
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between text-slate-600">
              <span>Products Subtotal ({cart.reduce((sum, i) => sum + i.quantity, 0)} Items)</span>
              <span className="font-bold text-slate-900">৳{itemsSubtotal.toLocaleString()}</span>
            </div>

            <div className="flex justify-between text-slate-600">
              <span>Total District Base Shipping ({calcResult.shipmentGroups.length} Shipments)</span>
              <span className="font-bold text-slate-900">৳{calcResult.totalBaseCharge.toLocaleString()}</span>
            </div>

            {calcResult.totalWeightCharge > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>Total Cumulative Extra Weight Charge</span>
                <span className="font-bold text-slate-900">৳{calcResult.totalWeightCharge.toLocaleString()}</span>
              </div>
            )}

            {calcResult.totalImportCost > 0 && (
              <div className="flex justify-between text-indigo-700">
                <span>Total Import Cost (Customs & Logistics)</span>
                <span className="font-bold text-indigo-900">৳{calcResult.totalImportCost.toLocaleString()}</span>
              </div>
            )}

            <div className="flex justify-between text-sm font-black text-slate-900 pt-2 border-t border-slate-200">
              <span>Grand Total Amount</span>
              <span className="text-xl text-[#008080] font-mono">
                ৳{grandTotal.toLocaleString()}
              </span>
            </div>

            {/* Advance Deposit & Due Breakdown */}
            {composition.requiresAdvance && (
              <div className="mt-2 pt-2 border-t border-amber-200 bg-amber-50/80 p-2.5 rounded-xl space-y-1.5">
                <div className="flex justify-between text-xs font-black text-amber-950">
                  <span className="flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-amber-600 fill-current" />
                    <span>Payable Now (20% Escrow Advance Deposit):</span>
                  </span>
                  <span className="text-base text-amber-900 font-mono">
                    ৳{financial.advanceAmount.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between text-[11px] font-bold text-slate-600">
                  <span>Remaining Due on Delivery (Pay at Doorstep):</span>
                  <span className="text-slate-800 font-mono">৳{financial.dueAmount.toLocaleString()}</span>
                </div>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-4 pt-1">
            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              <ShieldCheck className="w-4 h-4 text-[#008080] shrink-0" />
              <span>Multi-Vendor Escrow Protection Active</span>
            </div>

            {/* Dynamic Checkout Action Button */}
            {composition.requiresAdvance ? (
              <button
                type="button"
                onClick={handlePlaceOrder}
                disabled={isSubmitting || cart.length === 0}
                className="px-7 py-3.5 bg-gradient-to-r from-amber-600 via-amber-700 to-amber-800 hover:from-amber-700 hover:to-amber-900 text-white font-black text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50 active:scale-98"
              >
                {isSubmitting ? (
                  <span>Processing Advance Payment...</span>
                ) : (
                  <>
                    <Zap className="w-4 h-4 fill-current text-amber-200" />
                    <span>Pay Advance ৳{financial.advanceAmount.toLocaleString()}</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            ) : (
              <button
                type="button"
                onClick={handlePlaceOrder}
                disabled={isSubmitting || cart.length === 0}
                className="px-6 py-3 bg-[#008080] hover:bg-[#006666] text-white font-extrabold text-xs rounded-xl shadow-md transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50 active:scale-98"
              >
                {isSubmitting ? (
                  <span>Generating Order...</span>
                ) : (
                  <>
                    <span>Confirm & Place Order</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
