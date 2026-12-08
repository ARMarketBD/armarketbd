import React, { useState, useEffect } from 'react';
import {
  TicketPercent,
  Plus,
  Search,
  Sparkles,
  Trophy,
  DollarSign,
  Sliders,
  Calendar,
  X,
  Check,
  CheckCircle2,
  AlertTriangle,
  RotateCcw,
  Copy,
  Trash2,
  Edit2,
  Zap,
  Tag,
  ArrowRight,
  Users,
  ShieldCheck,
  Eye,
  Radio,
  Layers,
  Upload,
  Image as ImageIcon,
  Lock,
} from 'lucide-react';
import { CouponItem, couponService, COUPONS_UPDATED_EVENT } from '../../../services/couponService';
import { categoryService, CategoryItem } from '../../../services/categoryService';
import { uploadOptimizedImage, isSupportedImageFile } from '../../../services/imageUploadService';
import { usePagination } from '../../../hooks/usePagination';
import { PaginationControl } from '../../PaginationControl';
import { useAuth } from '../../../context/AuthContext';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';

interface CouponManagementViewProps {
  onShowToast: (message: string) => void;
}

export const CouponManagementView: React.FC<CouponManagementViewProps> = ({ onShowToast }) => {
  const { user } = useAuth();
  const canCreate = hasModuleActionPermission(user, 'coupon', 'create');
  const canEdit = hasModuleActionPermission(user, 'coupon', 'edit');
  const canDelete = hasModuleActionPermission(user, 'coupon', 'delete');
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterTab, setFilterTab] = useState<'all' | 'active' | 'first_order' | 'inactive'>('all');
  const [categories, setCategories] = useState<CategoryItem[]>([]);

  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<CouponItem | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // Form State
  const [formCode, setFormCode] = useState('');
  const [formDiscountType, setFormDiscountType] = useState<'percentage' | 'fixed' | 'free_shipping'>('percentage');
  const [formValue, setFormValue] = useState<string>('0.00');

  // Retention Triggers
  const [formFirstOrderOnly, setFormFirstOrderOnly] = useState(false);

  // Funding & Marketplace Logic
  const [formFundedBy, setFormFundedBy] = useState('Admin (Platform)');
  const [formSellerType, setFormSellerType] = useState('All Merchants');
  const [formCategoryRestriction, setFormCategoryRestriction] = useState('All Categories');

  // Usage Limits & Validity (Per User Limit is strictly enforced as 1 automatically)
  const [formMinPurchase, setFormMinPurchase] = useState('0');
  const [formMaxDiscount, setFormMaxDiscount] = useState('');
  const [formTotalUsageLimit, setFormTotalUsageLimit] = useState('100');
  const [formStartDate, setFormStartDate] = useState('');
  const [formExpiryDate, setFormExpiryDate] = useState('');
  const [formPopupDeadlineHours, setFormPopupDeadlineHours] = useState('24');

  // Promote via Banner Popup & Banner Image
  const [formPromoteBannerPopup, setFormPromoteBannerPopup] = useState(false);
  const [formBannerImage, setFormBannerImage] = useState<string>('');
  const [formStatus, setFormStatus] = useState<'active' | 'inactive'>('active');

  // Permanent Delete Modal State
  const [deletingCoupon, setDeletingCoupon] = useState<CouponItem | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Load Data
  const loadCoupons = async (showLoading = false) => {
    if (showLoading) setLoading(true);
    try {
      const list = await couponService.getCoupons();
      setCoupons(list);
    } catch {
      // Ignored
    } finally {
      if (showLoading) setLoading(false);
    }
  };

  useEffect(() => {
    loadCoupons(true);
    try {
      setCategories(categoryService.getCategories());
    } catch {
      // Ignored
    }

    const handleUpdate = (e: any) => {
      if (e?.detail?.coupons && Array.isArray(e.detail.coupons)) {
        setCoupons(e.detail.coupons);
      } else {
        loadCoupons(false);
      }
    };

    window.addEventListener(COUPONS_UPDATED_EVENT, handleUpdate as EventListener);
    return () => {
      window.removeEventListener(COUPONS_UPDATED_EVENT, handleUpdate as EventListener);
    };
  }, []);

  // Open Modal for Create
  const handleOpenCreateModal = () => {
    setEditingCoupon(null);
    setFormCode('');
    setFormDiscountType('percentage');
    setFormValue('0.00');
    setFormFirstOrderOnly(false);
    setFormFundedBy('Admin (Platform)');
    setFormSellerType('All Merchants');
    setFormCategoryRestriction('All Categories');
    setFormMinPurchase('0');
    setFormMaxDiscount('');
    setFormTotalUsageLimit('100');

    const todayStr = new Date().toISOString().split('T')[0];
    const expiryStr = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString().split('T')[0];
    setFormStartDate(todayStr);
    setFormExpiryDate(expiryStr);
    setFormPopupDeadlineHours('24');
    setFormPromoteBannerPopup(false);
    setFormBannerImage('');
    setFormStatus('active');

    setIsModalOpen(true);
  };

  // Open Modal for Edit
  const handleOpenEditModal = (coupon: CouponItem) => {
    setEditingCoupon(coupon);
    setFormCode(coupon.code);
    setFormDiscountType(coupon.discountType);
    setFormValue(coupon.value.toString());
    setFormFirstOrderOnly(coupon.firstOrderOnly);
    setFormFundedBy(coupon.fundedBy || 'Admin (Platform)');
    setFormSellerType(coupon.sellerType || 'All Merchants');
    setFormCategoryRestriction(coupon.categoryRestriction || 'All Categories');
    setFormMinPurchase(coupon.minPurchase?.toString() || '0');
    setFormMaxDiscount(coupon.maxDiscount !== undefined ? coupon.maxDiscount.toString() : '');
    setFormTotalUsageLimit(coupon.totalUsageLimit?.toString() || '100');
    const todayStr = new Date().toISOString().split('T')[0];
    const expiryStr = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString().split('T')[0];
    setFormStartDate(coupon.startDate || todayStr);
    setFormExpiryDate(coupon.expiryDate || expiryStr);
    setFormPopupDeadlineHours(coupon.popupDeadlineHours?.toString() || '24');
    setFormPromoteBannerPopup(coupon.promoteBannerPopup || false);
    setFormBannerImage(coupon.bannerImage || '');
    setFormStatus(coupon.status === 'inactive' ? 'inactive' : 'active');

    setIsModalOpen(true);
  };

  // Submit Handler
  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formCode.trim()) {
      onShowToast('⚠️ Please enter a valid coupon code.');
      return;
    }

    const parsedVal = formDiscountType === 'free_shipping' ? 0 : parseFloat(formValue);
    if (formDiscountType !== 'free_shipping' && (isNaN(parsedVal) || parsedVal < 0)) {
      onShowToast('⚠️ Please specify a valid discount value.');
      return;
    }

    if (!formFirstOrderOnly && (!formStartDate || !formExpiryDate)) {
      onShowToast('⚠️ Please provide Start Date and Expiry Date.');
      return;
    }

    if (formFirstOrderOnly && formStatus === 'active' && activeFirstOrderCoupon) {
      onShowToast(
        `⚠️ Active coupon "${activeFirstOrderCoupon.code}" already has First Order Only enabled. Turn off First Order Only on "${activeFirstOrderCoupon.code}" or set it to Inactive first.`
      );
      return;
    }

    setSubmitting(true);
    const payload: Partial<CouponItem> = {
      code: formCode.trim().toUpperCase(),
      discountType: formDiscountType,
      value: parsedVal,
      firstOrderOnly: formFirstOrderOnly,
      fundedBy: formFundedBy,
      sellerType: formSellerType,
      categoryRestriction: formCategoryRestriction,
      minPurchase: parseFloat(formMinPurchase) || 0,
      maxDiscount: formMaxDiscount ? parseFloat(formMaxDiscount) : undefined,
      totalUsageLimit: parseInt(formTotalUsageLimit, 10) || 100,
      perUserLimit: 1,
      startDate: formFirstOrderOnly ? '' : formStartDate,
      expiryDate: formFirstOrderOnly ? '' : formExpiryDate,
      popupDeadlineHours: parseInt(formPopupDeadlineHours, 10) || 24,
      promoteBannerPopup: formPromoteBannerPopup,
      bannerImage: formBannerImage,
      status: formStatus,
    };

    try {
      if (editingCoupon) {
        const res = await couponService.updateCoupon(editingCoupon.id, payload);
        if (res.success) {
          if (res.coupon) {
            const updatedCoupon = res.coupon;
            setCoupons((prev) => prev.map((c) => (c.id === editingCoupon.id ? updatedCoupon : c)));
          }
          onShowToast(`🎉 Coupon "${payload.code}" updated successfully!`);
          setIsModalOpen(false);
          await loadCoupons(false);
        } else {
          onShowToast(res.error || 'Failed to update coupon');
        }
      } else {
        const res = await couponService.createCoupon(payload);
        if (res.success) {
          if (res.coupon) {
            const newCoupon = res.coupon;
            // Real-time instant update: Table and Counters update with 0ms delay without page refresh
            setCoupons((prev) => [newCoupon, ...prev.filter((c) => c.id !== newCoupon.id && c.code !== newCoupon.code)]);
          }
          onShowToast(res.message || `🚀 Coupon "${payload.code}" launched to ecosystem successfully!`);
          setIsModalOpen(false);
          await loadCoupons(false);
        } else {
          onShowToast(res.error || 'Failed to launch coupon');
        }
      }
    } catch {
      onShowToast('An unexpected error occurred while saving the coupon.');
    } finally {
      setSubmitting(false);
    }
  };

  // Toggle Active / Inactive Status
  const handleToggleStatus = async (coupon: CouponItem) => {
    try {
      const res = await couponService.toggleCouponStatus(coupon.id);
      if (res.success) {
        if (res.coupon) {
          const toggledCoupon = res.coupon;
          setCoupons((prev) => prev.map((c) => (c.id === coupon.id ? toggledCoupon : c)));
        }
        const isNowActive = res.coupon?.status === 'active';
        if (isNowActive) {
          onShowToast(`✅ Coupon "${coupon.code}" is now Active (Live across platform, dashboards, and checkout).`);
        } else {
          onShowToast(`⚠️ Coupon "${coupon.code}" is now Inactive (Removed from live dashboards, portal, and checkout).`);
        }
        await loadCoupons(false);
      } else {
        onShowToast(res.error || 'Failed to update coupon status');
      }
    } catch {
      onShowToast('Failed to update coupon status');
    }
  };

  // Delete Coupon (Trigger permanent delete modal)
  const handleDeleteCoupon = (coupon: CouponItem) => {
    setDeletingCoupon(coupon);
  };

  // Confirm Permanent Deletion
  const handleConfirmDelete = async () => {
    if (!deletingCoupon) return;
    setIsDeleting(true);
    try {
      const res = await couponService.deleteCoupon(deletingCoupon.id);
      if (res.success) {
        setCoupons((prev) => prev.filter((c) => c.id !== deletingCoupon.id));
        onShowToast(`🗑️ Coupon "${deletingCoupon.code}" permanently deleted from ecosystem.`);
        setDeletingCoupon(null);
        await loadCoupons(false);
      } else {
        onShowToast(res.error || 'Failed to delete coupon');
      }
    } catch {
      onShowToast('Failed to delete coupon');
    } finally {
      setIsDeleting(false);
    }
  };

  // Copy Code
  const handleCopyCode = (code: string) => {
    try {
      navigator.clipboard.writeText(code);
      setCopiedCode(code);
      onShowToast(`Copied "${code}" to clipboard!`);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      // Fallback
    }
  };

  // Filter Coupons
  const filteredCoupons = coupons.filter((c) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const matchCode = c.code.toLowerCase().includes(q);
      const matchCat = c.categoryRestriction?.toLowerCase().includes(q);
      const matchFund = c.fundedBy?.toLowerCase().includes(q);
      if (!matchCode && !matchCat && !matchFund) return false;
    }

    if (filterTab === 'active') return c.status === 'active';
    if (filterTab === 'first_order') return c.firstOrderOnly;
    if (filterTab === 'inactive') return c.status === 'inactive' || c.status === 'expired';
    return true;
  });

  const couponPagination = usePagination({
    totalItems: filteredCoupons.length,
    resetKey: [searchQuery, filterTab],
  });
  const paginatedCoupons = couponPagination.paginateItems(filteredCoupons);

  // Top Metrics
  const activeCount = coupons.filter((c) => c.status === 'active').length;
  const totalUses = coupons.reduce((sum, c) => sum + (c.timesUsed || 0), 0);
  const bannerPopupCount = coupons.filter((c) => c.firstOrderOnly && c.promoteBannerPopup && c.status === 'active').length;

  // Single Active "First Order Only" Coupon Rule
  const activeFirstOrderCoupon = coupons.find(
    (c) => Boolean(c.firstOrderOnly) && c.status === 'active' && c.id !== editingCoupon?.id
  );
  const isFirstOrderToggleLocked = Boolean(activeFirstOrderCoupon) && !formFirstOrderOnly;
  const isActivateStatusLocked = Boolean(activeFirstOrderCoupon) && formFirstOrderOnly;

  return (
    <div className="space-y-6">
      {/* 1. Header Banner with "Add New Coupon" Button (Requirement 1) */}
      <div className="bg-white rounded-2xl p-6 border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider text-[#008080] bg-teal-50 px-2 py-0.5 rounded">
              Marketplace & E-commerce
            </span>
            <span className="inline-flex items-center gap-1.5 text-[10px] uppercase font-bold tracking-wider text-teal-800 bg-teal-50 px-2.5 py-0.5 rounded-full border border-teal-200">
              <Sparkles className="w-3 h-3 text-[#008080]" />
              Smart Retention Ecosystem
            </span>
          </div>
          <h2 className="text-xl font-bold text-slate-900 tracking-tight flex items-center gap-2">
            <TicketPercent className="w-5 h-5 text-[#008080]" />
            Coupon & Promotional Voucher Management
          </h2>
          <p className="text-xs text-slate-500 mt-1 max-w-2xl">
            Design high-converting retention vouchers, manage multi-party merchant funding, configure intention triggers, and launch sitewide promotional banner modals.
          </p>
        </div>

        {/* REQUIRED ATTRACTIVE "Add New Coupon" BUTTON */}
        {canCreate && (
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={handleOpenCreateModal}
              className="px-5 py-2.5 bg-[#008080] hover:bg-[#006666] text-white font-bold text-xs rounded-xl shadow-md shadow-teal-700/20 hover:shadow-lg hover:shadow-teal-700/30 transition-all flex items-center gap-2 cursor-pointer active:scale-98"
            >
              <Plus className="w-4 h-4 stroke-[2.5]" />
              <span>Add New Coupon</span>
            </button>
          </div>
        )}
      </div>

      {/* 2. Key Metrics Overview (4 Metric Cards) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Total Coupons</span>
            <Tag className="w-4 h-4 text-[#008080]" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2 font-mono">
            {coupons.length}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Configured in ecosystem</p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-teal-200/80 shadow-xs bg-gradient-to-br from-white to-teal-50/20">
          <div className="flex items-center justify-between text-xs font-semibold text-[#008080]">
            <span>Active Campaigns</span>
            <CheckCircle2 className="w-4 h-4 text-[#008080]" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2 font-mono">
            {activeCount}
          </div>
          <p className="text-[11px] text-teal-600 mt-1">Live & claimable by buyers</p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Redemption Volume</span>
            <Users className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2 font-mono">
            {totalUses}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Successful checkout uses</p>
        </div>

        <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
            <span>Banner Popups</span>
            <Radio className="w-4 h-4 text-indigo-600 animate-pulse" />
          </div>
          <div className="text-2xl font-black text-slate-900 mt-2 font-mono">
            {bannerPopupCount}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">Live customer modals active</p>
        </div>
      </div>

      {/* 3. Search & Filter Bar */}
      <div className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Filter Navigation Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
          {[
            { key: 'all', label: 'All Coupons', count: coupons.length },
            { key: 'active', label: 'Active', count: activeCount },
            { key: 'first_order', label: 'First Order Only', count: coupons.filter((c) => c.firstOrderOnly).length },
            { key: 'inactive', label: 'Inactive / Expired', count: coupons.filter((c) => c.status !== 'active').length },
          ].map((tab) => {
            const isActive = filterTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilterTab(tab.key as any)}
                className={`flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap cursor-pointer ${
                  isActive
                    ? 'bg-[#008080] text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] font-black px-1.5 py-0.2 rounded-full ${
                    isActive ? 'bg-white/20 text-white' : 'bg-slate-200/70 text-slate-600'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Search Input */}
        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search code, category, funding..."
            className="w-full pl-9 pr-4 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-2 focus:ring-teal-500/10 bg-slate-50/50 hover:bg-white transition-all font-medium placeholder:text-slate-400"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600 text-xs font-bold cursor-pointer"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {/* 4. Coupons Ecosystem Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="p-4 bg-slate-50/80 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TicketPercent className="w-4 h-4 text-[#008080]" />
            <h3 className="text-sm font-black text-slate-900 uppercase tracking-wider">
              Configured Promotional Vouchers ({filteredCoupons.length})
            </h3>
          </div>
          <span className="text-[11px] font-bold text-slate-500">
            Real-time validation engine
          </span>
        </div>

        {loading ? (
          <div className="py-16 text-center text-slate-400">
            <RotateCcw className="w-8 h-8 mx-auto mb-2 animate-spin text-[#008080]" />
            <p className="text-xs font-semibold">Loading promotional vouchers...</p>
          </div>
        ) : filteredCoupons.length === 0 ? (
          <div className="py-16 text-center text-slate-400">
            <TicketPercent className="w-10 h-10 mx-auto mb-3 text-slate-300" />
            <p className="text-sm font-bold text-slate-700">No matching coupons found</p>
            <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
              Click &quot;Add New Coupon&quot; to configure your first retention voucher and trigger promotional popups.
            </p>
            {canCreate && (
              <button
                type="button"
                onClick={handleOpenCreateModal}
                className="mt-4 px-4 py-2 bg-[#008080] text-white text-xs font-bold rounded-xl hover:bg-[#006666] transition-colors inline-flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Coupon</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 text-[11px] font-black uppercase tracking-wider">
                <tr>
                  <th className="py-3 px-4">Coupon Code & Value</th>
                  <th className="py-3 px-3">Retention Triggers</th>
                  <th className="py-3 px-3">Funding & Scope</th>
                  <th className="py-3 px-3">Usage Limits</th>
                  <th className="py-3 px-3">Validity</th>
                  <th className="py-3 px-3 text-center">Banner Popup</th>
                  <th className="py-3 px-3 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {paginatedCoupons.map((coupon) => (
                  <tr key={coupon.id} className="hover:bg-slate-50/70 transition-colors">
                    {/* Code & Value */}
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-black text-sm text-slate-900 bg-slate-100 px-2 py-0.5 rounded border border-slate-200 flex items-center gap-1.5">
                          {coupon.code}
                          <button
                            type="button"
                            onClick={() => handleCopyCode(coupon.code)}
                            className="text-slate-400 hover:text-[#008080] transition-colors cursor-pointer"
                            title="Copy code"
                          >
                            {copiedCode === coupon.code ? (
                              <Check className="w-3 h-3 text-emerald-600" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                          </button>
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span className="text-[#008080] font-black text-xs">
                          {coupon.discountType === 'percentage'
                            ? `${coupon.value}% OFF`
                            : coupon.discountType === 'fixed'
                            ? `৳${coupon.value.toLocaleString()} FLAT`
                            : 'FREE SHIPPING'}
                        </span>
                        {coupon.minPurchase > 0 && (
                          <span className="text-[10px] text-slate-400">
                            (Min ৳{coupon.minPurchase})
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Retention Triggers */}
                    <td className="py-3.5 px-3">
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {coupon.firstOrderOnly ? (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <Trophy className="w-2.5 h-2.5" />
                            First Order Only
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                            All Eligible Accounts
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Funding & Scope */}
                    <td className="py-3.5 px-3">
                      <div className="font-semibold text-slate-800">
                        {coupon.fundedBy}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {coupon.categoryRestriction}
                      </div>
                      <div className="text-[10px] text-slate-400">
                        {coupon.sellerType}
                      </div>
                    </td>

                    {/* Usage Limits */}
                    <td className="py-3.5 px-3">
                      <div className="flex items-center gap-1.5 font-mono font-bold text-slate-700">
                        <span>{coupon.timesUsed || 0}</span>
                        <span className="text-slate-400 font-normal">/</span>
                        <span>{coupon.totalUsageLimit} uses</span>
                      </div>
                      <div className="w-24 bg-slate-100 rounded-full h-1.5 mt-1 overflow-hidden border border-slate-200/60">
                        <div
                          className="bg-[#008080] h-full rounded-full transition-all"
                          style={{
                            width: `${Math.min(100, ((coupon.timesUsed || 0) / (coupon.totalUsageLimit || 1)) * 100)}%`,
                          }}
                        />
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        Max 1 per account
                      </div>
                    </td>

                    {/* Validity */}
                    <td className="py-3.5 px-3 font-mono text-[11px] text-slate-600">
                      {coupon.firstOrderOnly ? (
                        <div>
                          <div className="text-emerald-700 font-sans font-bold">Active until disabled</div>
                          <div className="text-[10px] text-slate-400 font-sans">No calendar expiry</div>
                          <div className="text-[10px] text-teal-800 font-sans font-semibold mt-0.5">
                            Window: {coupon.popupDeadlineHours || 24}h
                          </div>
                        </div>
                      ) : (
                        <div>
                          <div>Start: {coupon.startDate || 'Immediate'}</div>
                          <div className="text-slate-900 font-bold">Exp: {coupon.expiryDate}</div>
                        </div>
                      )}
                    </td>

                    {/* Banner Popup */}
                    <td className="py-3.5 px-3 text-center">
                      {coupon.status !== 'active' ? (
                        <span className="inline-flex items-center text-[10px] font-semibold text-slate-400 bg-slate-100 px-2 py-0.5 rounded-full border border-slate-200">
                          Inactive
                        </span>
                      ) : coupon.firstOrderOnly && coupon.promoteBannerPopup ? (
                        <div>
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-50 text-[#008080] border border-teal-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-[#008080] animate-ping" />
                            Popup Live
                          </span>
                          <div className="text-[10px] font-mono text-teal-800 font-bold mt-0.5">
                            {coupon.popupDeadlineHours || 24}h Window
                          </div>
                        </div>
                      ) : (
                        <span className="text-[10px] text-slate-400">Disabled</span>
                      )}
                    </td>

                    {/* Status Toggle */}
                    <td className="py-3.5 px-3 text-center">
                      {coupon.status === 'expired' ? (
                        <span
                          className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-300 shadow-2xs"
                          title="Status: Expired (Offer deadline passed, blocked at checkout)"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                          Expired
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => canEdit && handleToggleStatus(coupon)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-bold transition-all shadow-2xs ${
                            canEdit ? 'cursor-pointer' : 'cursor-default opacity-80'
                          } ${
                            coupon.status === 'active'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-300 hover:bg-emerald-100 hover:border-emerald-400'
                              : 'bg-slate-100 text-slate-600 border border-slate-300 hover:bg-slate-200'
                          }`}
                          title={
                            !canEdit
                              ? `Status: ${coupon.status === 'active' ? 'Active' : 'Inactive'}`
                              : coupon.status === 'active'
                              ? 'Status: Active. Click to deactivate (vanishes from platform & discounts disabled)'
                              : 'Status: Inactive. Click to activate (live across platform)'
                          }
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              coupon.status === 'active' ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'
                            }`}
                          />
                          {coupon.status === 'active' ? 'Active' : 'Inactive'}
                        </button>
                      )}
                    </td>

                    {/* Actions */}
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() => handleOpenEditModal(coupon)}
                            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                            title="Edit coupon"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {canDelete && (
                          <button
                            type="button"
                            onClick={() => handleDeleteCoupon(coupon)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                            title="Permanently delete coupon"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {!canEdit && !canDelete && (
                          <span className="text-[11px] text-slate-400 font-medium">View Only</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <PaginationControl
          page={couponPagination.page}
          pageSize={couponPagination.pageSize}
          totalItems={couponPagination.totalItems}
          totalPages={couponPagination.totalPages}
          onPageChange={couponPagination.setPage}
          onPageSizeChange={couponPagination.setPageSize}
          itemLabel="coupons"
          hideWhenEmpty
        />
      </div>

      {/* =========================================================================
          5. DEDICATED FORM MODAL (EXACTLY MATCHING THE USER SCREENSHOT - Req 2)
          ========================================================================= */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto animate-fade-in">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200/90 w-full max-w-2xl my-auto overflow-hidden animate-scale-in">
            {/* Modal Top Header Bar with Teal Accent line */}
            <div className="h-1.5 bg-[#008080] w-full" />
            <div className="p-5 sm:p-7 space-y-6">
              {/* Optional Top Close Button */}
              <div className="flex items-center justify-between pb-1 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <TicketPercent className="w-5 h-5 text-[#008080]" />
                  <h3 className="text-base font-bold text-slate-900">
                    {editingCoupon ? 'Configure Coupon Campaign' : 'Create Ecosystem Coupon'}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="w-8 h-8 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100 flex items-center justify-center transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleSubmitForm} className="space-y-5">
                {/* 1. TOP ROW: COUPON CODE, DISCOUNT TYPE, VALUE */}
                <div className={`grid grid-cols-1 ${formDiscountType === 'free_shipping' ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-3.5`}>
                  {/* COUPON CODE */}
                  <div>
                    <label className="block text-[11px] font-black uppercase tracking-wider text-teal-800 mb-1.5">
                      COUPON CODE
                    </label>
                    <input
                      type="text"
                      value={formCode}
                      onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                      placeholder="E.G.  SAVE20"
                      required
                      className="w-full px-3.5 py-2.5 text-xs font-mono font-bold uppercase rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-2 focus:ring-teal-500/10 bg-white placeholder:text-slate-300 text-slate-900 shadow-2xs"
                    />
                  </div>

                  {/* DISCOUNT TYPE */}
                  <div>
                    <label className="block text-[11px] font-black uppercase tracking-wider text-teal-800 mb-1.5">
                      DISCOUNT TYPE
                    </label>
                    <div className="relative">
                      <select
                        value={formDiscountType}
                        onChange={(e) => {
                          const val = e.target.value as any;
                          setFormDiscountType(val);
                          if (val === 'free_shipping') {
                            setFormValue('0.00');
                          }
                        }}
                        className="w-full px-3.5 py-2.5 text-xs font-medium rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-2 focus:ring-teal-500/10 bg-white text-slate-800 appearance-none shadow-2xs pr-8 cursor-pointer"
                      >
                        <option value="percentage">Percentage (%)</option>
                        <option value="fixed">Fixed Amount (৳)</option>
                        <option value="free_shipping">Free Shipping</option>
                      </select>
                      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-slate-400">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                        </svg>
                      </div>
                    </div>
                  </div>

                  {/* VALUE (Automatically hidden when Free Shipping is selected) */}
                  {formDiscountType !== 'free_shipping' && (
                    <div className="animate-fade-in">
                      <label className="block text-[11px] font-black uppercase tracking-wider text-teal-800 mb-1.5">
                        VALUE
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        min="0"
                        value={formValue}
                        onChange={(e) => setFormValue(e.target.value)}
                        placeholder="0.00"
                        required
                        className="w-full px-3.5 py-2.5 text-xs font-mono font-bold rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-2 focus:ring-teal-500/10 bg-white placeholder:text-slate-300 text-slate-900 shadow-2xs"
                      />
                    </div>
                  )}
                </div>

                {/* Free Shipping Notice Banner */}
                {formDiscountType === 'free_shipping' && (
                  <div className="p-3 bg-teal-50/70 border border-teal-200/80 rounded-xl text-xs text-teal-800 flex items-center gap-2 animate-fade-in">
                    <CheckCircle2 className="w-4 h-4 text-[#008080] shrink-0" />
                    <span>
                      <strong>Free Shipping Mode:</strong> VALUE input field is automatically hidden. Applying this coupon makes the customer&apos;s shipping charge completely <strong>Free (0 ৳)</strong>.
                    </span>
                  </div>
                )}

                {/* 2. CARD: RETENTION TRIGGERS */}
                <div className="rounded-2xl border border-emerald-300/80 bg-emerald-50/20 p-4 space-y-3">
                  <div className="flex items-center gap-1.5 text-emerald-800 font-extrabold text-[11px] uppercase tracking-wider">
                    <Trophy className="w-3.5 h-3.5 text-emerald-600" />
                    <span>RETENTION TRIGGERS</span>
                  </div>

                  {/* First Order Only Switch */}
                  <div className={`p-3.5 rounded-xl border flex items-center justify-between gap-4 shadow-2xs ${
                    isFirstOrderToggleLocked
                      ? 'bg-slate-100/80 border-slate-200'
                      : 'bg-white/90 border-emerald-200/70'
                  }`}>
                    <div>
                      <div className="text-xs font-bold text-slate-800 flex items-center gap-1.5 flex-wrap">
                        <span>First Order Only</span>
                        {formFirstOrderOnly && (
                          <span className="text-[9px] font-black uppercase text-[#008080] bg-teal-50 px-1.5 py-0.5 rounded-full border border-teal-200">
                            New Account Offer
                          </span>
                        )}
                        {isFirstOrderToggleLocked && activeFirstOrderCoupon && (
                          <span className="inline-flex items-center gap-1 text-[9px] font-black uppercase text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded-full border border-amber-200">
                            <Lock className="w-2.5 h-2.5" />
                            Locked ({activeFirstOrderCoupon.code} Active)
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 font-medium mt-0.5">
                        Valid once for newly registered customer accounts created after this coupon launches. Calendar dates are hidden and the coupon stays active until manually disabled.
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={isFirstOrderToggleLocked}
                      aria-disabled={isFirstOrderToggleLocked}
                      onClick={() => {
                        if (isFirstOrderToggleLocked) return;
                        const nextVal = !formFirstOrderOnly;
                        setFormFirstOrderOnly(nextVal);
                        if (nextVal && (!formPopupDeadlineHours || formPopupDeadlineHours === '0')) {
                          setFormPopupDeadlineHours('24');
                        }
                      }}
                      className={`relative inline-flex h-5 w-9 shrink-0 rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        isFirstOrderToggleLocked
                          ? 'bg-slate-200 cursor-not-allowed opacity-60'
                          : formFirstOrderOnly
                          ? 'bg-[#008080] cursor-pointer'
                          : 'bg-slate-300 cursor-pointer'
                      }`}
                      title={
                        isFirstOrderToggleLocked && activeFirstOrderCoupon
                          ? `Locked: Active coupon "${activeFirstOrderCoupon.code}" already has First Order Only enabled.`
                          : 'Restrict coupon to first orders of new customer accounts created after launch'
                      }
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                          formFirstOrderOnly ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {activeFirstOrderCoupon && (
                    <div className="p-2.5 rounded-xl bg-amber-50/90 border border-amber-200 text-[11px] text-amber-900 flex items-start gap-2">
                      <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                      <span>
                        <strong>First Order Only Locked:</strong> Another active coupon (<strong>{activeFirstOrderCoupon.code}</strong>) already has First Order Only enabled. Turn off First Order Only on <strong>{activeFirstOrderCoupon.code}</strong> or set it to Inactive to unlock this option.
                      </span>
                    </div>
                  )}
                </div>

                {/* 3. CARD: FUNDING & MARKETPLACE LOGIC + USAGE LIMITS & VALIDITY */}
                <div className="rounded-2xl border border-slate-200 bg-slate-50/40 p-4 space-y-4">
                  {/* Subhead A: FUNDING & MARKETPLACE LOGIC */}
                  <div>
                    <div className="flex items-center gap-1.5 text-teal-800 font-extrabold text-[11px] uppercase tracking-wider mb-2.5">
                      <DollarSign className="w-3.5 h-3.5 text-[#008080]" />
                      <span>FUNDING & MARKETPLACE LOGIC</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {/* Coupon Funded By */}
                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 mb-1">
                          Coupon Funded By
                        </label>
                        <div className="relative">
                          <select
                            value={formFundedBy}
                            onChange={(e) => setFormFundedBy(e.target.value)}
                            className="w-full px-3 py-2 text-xs font-medium rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] bg-white text-slate-800 appearance-none pr-7 cursor-pointer"
                          >
                            <option value="Admin (Platform)">Admin (Platform)</option>
                            <option value="Seller / Merchant">Seller / Merchant</option>
                            <option value="Shared 50/50">Shared 50/50</option>
                          </select>
                          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-slate-400">
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                            </svg>
                          </div>
                        </div>
                      </div>

                      {/* Apply For Seller Type */}
                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 mb-1">
                          Apply For Seller Type
                        </label>
                        <div className="relative">
                          <select
                            value={formSellerType}
                            onChange={(e) => setFormSellerType(e.target.value)}
                            className="w-full px-3 py-2 text-xs font-medium rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] bg-white text-slate-800 appearance-none pr-7 cursor-pointer"
                          >
                            <option value="All Merchants">All Merchants</option>
                            <option value="Verified Retailers">Verified Retailers</option>
                            <option value="Wholesalers Only">Wholesalers Only</option>
                            <option value="Exclusive Partners">Exclusive Partners</option>
                          </select>
                          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-slate-400">
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                            </svg>
                          </div>
                        </div>
                      </div>

                      {/* Category Restriction */}
                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 mb-1">
                          Category Restriction
                        </label>
                        <div className="relative">
                          <select
                            value={formCategoryRestriction}
                            onChange={(e) => setFormCategoryRestriction(e.target.value)}
                            className="w-full px-3 py-2 text-xs font-medium rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] bg-white text-slate-800 appearance-none pr-7 cursor-pointer"
                          >
                            <option value="All Categories">All Categories</option>
                            {categories.map((cat) => (
                              <option key={cat.id} value={cat.name}>
                                {cat.name}
                              </option>
                            ))}
                          </select>
                          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-slate-400">
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                            </svg>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Subhead B: USAGE LIMITS & VALIDITY */}
                  <div className="pt-2 border-t border-slate-200/80">
                    <div className="flex items-center gap-1.5 text-teal-800 font-extrabold text-[11px] uppercase tracking-wider mb-2.5">
                      <Sliders className="w-3.5 h-3.5 text-[#008080]" />
                      <span>USAGE LIMITS & VALIDITY</span>
                    </div>

                    {/* 3 Numbers Row: MIN PURCHASE, MAX DISCOUNT, TOTAL USAGE LIMIT (Per User Limit enforced as 1 automatically) */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 mb-1 uppercase">
                          MIN PURCHASE
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={formMinPurchase}
                          onChange={(e) => setFormMinPurchase(e.target.value)}
                          placeholder="0"
                          className="w-full px-3 py-2 text-xs font-mono font-medium rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] bg-white text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 mb-1 uppercase">
                          MAX DISCOUNT
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={formMaxDiscount}
                          onChange={(e) => setFormMaxDiscount(e.target.value)}
                          placeholder="Unlimited"
                          className="w-full px-3 py-2 text-xs font-mono font-medium rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] bg-white text-slate-900"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 mb-1 uppercase">
                          TOTAL USAGE LIMIT
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={formTotalUsageLimit}
                          onChange={(e) => setFormTotalUsageLimit(e.target.value)}
                          placeholder="100"
                          required
                          className="w-full px-3 py-2 text-xs font-mono font-medium rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] bg-white text-slate-900"
                        />
                      </div>
                    </div>

                    {/* 2 Dates Row: Hidden when First Order Only is ON */}
                    {formFirstOrderOnly ? (
                      <div className="mt-3 p-3 rounded-xl bg-teal-50/70 border border-teal-200/80 text-[11px] text-teal-900 flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-[#008080] shrink-0" />
                        <span>
                          <strong>No Calendar Expiry:</strong> Start Date and Expiry Date are hidden while <strong>First Order Only</strong> is ON. This coupon remains active until manually disabled or deleted by an Admin, and max 1 redemption per account is enforced automatically.
                        </span>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-700 mb-1">
                            Start Date
                          </label>
                          <div className="relative">
                            <input
                              type="date"
                              value={formStartDate}
                              onChange={(e) => setFormStartDate(e.target.value)}
                              required={!formFirstOrderOnly}
                              className="w-full px-3 py-2 text-xs font-mono font-medium rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] bg-white text-slate-900"
                            />
                          </div>
                        </div>

                        <div>
                          <label className="block text-[10px] font-bold text-slate-700 mb-1">
                            Expiry Date
                          </label>
                          <div className="relative">
                            <input
                              type="date"
                              value={formExpiryDate}
                              onChange={(e) => setFormExpiryDate(e.target.value)}
                              required={!formFirstOrderOnly}
                              className="w-full px-3 py-2 text-xs font-mono font-medium rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] bg-white text-slate-900"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* 4. DASHED BOX: PROMOTE VIA BANNER POPUP, IMAGE UPLOAD & OFFER VALIDITY WINDOW */}
                <div className={`rounded-2xl border-2 border-dashed p-4.5 transition-all ${
                  formPromoteBannerPopup ? 'border-[#008080] bg-teal-50/40 shadow-xs' : 'border-slate-300 bg-slate-50/50'
                }`}>
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-slate-900 flex items-center gap-2">
                        <span>Promote via Banner Popup</span>
                        {formPromoteBannerPopup && (
                          <span className="text-[10px] font-extrabold text-[#008080] bg-white px-2 py-0.5 rounded-full border border-teal-200 shadow-2xs">
                            Active
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 font-medium mt-0.5">
                        Show a promotional banner popup with live countdown timer on eligible new customers&apos; dashboards when First Order Only is enabled
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setFormPromoteBannerPopup(!formPromoteBannerPopup)}
                      className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${
                        formPromoteBannerPopup ? 'bg-[#008080]' : 'bg-slate-300'
                      }`}
                    >
                      <span
                        className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                          formPromoteBannerPopup ? 'translate-x-4' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  {/* DIRECT BANNER IMAGE UPLOAD OPTION (Visible when Toggle is ON) */}
                  {formPromoteBannerPopup && (
                    <div className="mt-3.5 pt-3 border-t border-teal-200/80 animate-fade-in space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div>
                          <label className="block text-[11px] font-black uppercase tracking-wider text-teal-900">
                            Banner Popup Image Upload
                          </label>
                          <p className="text-[10px] text-slate-500">
                            Upload a promotional image (PNG, JPG, WebP) to show directly inside the customer dashboard popup
                          </p>
                        </div>
                        {formBannerImage && (
                          <button
                            type="button"
                            onClick={() => setFormBannerImage('')}
                            className="text-[10px] font-bold text-rose-600 hover:text-rose-700 bg-rose-50 hover:bg-rose-100 px-2.5 py-1 rounded-lg border border-rose-200 transition-colors cursor-pointer"
                          >
                            Remove Image
                          </button>
                        )}
                      </div>

                      {/* File Selector & Live Preview */}
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                        <div className="sm:col-span-8">
                          <label className="flex flex-col items-center justify-center border-2 border-dashed border-teal-300 hover:border-[#008080] bg-white hover:bg-teal-50/50 rounded-xl p-3 cursor-pointer transition-all group">
                            <Upload className="w-5 h-5 text-[#008080] group-hover:scale-110 transition-transform mb-1" />
                            <span className="text-xs font-bold text-slate-700 group-hover:text-[#008080]">
                              {formBannerImage ? 'Change / Upload New Image' : 'Click to Upload Banner Image'}
                            </span>
                            <span className="text-[10px] text-slate-400 mt-0.5">
                              PNG, JPG, WebP (Max 5MB)
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                if (!isSupportedImageFile(file)) {
                                  onShowToast('Please select a valid image file (PNG, JPG, WebP, AVIF, SVG).');
                                  return;
                                }
                                try {
                                  const res = await uploadOptimizedImage(file, 'coupons');
                                  setFormBannerImage(res.url);
                                  onShowToast('🎉 Banner image selected successfully!');
                                } catch (err: any) {
                                  onShowToast(err?.message || 'Failed to upload banner image.');
                                }
                              }}
                              className="hidden"
                            />
                          </label>
                        </div>

                        {/* Preview Box */}
                        <div className="sm:col-span-4 flex justify-center">
                          {formBannerImage?.trim() ? (
                            <div className="relative group w-full h-24 rounded-xl overflow-hidden border border-teal-300 shadow-xs">
                              <img
                                src={formBannerImage.trim()}
                                alt="Banner Preview"
                                className="w-full h-full object-cover"
                              />
                              <div className="absolute inset-0 bg-slate-900/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                <span className="text-[10px] font-bold text-white bg-black/60 px-2 py-0.5 rounded">
                                  Preview Active
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div className="w-full h-24 rounded-xl border border-dashed border-slate-300 bg-white/70 flex flex-col items-center justify-center text-slate-400 text-center p-2">
                              <ImageIcon className="w-6 h-6 mb-1 text-slate-300" />
                              <span className="text-[10px]">No image selected</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Prominent Offer Validity Window (Hours) with Quick Select (24h, 48h, 72h) */}
                  <div className="mt-3.5 pt-3 border-t border-slate-200/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <label className="block text-[11px] font-black uppercase tracking-wider text-teal-900">
                        Offer Validity Window (Hours)
                      </label>
                      <p className="text-[10px] text-slate-500 mt-0.5 max-w-sm">
                        Set popup deadline (e.g. 24 Hours or 48 Hours). Once expired, the banner auto-vanishes from dashboard and the discount is void.
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex items-center gap-1">
                        {['24', '48', '72'].map((hrs) => (
                          <button
                            key={hrs}
                            type="button"
                            onClick={() => setFormPopupDeadlineHours(hrs)}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-colors cursor-pointer ${
                              formPopupDeadlineHours === hrs
                                ? 'bg-[#008080] text-white border-[#008080] shadow-xs'
                                : 'bg-white text-slate-700 border-slate-200 hover:border-teal-400'
                            }`}
                          >
                            {hrs}h
                          </button>
                        ))}
                      </div>

                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="1"
                          value={formPopupDeadlineHours}
                          onChange={(e) => setFormPopupDeadlineHours(e.target.value)}
                          placeholder="24"
                          required
                          className="w-16 px-2.5 py-1 text-xs font-mono font-bold text-center rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] bg-white text-slate-900 shadow-2xs"
                        />
                        <span className="text-[11px] font-bold text-slate-600">Hours</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Campaign Status (Active / Inactive) */}
                <div className="pt-2 border-t border-slate-200/80 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-800">
                        Campaign Status
                      </label>
                      <p className="text-[10px] text-slate-500">
                        Active coupons are live across platform. Inactive coupons are removed from customer dashboards and discounts are disabled.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={isActivateStatusLocked}
                        onClick={() => !isActivateStatusLocked && setFormStatus('active')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors flex items-center gap-1.5 ${
                          isActivateStatusLocked
                            ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-60'
                            : formStatus === 'active'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-300 shadow-2xs cursor-pointer'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50 cursor-pointer'
                        }`}
                        title={
                          isActivateStatusLocked && activeFirstOrderCoupon
                            ? `Cannot activate while "${activeFirstOrderCoupon.code}" has First Order Only active.`
                            : undefined
                        }
                      >
                        <span className={`w-2 h-2 rounded-full ${formStatus === 'active' ? 'bg-emerald-500 animate-pulse' : 'bg-slate-300'}`} />
                        Active
                      </button>
                      <button
                        type="button"
                        onClick={() => setFormStatus('inactive')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors cursor-pointer flex items-center gap-1.5 ${
                          formStatus === 'inactive'
                            ? 'bg-slate-100 text-slate-700 border-slate-300 shadow-2xs'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                        }`}
                      >
                        <span className={`w-2 h-2 rounded-full ${formStatus === 'inactive' ? 'bg-slate-500' : 'bg-slate-300'}`} />
                        Inactive
                      </button>
                    </div>
                  </div>
                  {isActivateStatusLocked && activeFirstOrderCoupon && (
                    <p className="text-[10px] text-amber-800 font-medium">
                      Cannot set this First Order Only coupon to Active while <strong>{activeFirstOrderCoupon.code}</strong> is already active. Turn off First Order Only above or deactivate <strong>{activeFirstOrderCoupon.code}</strong> first.
                    </p>
                  )}
                </div>

                {/* 5. FOOTER BUTTONS: CANCEL & LAUNCH ECOSYSTEM (Matching Screenshot) */}
                <div className="pt-2 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    disabled={submitting}
                    className="px-6 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={submitting}
                    className="px-7 py-2.5 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold shadow-md shadow-teal-700/20 hover:shadow-lg transition-all flex items-center gap-2 cursor-pointer disabled:opacity-50 active:scale-98"
                  >
                    {submitting ? (
                      <RotateCcw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Zap className="w-3.5 h-3.5 fill-white" />
                    )}
                    <span>{editingCoupon ? 'Update Ecosystem' : 'Launch Ecosystem'}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* 6. PERMANENT DELETE CONFIRMATION MODAL (Req 2) */}
      {deletingCoupon && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full overflow-hidden animate-scale-in">
            <div className="h-1.5 bg-rose-600 w-full" />
            <div className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-full bg-rose-100 flex items-center justify-center text-rose-600 shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Permanently Delete Coupon?
                  </h3>
                  <p className="text-xs text-slate-500">
                    This action is permanent and completely irreversible.
                  </p>
                </div>
              </div>

              <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200/80 mb-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500 font-medium">Coupon Code:</span>
                  <span className="font-mono font-bold text-sm text-slate-900 bg-white px-2 py-0.5 rounded border border-slate-200">
                    {deletingCoupon.code}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500 font-medium">Value / Benefit:</span>
                  <span className="font-bold text-xs text-[#008080]">
                    {deletingCoupon.discountType === 'percentage'
                      ? `${deletingCoupon.value}% OFF`
                      : deletingCoupon.discountType === 'fixed'
                      ? `৳${deletingCoupon.value} FLAT`
                      : 'FREE SHIPPING'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-500 font-medium">Ecosystem Usage:</span>
                  <span className="text-xs text-slate-700 font-mono font-semibold">
                    {deletingCoupon.timesUsed || 0} / {deletingCoupon.totalUsageLimit || 100} used
                  </span>
                </div>
              </div>

              <p className="text-xs text-slate-600 mb-6 leading-relaxed">
                Deleting this coupon will permanently remove it from the system. It will immediately vanish from the admin dashboard and customer rewards portals, and no customer will be able to apply this coupon or receive discounts at checkout.
              </p>

              <div className="flex items-center justify-end gap-3">
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setDeletingCoupon(null)}
                  className="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 text-xs font-bold hover:bg-slate-100 transition-colors cursor-pointer disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleConfirmDelete}
                  className="px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-md shadow-rose-600/20 transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50 active:scale-98"
                >
                  {isDeleting ? (
                    <RotateCcw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5" />
                  )}
                  <span>{isDeleting ? 'Deleting...' : 'Delete Coupon'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
