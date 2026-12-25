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
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { NativeSelect, NativeSelectOption } from '../../ui/native-select';
import { Dialog, DialogContent, DialogTitle } from '../../ui/dialog';
import { Switch } from '../../ui/switch';
import { Card } from '../../ui/card';
import { Badge } from '../../ui/badge';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription, EmptyContent } from '../../ui/empty';
import { Label } from '../../ui/label';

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
      <Card className="p-6 flex flex-col md:flex-row md:items-center justify-between gap-4 overflow-visible">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Badge variant="soft" >
              Marketplace & E-commerce
            </Badge>
            <Badge variant="soft" >
              <Sparkles className="w-3 h-3 text-primary" />
              Smart Retention Ecosystem
            </Badge>
          </div>
          <h2 className="text-xl font-bold text-foreground tracking-tight flex items-center gap-2">
            <TicketPercent className="w-5 h-5 text-primary" />
            Coupon & Promotional Voucher Management
          </h2>
          <p className="text-xs text-muted-foreground mt-1 max-w-2xl">
            Design high-converting retention vouchers, manage multi-party merchant funding, configure intention triggers, and launch sitewide promotional banner modals.
          </p>
        </div>

        {/* REQUIRED ATTRACTIVE "Add New Coupon" BUTTON */}
        {canCreate && (
          <div className="flex items-center gap-3">
            <Button
              type="button"
              onClick={handleOpenCreateModal}
              size="lg"
            >
              <Plus data-icon="inline-start" />
              <span>Add New Coupon</span>
            </Button>
          </div>
        )}
      </Card>

      {/* 2. Key Metrics Overview (4 Metric Cards) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="block p-4 gap-0 overflow-visible">
          <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
            <span>Total Coupons</span>
            <Tag className="w-4 h-4 text-primary" />
          </div>
          <div className="text-2xl font-bold text-foreground mt-2 font-mono">
            {coupons.length}
          </div>
          <p className="text-2xs text-muted-foreground mt-1">Configured in ecosystem</p>
        </Card>

        <div className="bg-card rounded-2xl p-4 border border-primary/30 shadow-xs bg-gradient-to-br from-card to-primary/5">
          <div className="flex items-center justify-between text-xs font-semibold text-primary">
            <span>Active Campaigns</span>
            <CheckCircle2 className="w-4 h-4 text-primary" />
          </div>
          <div className="text-2xl font-bold text-foreground mt-2 font-mono">
            {activeCount}
          </div>
          <p className="text-2xs text-primary mt-1">Live & claimable by buyers</p>
        </div>

        <Card className="block p-4 gap-0 overflow-visible">
          <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
            <span>Redemption Volume</span>
            <Users className="w-4 h-4 text-success" />
          </div>
          <div className="text-2xl font-bold text-foreground mt-2 font-mono">
            {totalUses}
          </div>
          <p className="text-2xs text-muted-foreground mt-1">Successful checkout uses</p>
        </Card>

        <Card className="block p-4 gap-0 overflow-visible">
          <div className="flex items-center justify-between text-xs font-semibold text-muted-foreground">
            <span>Banner Popups</span>
            <Radio className="w-4 h-4 text-info animate-pulse" />
          </div>
          <div className="text-2xl font-bold text-foreground mt-2 font-mono">
            {bannerPopupCount}
          </div>
          <p className="text-2xs text-muted-foreground mt-1">Live customer modals active</p>
        </Card>
      </div>

      {/* 3. Search & Filter Bar */}
      <Card className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 overflow-visible">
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
              <Button
                key={tab.key}
                type="button"
                onClick={() => setFilterTab(tab.key as any)}
                variant={isActive ? 'default' : 'ghost'}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-2xs font-bold px-1.5 py-0.2 rounded-full ${
                    isActive ? 'bg-primary-foreground/20 text-primary-foreground' : 'bg-accent text-muted-foreground'
                  }`}
                >
                  {tab.count}
                </span>
              </Button>
            );
          })}
        </div>

        {/* Search Input */}
        <div className="relative w-full md:w-72">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-2.5" />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search code, category, funding..."
            className="pl-9"
          />
          {searchQuery && (
            <Button
              type="button"
              onClick={() => setSearchQuery('')}
              variant="ghost" size="sm" className="absolute right-2.5 top-2"
            >
              ✕
            </Button>
          )}
        </div>
      </Card>

      {/* 4. Coupons Ecosystem Table */}
      <Card className="block overflow-hidden gap-0 py-0">
        <div className="p-4 bg-muted border-b border-border flex items-center justify-between">
          <div className="flex items-center gap-2">
            <TicketPercent className="w-4 h-4 text-primary" />
            <h3 className="text-sm font-bold text-foreground uppercase tracking-wider">
              Configured Promotional Vouchers ({filteredCoupons.length})
            </h3>
          </div>
          <span className="text-2xs font-bold text-muted-foreground">
            Real-time validation engine
          </span>
        </div>

        {loading ? (
          <div className="py-16 text-center text-muted-foreground">
            <RotateCcw className="w-8 h-8 mx-auto mb-2 animate-spin text-primary" />
            <p className="text-xs font-semibold">Loading promotional vouchers...</p>
          </div>
        ) : filteredCoupons.length === 0 ? (
          <Empty className="">
<EmptyHeader>
<EmptyMedia variant="icon">
<TicketPercent />
</EmptyMedia>
<EmptyTitle>No matching coupons found</EmptyTitle>
<EmptyDescription>
              Click &quot;Add New Coupon&quot; to configure your first retention voucher and trigger promotional popups.
            </EmptyDescription>
</EmptyHeader>
<EmptyContent>
{canCreate && (
              <Button
                type="button"
                onClick={handleOpenCreateModal}
                className="mt-4"
              >
                <Plus data-icon="inline-start" />
                <span>Create Coupon</span>
              </Button>
            )}
</EmptyContent>
</Empty>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Coupon Code & Value</TableHead>
                  <TableHead>Retention Triggers</TableHead>
                  <TableHead>Funding & Scope</TableHead>
                  <TableHead>Usage Limits</TableHead>
                  <TableHead>Validity</TableHead>
                  <TableHead className="text-center">Banner Popup</TableHead>
                  <TableHead className="text-center">Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedCoupons.map((coupon) => (
                  <TableRow key={coupon.id}>
                    {/* Code & Value */}
                    <TableCell className="whitespace-normal">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-sm text-foreground bg-muted px-2 py-0.5 rounded border border-border flex items-center gap-1.5">
                          {coupon.code}
                          <Button
                            type="button"
                            onClick={() => handleCopyCode(coupon.code)}
                            variant="ghost" size="icon" aria-label="Copy code"
                            title="Copy code"
                          >
                            {copiedCode === coupon.code ? (
                              <Check />
                            ) : (
                              <Copy />
                            )}
                          </Button>
                        </span>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5">
                        <span className="text-primary font-bold text-xs">
                          {coupon.discountType === 'percentage'
                            ? `${coupon.value}% OFF`
                            : coupon.discountType === 'fixed'
                            ? `৳${coupon.value.toLocaleString()} FLAT`
                            : 'FREE SHIPPING'}
                        </span>
                        {coupon.minPurchase > 0 && (
                          <span className="text-2xs text-muted-foreground">
                            (Min ৳{coupon.minPurchase})
                          </span>
                        )}
                      </div>
                    </TableCell>

                    {/* Retention Triggers */}
                    <TableCell className="whitespace-normal">
                      <div className="flex flex-wrap gap-1 max-w-xs">
                        {coupon.firstOrderOnly ? (
                          <Badge variant="success" >
                            <Trophy className="w-2.5 h-2.5" />
                            First Order Only
                          </Badge>
                        ) : (
                          <Badge variant="secondary" >
                            All Eligible Accounts
                          </Badge>
                        )}
                      </div>
                    </TableCell>

                    {/* Funding & Scope */}
                    <TableCell className="whitespace-normal">
                      <div className="font-semibold text-foreground">
                        {coupon.fundedBy}
                      </div>
                      <div className="text-2xs text-muted-foreground">
                        {coupon.categoryRestriction}
                      </div>
                      <div className="text-2xs text-muted-foreground">
                        {coupon.sellerType}
                      </div>
                    </TableCell>

                    {/* Usage Limits */}
                    <TableCell className="whitespace-normal">
                      <div className="flex items-center gap-1.5 font-mono font-bold text-foreground">
                        <span>{coupon.timesUsed || 0}</span>
                        <span className="text-muted-foreground font-normal">/</span>
                        <span>{coupon.totalUsageLimit} uses</span>
                      </div>
                      <div className="w-24 bg-muted rounded-full h-1.5 mt-1 overflow-hidden border border-border">
                        <div
                          className="bg-primary h-full rounded-full transition-all"
                          style={{
                            width: `${Math.min(100, ((coupon.timesUsed || 0) / (coupon.totalUsageLimit || 1)) * 100)}%`,
                          }}
                        />
                      </div>
                      <div className="text-2xs text-muted-foreground mt-0.5">
                        Max 1 per account
                      </div>
                    </TableCell>

                    {/* Validity */}
                    <TableCell className="font-mono text-muted-foreground whitespace-normal">
                      {coupon.firstOrderOnly ? (
                        <div>
                          <div className="text-success font-sans font-bold">Active until disabled</div>
                          <div className="text-2xs text-muted-foreground font-sans">No calendar expiry</div>
                          <div className="text-2xs text-primary font-sans font-semibold mt-0.5">
                            Window: {coupon.popupDeadlineHours || 24}h
                          </div>
                        </div>
                      ) : (
                        <div>
                          <div>Start: {coupon.startDate || 'Immediate'}</div>
                          <div className="text-foreground font-bold">Exp: {coupon.expiryDate}</div>
                        </div>
                      )}
                    </TableCell>

                    {/* Banner Popup */}
                    <TableCell className="text-center whitespace-normal">
                      {coupon.status !== 'active' ? (
                        <Badge variant="secondary" >
                          Inactive
                        </Badge>
                      ) : coupon.firstOrderOnly && coupon.promoteBannerPopup ? (
                        <div>
                          <Badge variant="soft" >
                            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-ping" />
                            Popup Live
                          </Badge>
                          <div className="text-2xs font-mono text-primary font-bold mt-0.5">
                            {coupon.popupDeadlineHours || 24}h Window
                          </div>
                        </div>
                      ) : (
                        <span className="text-2xs text-muted-foreground">Disabled</span>
                      )}
                    </TableCell>

                    {/* Status Toggle */}
                    <TableCell className="text-center whitespace-normal">
                      {coupon.status === 'expired' ? (
                        <Badge variant="warning"
                          
                          title="Status: Expired (Offer deadline passed, blocked at checkout)"
                        >
                          <span className="w-1.5 h-1.5 rounded-full bg-warning" />
                          Expired
                        </Badge>
                      ) : (
                        <Button variant="plain" size="plain"
                          type="button"
                          disabled={!canEdit}
                          onClick={() => canEdit && handleToggleStatus(coupon)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-2xs font-bold transition-all shadow-2xs ${
                            canEdit ? 'cursor-pointer' : 'cursor-default opacity-80'
                          } ${
                            coupon.status === 'active'
                              ? 'bg-success/8 text-success border border-success/30 hover:bg-success/14 hover:border-success/30'
                              : 'bg-muted text-muted-foreground border border-border hover:bg-accent'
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
                              coupon.status === 'active' ? 'bg-success animate-pulse' : 'bg-muted-foreground/60'
                            }`}
                          />
                          {coupon.status === 'active' ? 'Active' : 'Inactive'}
                        </Button>
                      )}
                    </TableCell>

                    {/* Actions */}
                    <TableCell className="text-right whitespace-normal">
                      <div className="flex items-center justify-end gap-1.5">
                        {canEdit && (
                          <Button
                            type="button"
                            onClick={() => handleOpenEditModal(coupon)}
                            variant="ghost" size="icon-sm" aria-label="Edit coupon"
                            title="Edit coupon"
                          >
                            <Edit2 />
                          </Button>
                        )}
                        {canDelete && (
                          <Button
                            type="button"
                            onClick={() => handleDeleteCoupon(coupon)}
                            variant="ghost" size="icon-sm" aria-label="Permanently delete coupon"
                            title="Permanently delete coupon"
                          >
                            <Trash2 />
                          </Button>
                        )}
                        {!canEdit && !canDelete && (
                          <span className="text-2xs text-muted-foreground font-medium">View Only</span>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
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
      </Card>

      {/* =========================================================================
          5. DEDICATED FORM MODAL (EXACTLY MATCHING THE USER SCREENSHOT - Req 2)
          ========================================================================= */}
      {isModalOpen && (
        <Dialog open onOpenChange={(open) => !open && setIsModalOpen(false)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block p-0 sm:max-w-2xl max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            {/* Modal Top Header Bar with Teal Accent line */}
            <div className="h-1.5 bg-primary w-full" />
            <div className="p-5 sm:p-7 space-y-6">
              {/* Optional Top Close Button */}
              <div className="flex items-center justify-between pb-1 border-b border-border">
                <div className="flex items-center gap-2">
                  <TicketPercent className="w-5 h-5 text-primary" />
                  <DialogTitle className="text-base font-bold text-foreground">
                    {editingCoupon ? 'Configure Coupon Campaign' : 'Create Ecosystem Coupon'}
                  </DialogTitle>
                </div>
                <Button aria-label="Close"
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  variant="ghost" size="icon" className="rounded-full"
                >
                  <X />
                </Button>
              </div>

              <form onSubmit={handleSubmitForm} className="space-y-5">
                {/* 1. TOP ROW: COUPON CODE, DISCOUNT TYPE, VALUE */}
                <div className={`grid grid-cols-1 ${formDiscountType === 'free_shipping' ? 'sm:grid-cols-2' : 'sm:grid-cols-3'} gap-3.5`}>
                  {/* COUPON CODE */}
                  <div>
                    <Label htmlFor="coupon-management-coupon-code" className="block text-2xs font-bold uppercase tracking-wider text-primary mb-1.5">
                      COUPON CODE
                    </Label>
                    <Input id="coupon-management-coupon-code"
                      type="text"
                      value={formCode}
                      onChange={(e) => setFormCode(e.target.value.toUpperCase())}
                      placeholder="E.G.  SAVE20"
                      required
                      className="font-mono uppercase"
                    />
                  </div>

                  {/* DISCOUNT TYPE */}
                  <div>
                    <Label htmlFor="coupon-management-discount-type" className="block text-2xs font-bold uppercase tracking-wider text-primary mb-1.5">
                      DISCOUNT TYPE
                    </Label>
                    <div className="relative">
                      <NativeSelect id="coupon-management-discount-type"
                        value={formDiscountType}
                        onChange={(e) => {
                          const val = e.target.value as any;
                          setFormDiscountType(val);
                          if (val === 'free_shipping') {
                            setFormValue('0.00');
                          }
                        }}
                        className="w-full"
                      >
                        <NativeSelectOption value="percentage">Percentage (%)</NativeSelectOption>
                        <NativeSelectOption value="fixed">Fixed Amount (৳)</NativeSelectOption>
                        <NativeSelectOption value="free_shipping">Free Shipping</NativeSelectOption>
                      </NativeSelect>
                      <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-3 text-muted-foreground">
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                        </svg>
                      </div>
                    </div>
                  </div>

                  {/* VALUE (Automatically hidden when Free Shipping is selected) */}
                  {formDiscountType !== 'free_shipping' && (
                    <div className="animate-fade-in">
                      <Label htmlFor="coupon-management-value" className="block text-2xs font-bold uppercase tracking-wider text-primary mb-1.5">
                        VALUE
                      </Label>
                      <Input id="coupon-management-value"
                        type="number"
                        step="0.01"
                        min="0"
                        value={formValue}
                        onChange={(e) => setFormValue(e.target.value)}
                        placeholder="0.00"
                        required
                        className="font-mono"
                      />
                    </div>
                  )}
                </div>

                {/* Free Shipping Notice Banner */}
                {formDiscountType === 'free_shipping' && (
                  <div className="p-3 bg-primary/6 border border-primary/30 rounded-xl text-xs text-primary flex items-center gap-2 animate-fade-in">
                    <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                    <span>
                      <strong>Free Shipping Mode:</strong> VALUE input field is automatically hidden. Applying this coupon makes the customer&apos;s shipping charge completely <strong>Free (0 ৳)</strong>.
                    </span>
                  </div>
                )}

                {/* 2. CARD: RETENTION TRIGGERS */}
                <div className="rounded-2xl border border-success/30 bg-success/4 p-4 space-y-3">
                  <div className="flex items-center gap-1.5 text-success font-bold text-2xs uppercase tracking-wider">
                    <Trophy className="w-3.5 h-3.5 text-success" />
                    <span>RETENTION TRIGGERS</span>
                  </div>

                  {/* First Order Only Switch */}
                  <div className={`p-3.5 rounded-xl border flex items-center justify-between gap-4 shadow-2xs ${
                    isFirstOrderToggleLocked
                      ? 'bg-muted border-border'
                      : 'bg-card/90 border-success/30'
                  }`}>
                    <div>
                      <div className="text-xs font-bold text-foreground flex items-center gap-1.5 flex-wrap">
                        <span>First Order Only</span>
                        {formFirstOrderOnly && (
                          <Badge variant="soft" >
                            New Account Offer
                          </Badge>
                        )}
                        {isFirstOrderToggleLocked && activeFirstOrderCoupon && (
                          <Badge variant="warning" >
                            <Lock className="w-2.5 h-2.5" />
                            Locked ({activeFirstOrderCoupon.code} Active)
                          </Badge>
                        )}
                      </div>
                      <div className="text-2xs text-muted-foreground font-medium mt-0.5">
                        Valid once for newly registered customer accounts created after this coupon launches. Calendar dates are hidden and the coupon stays active until manually disabled.
                      </div>
                    </div>
                    <Switch checked={formFirstOrderOnly} onCheckedChange={() => {
                        if (isFirstOrderToggleLocked) return;
                        const nextVal = !formFirstOrderOnly;
                        setFormFirstOrderOnly(nextVal);
                        if (nextVal && (!formPopupDeadlineHours || formPopupDeadlineHours === '0')) {
                          setFormPopupDeadlineHours('24');
                        }
                      }} aria-label="First order only" disabled={isFirstOrderToggleLocked} title={
                        isFirstOrderToggleLocked && activeFirstOrderCoupon
                          ? `Locked: Active coupon "${activeFirstOrderCoupon.code}" already has First Order Only enabled.`
                          : 'Restrict coupon to first orders of new customer accounts created after launch'
                      } />
                  </div>

                  {activeFirstOrderCoupon && (
                    <div className="p-2.5 rounded-xl bg-warning/7 border border-warning/30 text-2xs text-warning flex items-start gap-2">
                      <Lock className="w-3.5 h-3.5 text-warning shrink-0 mt-0.5" />
                      <span>
                        <strong>First Order Only Locked:</strong> Another active coupon (<strong>{activeFirstOrderCoupon.code}</strong>) already has First Order Only enabled. Turn off First Order Only on <strong>{activeFirstOrderCoupon.code}</strong> or set it to Inactive to unlock this option.
                      </span>
                    </div>
                  )}
                </div>

                {/* 3. CARD: FUNDING & MARKETPLACE LOGIC + USAGE LIMITS & VALIDITY */}
                <div className="rounded-2xl border border-border bg-muted/50 p-4 space-y-4">
                  {/* Subhead A: FUNDING & MARKETPLACE LOGIC */}
                  <div>
                    <div className="flex items-center gap-1.5 text-primary font-bold text-2xs uppercase tracking-wider mb-2.5">
                      <DollarSign className="w-3.5 h-3.5 text-primary" />
                      <span>FUNDING & MARKETPLACE LOGIC</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {/* Coupon Funded By */}
                      <div>
                        <Label htmlFor="coupon-management-coupon-funded-by" className="block text-2xs font-bold text-foreground mb-1">
                          Coupon Funded By
                        </Label>
                        <div className="relative">
                          <NativeSelect id="coupon-management-coupon-funded-by"
                            value={formFundedBy}
                            onChange={(e) => setFormFundedBy(e.target.value)}
                            className="w-full"
                          >
                            <NativeSelectOption value="Admin (Platform)">Admin (Platform)</NativeSelectOption>
                            <NativeSelectOption value="Seller / Merchant">Seller / Merchant</NativeSelectOption>
                            <NativeSelectOption value="Shared 50/50">Shared 50/50</NativeSelectOption>
                          </NativeSelect>
                          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-muted-foreground">
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                            </svg>
                          </div>
                        </div>
                      </div>

                      {/* Apply For Seller Type */}
                      <div>
                        <Label htmlFor="coupon-management-apply-for-seller-type" className="block text-2xs font-bold text-foreground mb-1">
                          Apply For Seller Type
                        </Label>
                        <div className="relative">
                          <NativeSelect id="coupon-management-apply-for-seller-type"
                            value={formSellerType}
                            onChange={(e) => setFormSellerType(e.target.value)}
                            className="w-full"
                          >
                            <NativeSelectOption value="All Merchants">All Merchants</NativeSelectOption>
                            <NativeSelectOption value="Verified Retailers">Verified Retailers</NativeSelectOption>
                            <NativeSelectOption value="Wholesalers Only">Wholesalers Only</NativeSelectOption>
                            <NativeSelectOption value="Exclusive Partners">Exclusive Partners</NativeSelectOption>
                          </NativeSelect>
                          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-muted-foreground">
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                            </svg>
                          </div>
                        </div>
                      </div>

                      {/* Category Restriction */}
                      <div>
                        <Label htmlFor="coupon-management-category-restriction" className="block text-2xs font-bold text-foreground mb-1">
                          Category Restriction
                        </Label>
                        <div className="relative">
                          <NativeSelect id="coupon-management-category-restriction"
                            value={formCategoryRestriction}
                            onChange={(e) => setFormCategoryRestriction(e.target.value)}
                            className="w-full"
                          >
                            <NativeSelectOption value="All Categories">All Categories</NativeSelectOption>
                            {categories.map((cat) => (
                              <NativeSelectOption key={cat.id} value={cat.name}>
                                {cat.name}
                              </NativeSelectOption>
                            ))}
                          </NativeSelect>
                          <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-2.5 text-muted-foreground">
                            <svg className="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
                            </svg>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Subhead B: USAGE LIMITS & VALIDITY */}
                  <div className="pt-2 border-t border-border">
                    <div className="flex items-center gap-1.5 text-primary font-bold text-2xs uppercase tracking-wider mb-2.5">
                      <Sliders className="w-3.5 h-3.5 text-primary" />
                      <span>USAGE LIMITS & VALIDITY</span>
                    </div>

                    {/* 3 Numbers Row: MIN PURCHASE, MAX DISCOUNT, TOTAL USAGE LIMIT (Per User Limit enforced as 1 automatically) */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <div>
                        <Label htmlFor="coupon-management-min-purchase" className="block text-2xs font-bold text-foreground mb-1 uppercase">
                          MIN PURCHASE
                        </Label>
                        <Input id="coupon-management-min-purchase"
                          type="number"
                          min="0"
                          value={formMinPurchase}
                          onChange={(e) => setFormMinPurchase(e.target.value)}
                          placeholder="0"
                          className="font-mono"
                        />
                      </div>

                      <div>
                        <Label htmlFor="coupon-management-max-discount" className="block text-2xs font-bold text-foreground mb-1 uppercase">
                          MAX DISCOUNT
                        </Label>
                        <Input id="coupon-management-max-discount"
                          type="number"
                          min="0"
                          value={formMaxDiscount}
                          onChange={(e) => setFormMaxDiscount(e.target.value)}
                          placeholder="Unlimited"
                          className="font-mono"
                        />
                      </div>

                      <div>
                        <Label htmlFor="coupon-management-total-usage-limit" className="block text-2xs font-bold text-foreground mb-1 uppercase">
                          TOTAL USAGE LIMIT
                        </Label>
                        <Input id="coupon-management-total-usage-limit"
                          type="number"
                          min="1"
                          value={formTotalUsageLimit}
                          onChange={(e) => setFormTotalUsageLimit(e.target.value)}
                          placeholder="100"
                          required
                          className="font-mono"
                        />
                      </div>
                    </div>

                    {/* 2 Dates Row: Hidden when First Order Only is ON */}
                    {formFirstOrderOnly ? (
                      <div className="mt-3 p-3 rounded-xl bg-primary/6 border border-primary/30 text-2xs text-primary flex items-center gap-2">
                        <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                        <span>
                          <strong>No Calendar Expiry:</strong> Start Date and Expiry Date are hidden while <strong>First Order Only</strong> is ON. This coupon remains active until manually disabled or deleted by an Admin, and max 1 redemption per account is enforced automatically.
                        </span>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
                        <div>
                          <Label htmlFor="coupon-management-start-date" className="block text-2xs font-bold text-foreground mb-1">
                            Start Date
                          </Label>
                          <div className="relative">
                            <Input id="coupon-management-start-date"
                              type="date"
                              value={formStartDate}
                              onChange={(e) => setFormStartDate(e.target.value)}
                              required={!formFirstOrderOnly}
                              className="font-mono"
                            />
                          </div>
                        </div>

                        <div>
                          <Label htmlFor="coupon-management-expiry-date" className="block text-2xs font-bold text-foreground mb-1">
                            Expiry Date
                          </Label>
                          <div className="relative">
                            <Input id="coupon-management-expiry-date"
                              type="date"
                              value={formExpiryDate}
                              onChange={(e) => setFormExpiryDate(e.target.value)}
                              required={!formFirstOrderOnly}
                              className="font-mono"
                            />
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* 4. DASHED BOX: PROMOTE VIA BANNER POPUP, IMAGE UPLOAD & OFFER VALIDITY WINDOW */}
                <div className={`rounded-2xl border-2 border-dashed p-4.5 transition-all ${
                  formPromoteBannerPopup ? 'border-primary bg-primary/4 shadow-xs' : 'border-border bg-muted/50'
                }`}>
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-foreground flex items-center gap-2">
                        <span>Promote via Banner Popup</span>
                        {formPromoteBannerPopup && (
                          <Badge variant="outline" >
                            Active
                          </Badge>
                        )}
                      </div>
                      <div className="text-2xs text-muted-foreground font-medium mt-0.5">
                        Show a promotional banner popup with live countdown timer on eligible new customers&apos; dashboards when First Order Only is enabled
                      </div>
                    </div>

                    <Switch checked={formPromoteBannerPopup} onCheckedChange={() => setFormPromoteBannerPopup(!formPromoteBannerPopup)} aria-label="Promote with a banner popup" />
                  </div>

                  {/* DIRECT BANNER IMAGE UPLOAD OPTION (Visible when Toggle is ON) */}
                  {formPromoteBannerPopup && (
                    <div className="mt-3.5 pt-3 border-t border-primary/30 animate-fade-in space-y-2.5">
                      <div className="flex items-center justify-between">
                        <div>
                          <label className="block text-2xs font-bold uppercase tracking-wider text-primary">
                            Banner Popup Image Upload
                          </label>
                          <p className="text-2xs text-muted-foreground">
                            Upload a promotional image (PNG, JPG, WebP) to show directly inside the customer dashboard popup
                          </p>
                        </div>
                        {formBannerImage && (
                          <Button
                            type="button"
                            onClick={() => setFormBannerImage('')}
                            variant="destructive" size="xs"
                          >
                            Remove Image
                          </Button>
                        )}
                      </div>

                      {/* File Selector & Live Preview */}
                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                        <div className="sm:col-span-8">
                          <label className="flex flex-col items-center justify-center border-2 border-dashed border-primary/30 hover:border-primary bg-card hover:bg-primary/4 rounded-xl p-3 cursor-pointer transition-all group">
                            <Upload className="w-5 h-5 text-primary group-hover:scale-110 transition-transform mb-1" />
                            <span className="text-xs font-bold text-foreground group-hover:text-primary">
                              {formBannerImage ? 'Change / Upload New Image' : 'Click to Upload Banner Image'}
                            </span>
                            <span className="text-2xs text-muted-foreground mt-0.5">
                              PNG, JPG, WebP (Max 5MB)
                            </span>
                            <Input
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
                            <div className="relative group w-full h-24 rounded-xl overflow-hidden border border-primary/30 shadow-xs">
                              <img
                                src={formBannerImage.trim()}
                                alt="Banner Preview"
                                className="w-full h-full object-cover"
                              />
                              <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                <span className="text-2xs font-bold text-white bg-black/60 px-2 py-0.5 rounded">
                                  Preview Active
                                </span>
                              </div>
                            </div>
                          ) : (
                            <div className="w-full h-24 rounded-xl border border-dashed border-border bg-card/70 flex flex-col items-center justify-center text-muted-foreground text-center p-2">
                              <ImageIcon className="w-6 h-6 mb-1 text-muted-foreground" />
                              <span className="text-2xs">No image selected</span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Prominent Offer Validity Window (Hours) with Quick Select (24h, 48h, 72h) */}
                  <div className="mt-3.5 pt-3 border-t border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <Label htmlFor="coupon-management-offer-validity-window-hours" className="block text-2xs font-bold uppercase tracking-wider text-primary">
                        Offer Validity Window (Hours)
                      </Label>
                      <p className="text-2xs text-muted-foreground mt-0.5 max-w-sm">
                        Set popup deadline (e.g. 24 Hours or 48 Hours). Once expired, the banner auto-vanishes from dashboard and the discount is void.
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex items-center gap-1">
                        {['24', '48', '72'].map((hrs) => (
                          <Button
                            key={hrs}
                            type="button"
                            onClick={() => setFormPopupDeadlineHours(hrs)}
                            variant={formPopupDeadlineHours === hrs ? 'default' : 'outline'} size="xs"
                          >
                            {hrs}h
                          </Button>
                        ))}
                      </div>

                      <div className="flex items-center gap-1">
                        <Input id="coupon-management-offer-validity-window-hours"
                          type="number"
                          min="1"
                          value={formPopupDeadlineHours}
                          onChange={(e) => setFormPopupDeadlineHours(e.target.value)}
                          placeholder="24"
                          required
                          className="w-16 font-mono text-center"
                        />
                        <span className="text-2xs font-bold text-muted-foreground">Hours</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Campaign Status (Active / Inactive) */}
                <div className="pt-2 border-t border-border space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <label className="block text-2xs font-bold text-foreground">
                        Campaign Status
                      </label>
                      <p className="text-2xs text-muted-foreground">
                        Active coupons are live across platform. Inactive coupons are removed from customer dashboards and discounts are disabled.
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <Button variant="plain" size="plain"
                        type="button"
                        disabled={isActivateStatusLocked}
                        onClick={() => !isActivateStatusLocked && setFormStatus('active')}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors flex items-center gap-1.5 ${
                          isActivateStatusLocked
                            ? 'bg-muted text-muted-foreground border-border cursor-not-allowed opacity-60'
                            : formStatus === 'active'
                            ? 'bg-success/8 text-success border-success/30 shadow-2xs cursor-pointer'
                            : 'bg-card text-muted-foreground border-border hover:bg-muted cursor-pointer'
                        }`}
                        title={
                          isActivateStatusLocked && activeFirstOrderCoupon
                            ? `Cannot activate while "${activeFirstOrderCoupon.code}" has First Order Only active.`
                            : undefined
                        }
                      >
                        <span className={`w-2 h-2 rounded-full ${formStatus === 'active' ? 'bg-success animate-pulse' : 'bg-muted-foreground/30'}`} />
                        Active
                      </Button>
                      <Button
                        type="button"
                        onClick={() => setFormStatus('inactive')}
                        variant="outline" size="sm"
                      >
                        <span className={`w-2 h-2 rounded-full ${formStatus === 'inactive' ? 'bg-muted-foreground/60' : 'bg-muted-foreground/30'}`} />
                        Inactive
                      </Button>
                    </div>
                  </div>
                  {isActivateStatusLocked && activeFirstOrderCoupon && (
                    <p className="text-2xs text-warning font-medium">
                      Cannot set this First Order Only coupon to Active while <strong>{activeFirstOrderCoupon.code}</strong> is already active. Turn off First Order Only above or deactivate <strong>{activeFirstOrderCoupon.code}</strong> first.
                    </p>
                  )}
                </div>

                {/* 5. FOOTER BUTTONS: CANCEL & LAUNCH ECOSYSTEM (Matching Screenshot) */}
                <div className="pt-2 flex items-center justify-end gap-3">
                  <Button
                    type="button"
                    onClick={() => setIsModalOpen(false)}
                    disabled={submitting}
                    variant="outline" size="lg"
                  >
                    Cancel
                  </Button>

                  <Button
                    type="submit"
                    disabled={submitting}
                    size="lg"
                  >
                    {submitting ? (
                      <RotateCcw data-icon="inline-start" className="animate-spin" />
                    ) : (
                      <Zap data-icon="inline-start" className="fill-primary-foreground" />
                    )}
                    <span>{editingCoupon ? 'Update Ecosystem' : 'Launch Ecosystem'}</span>
                  </Button>
                </div>
              </form>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* 6. PERMANENT DELETE CONFIRMATION MODAL (Req 2) */}
      {deletingCoupon && (
        <Dialog open onOpenChange={(open) => !open && setDeletingCoupon(null)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block p-0 sm:max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <div className="h-1.5 bg-destructive w-full" />
            <div className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="w-10 h-10 rounded-full bg-destructive/14 flex items-center justify-center text-destructive shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <DialogTitle className="text-base font-bold text-foreground">
                    Permanently Delete Coupon?
                  </DialogTitle>
                  <p className="text-xs text-muted-foreground">
                    This action is permanent and completely irreversible.
                  </p>
                </div>
              </div>

              <div className="bg-muted rounded-xl p-3.5 border border-border mb-4 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground font-medium">Coupon Code:</span>
                  <span className="font-mono font-bold text-sm text-foreground bg-card px-2 py-0.5 rounded border border-border">
                    {deletingCoupon.code}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground font-medium">Value / Benefit:</span>
                  <span className="font-bold text-xs text-primary">
                    {deletingCoupon.discountType === 'percentage'
                      ? `${deletingCoupon.value}% OFF`
                      : deletingCoupon.discountType === 'fixed'
                      ? `৳${deletingCoupon.value} FLAT`
                      : 'FREE SHIPPING'}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-xs text-muted-foreground font-medium">Ecosystem Usage:</span>
                  <span className="text-xs text-foreground font-mono font-semibold">
                    {deletingCoupon.timesUsed || 0} / {deletingCoupon.totalUsageLimit || 100} used
                  </span>
                </div>
              </div>

              <p className="text-xs text-muted-foreground mb-6 leading-relaxed">
                Deleting this coupon will permanently remove it from the system. It will immediately vanish from the admin dashboard and customer rewards portals, and no customer will be able to apply this coupon or receive discounts at checkout.
              </p>

              <div className="flex items-center justify-end gap-3">
                <Button
                  type="button"
                  disabled={isDeleting}
                  onClick={() => setDeletingCoupon(null)}
                  variant="outline"
                >
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={isDeleting}
                  onClick={handleConfirmDelete}
                  variant="destructive"
                >
                  {isDeleting ? (
                    <RotateCcw data-icon="inline-start" className="animate-spin" />
                  ) : (
                    <Trash2 data-icon="inline-start" />
                  )}
                  <span>{isDeleting ? 'Deleting...' : 'Delete Coupon'}</span>
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};
