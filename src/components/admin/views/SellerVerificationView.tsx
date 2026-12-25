import React, { useState, useEffect } from 'react';
import {
  BadgeCheck,
  CheckCircle,
  XCircle,
  AlertCircle,
  Clock,
  RefreshCw,
  Search,
  Filter,
  ShieldCheck,
  Store,
  Mail,
  Phone,
  Calendar,
  Building2,
  Package,
  Globe2,
  Eye,
  X,
  FileCheck2,
  ShieldAlert,
  MoreVertical,
  Lock,
  Unlock,
  MapPin,
} from 'lucide-react';
import { adminApi, SellerRecord } from '../../../services/adminApi';
import { usePagination } from '../../../hooks/usePagination';
import { PaginationControl } from '../../PaginationControl';
import { useAuth } from '../../../context/AuthContext';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';
import { Button } from '../../ui/button';
import { cn } from '../../../lib/utils';
import { Input } from '../../ui/input';
import { NativeSelect, NativeSelectOption } from '../../ui/native-select';
import { Dialog, DialogContent, DialogTitle } from '../../ui/dialog';

function getKycDocumentUrl(url: string | undefined, variant: 'thumb' | 'full'): string {
  if (!url || typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed.startsWith('/api/kyc/documents/')) return trimmed;
  const base = trimmed.split('?')[0];
  return variant === 'thumb' ? `${base}?variant=thumb` : `${base}?variant=full`;
}

interface SellerVerificationViewProps {
  onShowToast: (msg: string) => void;
}

type RoleTab = 'all' | 'Retailer' | 'Wholesaler' | 'Importer';
type StatusFilter = 'all' | 'pending' | 'approved' | 'suspended' | 'rejected' | 'need_docs';

export const SellerVerificationView: React.FC<SellerVerificationViewProps> = ({ onShowToast }) => {
  const { user } = useAuth();
  const canEdit = hasModuleActionPermission(user, 'seller-verification', 'edit');
  const [sellers, setSellers] = useState<SellerRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  
  // Tabs & Filters
  const [activeRoleTab, setActiveRoleTab] = useState<RoleTab>('Retailer');
  const [filterStatus, setFilterStatus] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // Document modal preview
  const [previewDoc, setPreviewDoc] = useState<{ title: string; url: string; sellerName: string } | null>(null);
  const [kycModalSeller, setKycModalSeller] = useState<SellerRecord | null>(null);
  const [zoomImageUrl, setZoomImageUrl] = useState<string | null>(null);

  const loadSellers = async () => {
    try {
      const res = await adminApi.getSellers();
      if (res.success && res.sellers) {
        setSellers(res.sellers);
      }
    } catch {
      onShowToast('Failed to load sellers');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSellers();
  }, []);

  const handleUpdateStatus = async (
    sellerId: string,
    sellerName: string,
    newStatus: 'approved' | 'suspended' | 'rejected' | 'pending' | 'need_docs'
  ) => {
    setActionLoadingId(sellerId);
    try {
      const res = await adminApi.updateSellerStatus(sellerId, newStatus);
      if (res.success) {
        onShowToast(`Seller "${sellerName}" status updated to ${newStatus.toUpperCase()}`);
        await loadSellers();
        window.dispatchEvent(
          new CustomEvent('admin-verification-updated', { detail: { sellerId, newStatus } })
        );
      } else {
        onShowToast(res.error || 'Failed to update seller status');
      }
    } catch {
      onShowToast('Network error updating status');
    } finally {
      setActionLoadingId(null);
    }
  };

  // Compute counts per role
  const retailerCount = sellers.filter((s) => (s.business_type || 'Retailer').toLowerCase() === 'retailer').length;
  const wholesalerCount = sellers.filter((s) => (s.business_type || '').toLowerCase() === 'wholesaler').length;
  const importerCount = sellers.filter((s) => (s.business_type || '').toLowerCase() === 'importer').length;
  const allCount = sellers.length;

  const filteredSellers = sellers.filter((seller) => {
    // 1. Role / Category Tab filtering
    const sRole = (seller.business_type || 'Retailer').toLowerCase();
    if (activeRoleTab !== 'all' && sRole !== activeRoleTab.toLowerCase()) {
      return false;
    }

    // 2. Status dropdown filtering
    if (filterStatus === 'pending' && seller.seller_status !== 'pending') return false;
    if (filterStatus === 'approved' && seller.seller_status !== 'approved') return false;
    if (filterStatus === 'suspended' && seller.seller_status !== 'suspended') return false;
    if (filterStatus === 'rejected' && seller.seller_status !== 'rejected') return false;
    if (filterStatus === 'need_docs' && seller.seller_status !== 'unverified') return false;

    // 3. Search query matching
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;

    return (
      seller.name.toLowerCase().includes(q) ||
      seller.email.toLowerCase().includes(q) ||
      (seller.shop_id && seller.shop_id.toLowerCase().includes(q)) ||
      (seller.store_name && seller.store_name.toLowerCase().includes(q)) ||
      (seller.phone && seller.phone.toLowerCase().includes(q))
    );
  });

  const sellerVerificationPagination = usePagination({
    totalItems: filteredSellers.length,
    resetKey: [activeRoleTab, filterStatus, searchQuery],
  });
  const paginatedSellers = sellerVerificationPagination.paginateItems(filteredSellers);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="bg-card rounded-2xl p-6 border border-border shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="text-[10px] uppercase font-extrabold tracking-wider text-primary bg-primary/8 px-2.5 py-0.5 rounded-full border border-primary/30 flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse"></span>
              Merchant Verification Pipeline
            </span>
          </div>
          <h2 className="text-xl font-black text-foreground tracking-tight flex items-center gap-2 font-display">
            <BadgeCheck className="w-6 h-6 text-primary" />
            Verification Hub
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Real-time audit queue for global merchant submissions
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            onClick={loadSellers}
            variant="secondary" className="self-start sm:self-auto"
          >
            <RefreshCw data-icon="inline-start" className={cn(loading ? 'animate-spin' : '')} />
            <span>Refresh Queue</span>
          </Button>
        </div>
      </div>

      {/* Role-Based Category Tabs & Filters */}
      <div className="space-y-3">
        {/* 3 Category Section Tabs */}
        <div className="bg-card rounded-2xl p-1.5 border border-border shadow-xs flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            onClick={() => setActiveRoleTab('Retailer')}
            variant={activeRoleTab === 'Retailer' ? 'default' : 'ghost'} size="lg" className="flex-1 min-w-[140px]"
          >
            <Store data-icon="inline-start" />
            <span>Retailers</span>
            <span
              className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
                activeRoleTab === 'Retailer' ? 'bg-white/20 text-white' : 'bg-accent text-foreground'
              }`}
            >
              {retailerCount}
            </span>
          </Button>

          <Button
            type="button"
            onClick={() => setActiveRoleTab('Wholesaler')}
            variant={activeRoleTab === 'Wholesaler' ? 'default' : 'ghost'} size="lg" className="flex-1 min-w-[140px]"
          >
            <Building2 data-icon="inline-start" />
            <span>Wholesalers</span>
            <span
              className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
                activeRoleTab === 'Wholesaler' ? 'bg-white/20 text-white' : 'bg-accent text-foreground'
              }`}
            >
              {wholesalerCount}
            </span>
          </Button>

          <Button
            type="button"
            onClick={() => setActiveRoleTab('Importer')}
            variant={activeRoleTab === 'Importer' ? 'default' : 'ghost'} size="lg" className="flex-1 min-w-[140px]"
          >
            <Globe2 data-icon="inline-start" />
            <span>Importers</span>
            <span
              className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
                activeRoleTab === 'Importer' ? 'bg-white/20 text-white' : 'bg-accent text-foreground'
              }`}
            >
              {importerCount}
            </span>
          </Button>

          <Button
            type="button"
            onClick={() => setActiveRoleTab('all')}
            variant={activeRoleTab === 'all' ? 'default' : 'ghost'} size="lg"
          >
            <Package data-icon="inline-start" />
            <span>All Submissions</span>
            <span
              className={`text-[10px] px-2 py-0.5 rounded-full font-extrabold ${
                activeRoleTab === 'all' ? 'bg-white/20 text-white' : 'bg-accent text-foreground'
              }`}
            >
              {allCount}
            </span>
          </Button>
        </div>

        {/* Search and Status Dropdown Bar */}
        <div className="bg-card rounded-2xl p-4 border border-border shadow-xs flex flex-col sm:flex-row items-center justify-between gap-3">
          {/* Search Box */}
          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-2.5" />
            <Input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search Shop or ID..."
              className="pl-9"
            />
            {searchQuery && (
              <Button
                type="button"
                onClick={() => setSearchQuery('')}
                variant="ghost" size="icon" className="absolute right-2.5 top-2.5"
              >
                <X />
              </Button>
            )}
          </div>

          {/* Status Dropdown Filter */}
          <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
            <Filter className="w-4 h-4 text-muted-foreground shrink-0" />
            <label htmlFor="status-filter-select" className="text-xs text-muted-foreground font-medium shrink-0">Status:</label>
            <NativeSelect
              id="status-filter-select"
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value as StatusFilter)}
            >
              <NativeSelectOption value="all">All Submissions</NativeSelectOption>
              <NativeSelectOption value="pending">Pending Only</NativeSelectOption>
              <NativeSelectOption value="approved">Approved</NativeSelectOption>
              <NativeSelectOption value="need_docs">Need Docs</NativeSelectOption>
              <NativeSelectOption value="rejected">Rejected</NativeSelectOption>
              <NativeSelectOption value="suspended">Suspended</NativeSelectOption>
            </NativeSelect>
          </div>
        </div>
      </div>

      {/* Sellers Queue List */}
      {loading ? (
        <div className="py-16 text-center text-xs text-muted-foreground bg-card rounded-2xl border border-border">
          <RefreshCw className="w-7 h-7 text-primary animate-spin mx-auto mb-2" />
          Loading verification audit queue...
        </div>
      ) : filteredSellers.length === 0 ? (
        /* NO AUDIT RECORDS FOUND State */
        <div className="bg-card rounded-2xl border border-border p-12 text-center shadow-xs">
          <div className="w-16 h-16 rounded-2xl bg-primary/8 text-primary border border-primary/20 flex items-center justify-center mx-auto mb-3.5 shadow-2xs">
            <ShieldAlert className="w-8 h-8 text-primary" />
          </div>
          <h3 className="text-sm font-black text-foreground tracking-wider uppercase font-mono">
            NO AUDIT RECORDS FOUND
          </h3>
          <p className="text-xs text-muted-foreground mt-1.5 max-w-md mx-auto">
            No merchant verification records match the selected {activeRoleTab !== 'all' ? `"${activeRoleTab}" role` : 'criteria'}. New KYC submissions will appear here in real time.
          </p>
          {(searchQuery || filterStatus !== 'all' || activeRoleTab !== 'all') && (
            <Button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setFilterStatus('all');
                setActiveRoleTab('all');
              }}
              variant="secondary" size="sm" className="mt-4"
            >
              <RefreshCw data-icon="inline-start" />
              <span>Reset All Filters</span>
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
        <div className="grid grid-cols-1 gap-4">
          {paginatedSellers.map((seller) => {
            const isPending = seller.seller_status === 'pending';
            const isApproved = seller.seller_status === 'approved';
            const isSuspended = seller.seller_status === 'suspended';
            const isRejected = seller.seller_status === 'rejected';

            return (
              <div
                key={seller.id}
                className={`bg-card rounded-2xl border p-5 transition-all shadow-xs ${
                  isPending ? 'border-warning/30 bg-warning/4' : 'border-border hover:border-border'
                }`}
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Merchant Details */}
                  <div className="flex items-start gap-3.5">
                    <div className="w-12 h-12 rounded-xl bg-muted overflow-hidden shrink-0 border border-border shadow-xs">
                      {seller.avatar && seller.avatar.trim() ? (
                        <img src={seller.avatar} alt={seller.name} className="w-full h-full object-cover" />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center font-bold text-sm text-primary bg-primary/8">
                          {seller.name.charAt(0)}
                        </div>
                      )}
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-foreground text-sm">{seller.store_name || seller.name}</h3>
                        {seller.shop_id && (
                          <span className="text-[10px] font-mono font-extrabold px-2 py-0.5 rounded-md bg-foreground text-background/85 border border-primary/30 shadow-2xs">
                            Shop ID: {seller.shop_id}
                          </span>
                        )}
                        {seller.business_type && (
                          <span className="text-[9px] font-bold px-2 py-0.5 rounded bg-primary/8 text-primary border border-primary/30">
                            {seller.business_type}
                          </span>
                        )}
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            isPending
                              ? 'bg-warning/14 text-warning border border-warning/30'
                              : isApproved
                              ? 'bg-success/14 text-success border border-success/30'
                              : isRejected
                              ? 'bg-destructive/14 text-destructive border border-destructive/30'
                              : 'bg-muted text-foreground border border-border'
                          }`}
                        >
                          {seller.seller_status ? seller.seller_status.toUpperCase() : 'UNVERIFIED'}
                        </span>
                        {seller.is_verified && (
                          <span className="text-[10px] font-semibold text-success bg-success/8 px-1.5 py-0.2 rounded border border-success/30 flex items-center gap-1">
                            <ShieldCheck className="w-3 h-3 text-success" /> Email Verified
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <Mail className="w-3 h-3 text-muted-foreground" />
                          {seller.email}
                        </span>
                        {seller.phone && (
                          <span className="flex items-center gap-1">
                            <Phone className="w-3 h-3 text-muted-foreground" />
                            {seller.phone}
                          </span>
                        )}
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3 h-3 text-muted-foreground" />
                          Joined {new Date(seller.created_at).toLocaleDateString()}
                        </span>
                      </div>

                      {seller.store_description && (
                        <p className="text-xs text-muted-foreground italic mt-1 line-clamp-2">
                          "{seller.store_description}"
                        </p>
                      )}

                      {/* KYC Document Previews */}
                      {seller.kyc_data && (
                        <div className="pt-2 flex flex-wrap items-center gap-1.5">
                          <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1">
                            <FileCheck2 className="w-3 h-3 text-primary" />
                            Documents:
                          </span>
                          {seller.kyc_data.nid_front_url && getKycDocumentUrl(seller.kyc_data.nid_front_url, 'thumb') && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewDoc({
                                  title: 'National ID (Front)',
                                  url: getKycDocumentUrl(seller.kyc_data?.nid_front_url, 'full'),
                                  sellerName: seller.name,
                                })
                              }
                              className="text-[10px] font-bold px-2 py-0.5 rounded bg-primary/8 text-primary hover:bg-primary/14 border border-primary/30 transition-colors flex items-center gap-1 cursor-pointer"
                            >
                              <img
                                src={getKycDocumentUrl(seller.kyc_data.nid_front_url, 'thumb')}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                className="w-3.5 h-3.5 rounded-xs object-cover shrink-0 border border-primary/30"
                              />
                              <Eye className="w-2.5 h-2.5" />
                              NID Front
                            </button>
                          )}
                          {seller.kyc_data.nid_back_url && getKycDocumentUrl(seller.kyc_data.nid_back_url, 'thumb') && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewDoc({
                                  title: 'National ID (Back)',
                                  url: getKycDocumentUrl(seller.kyc_data?.nid_back_url, 'full'),
                                  sellerName: seller.name,
                                })
                              }
                              className="text-[10px] font-bold px-2 py-0.5 rounded bg-primary/8 text-primary hover:bg-primary/14 border border-primary/30 transition-colors flex items-center gap-1 cursor-pointer"
                            >
                              <img
                                src={getKycDocumentUrl(seller.kyc_data.nid_back_url, 'thumb')}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                className="w-3.5 h-3.5 rounded-xs object-cover shrink-0 border border-primary/30"
                              />
                              <Eye className="w-2.5 h-2.5" />
                              NID Back
                            </button>
                          )}
                          {seller.kyc_data.trade_license_url && getKycDocumentUrl(seller.kyc_data.trade_license_url, 'thumb') && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewDoc({
                                  title: 'Trade License',
                                  url: getKycDocumentUrl(seller.kyc_data?.trade_license_url, 'full'),
                                  sellerName: seller.name,
                                })
                              }
                              className="text-[10px] font-bold px-2 py-0.5 rounded bg-warning/8 text-warning hover:bg-warning/14 border border-warning/30 transition-colors flex items-center gap-1 cursor-pointer"
                            >
                              <img
                                src={getKycDocumentUrl(seller.kyc_data.trade_license_url, 'thumb')}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                className="w-3.5 h-3.5 rounded-xs object-cover shrink-0 border border-warning/30"
                              />
                              <Eye className="w-2.5 h-2.5" />
                              Trade License
                            </button>
                          )}
                          {seller.kyc_data.photo_url && getKycDocumentUrl(seller.kyc_data.photo_url, 'thumb') && (
                            <button
                              type="button"
                              onClick={() =>
                                setPreviewDoc({
                                  title: 'Applicant Photo',
                                  url: getKycDocumentUrl(seller.kyc_data?.photo_url, 'full'),
                                  sellerName: seller.name,
                                })
                              }
                              className="text-[10px] font-bold px-2 py-0.5 rounded bg-info/8 text-info hover:bg-info/14 border border-info/30 transition-colors flex items-center gap-1 cursor-pointer"
                            >
                              <img
                                src={getKycDocumentUrl(seller.kyc_data.photo_url, 'thumb')}
                                alt=""
                                loading="lazy"
                                decoding="async"
                                className="w-3.5 h-3.5 rounded-xs object-cover shrink-0 border border-info/30"
                              />
                              <Eye className="w-2.5 h-2.5" />
                              Photo
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Actions & Metrics */}
                  <div className="flex flex-wrap items-center gap-3 shrink-0 pt-3 lg:pt-0 border-t lg:border-t-0 border-border relative">
                    <div className="text-right mr-2 hidden sm:block">
                      <span className="text-[11px] text-muted-foreground block">Catalog Volume</span>
                      <span className="text-xs font-bold text-foreground">
                        {seller.productCount ?? 0} Products · ৳{(seller.totalSalesAmount ?? 0).toFixed(2)}
                      </span>
                    </div>

                    {/* Direct View Documents Button */}
                    <Button
                      type="button"
                      onClick={() => setKycModalSeller(seller)}
                      variant="outline"
                      title="View uploaded KYC documents"
                    >
                      <FileCheck2 data-icon="inline-start" />
                      <span>View Documents</span>
                    </Button>

                    {/* 3-Dot Actions Dropdown Menu */}
                    <div className="relative">
                      <Button
                        type="button"
                        onClick={() => setOpenDropdownId(openDropdownId === seller.id ? null : seller.id)}
                        variant="outline" size="icon" aria-label="Merchant Actions (3-Dot)"
                        title="Merchant Actions (3-Dot)"
                      >
                        <MoreVertical />
                      </Button>

                      {openDropdownId === seller.id && (
                        <>
                          <div
                            className="fixed inset-0 z-40"
                            onClick={() => setOpenDropdownId(null)}
                          />
                          <div className="absolute right-0 mt-2 w-56 bg-card rounded-2xl shadow-xl border border-border py-1.5 z-50 animate-in fade-in slide-in-from-top-2 duration-150">
                            <div className="px-3 py-1.5 text-[10px] font-bold text-muted-foreground uppercase border-b border-border">
                              Audit Status Actions
                            </div>

                            <Button
                              type="button"
                              onClick={() => {
                                setOpenDropdownId(null);
                                setKycModalSeller(seller);
                              }}
                              variant="outline" className="w-full justify-start"
                            >
                              <FileCheck2 data-icon="inline-start" />
                              <span>View KYC Documents</span>
                            </Button>

                            {canEdit && (
                              <>
                                <Button
                                  type="button"
                                  disabled={actionLoadingId === seller.id}
                                  onClick={() => {
                                    setOpenDropdownId(null);
                                    handleUpdateStatus(seller.id, seller.name, 'approved');
                                  }}
                                  variant="ghost" className="w-full justify-start"
                                >
                                  <CheckCircle data-icon="inline-start" />
                                  <span>Approved</span>
                                </Button>

                                <Button
                                  type="button"
                                  disabled={actionLoadingId === seller.id}
                                  onClick={() => {
                                    setOpenDropdownId(null);
                                    handleUpdateStatus(seller.id, seller.name, 'need_docs');
                                  }}
                                  variant="ghost" className="w-full justify-start"
                                >
                                  <AlertCircle data-icon="inline-start" />
                                  <span>Need Docs</span>
                                </Button>

                                <Button
                                  type="button"
                                  disabled={actionLoadingId === seller.id}
                                  onClick={() => {
                                    setOpenDropdownId(null);
                                    handleUpdateStatus(seller.id, seller.name, 'rejected');
                                  }}
                                  variant="destructive" className="w-full justify-start"
                                >
                                  <XCircle data-icon="inline-start" />
                                  <span>Rejected</span>
                                </Button>

                                {seller.seller_status === 'suspended' ? (
                                  <Button
                                    type="button"
                                    disabled={actionLoadingId === seller.id}
                                    onClick={() => {
                                      setOpenDropdownId(null);
                                      handleUpdateStatus(seller.id, seller.name, 'pending');
                                    }}
                                    variant="outline" className="w-full justify-start"
                                  >
                                    <Unlock data-icon="inline-start" />
                                    <span>Unsuspend Account</span>
                                  </Button>
                                ) : (
                                  <Button
                                    type="button"
                                    disabled={actionLoadingId === seller.id}
                                    onClick={() => {
                                      setOpenDropdownId(null);
                                      handleUpdateStatus(seller.id, seller.name, 'suspended');
                                    }}
                                    variant="outline" className="w-full justify-start"
                                  >
                                    <Lock data-icon="inline-start" />
                                    <span>Suspended</span>
                                  </Button>
                                )}

                                <div className="px-3 pt-2 pb-1 text-[10px] font-bold text-primary uppercase">
                                  Role Transfer
                                </div>

                                <Button
                                  type="button"
                                  onClick={async () => {
                                    setOpenDropdownId(null);
                                    setActionLoadingId(seller.id);
                                    const res = await adminApi.transferSellerRole(seller.id, 'Retailer');
                                    if (res.success) {
                                      onShowToast(`Transferred to Retailer (${res.seller?.shop_id})`);
                                      await loadSellers();
                                    } else {
                                      onShowToast(res.error || 'Failed role transfer');
                                    }
                                    setActionLoadingId(null);
                                  }}
                                  variant="ghost" className="w-full justify-between"
                                >
                                  <span className="flex items-center gap-2">
                                    <Store className="w-3.5 h-3.5 text-primary" />
                                    <span>Retailer (RTL-)</span>
                                  </span>
                                  {seller.business_type === 'Retailer' && <CheckCircle className="w-3 h-3 text-primary" />}
                                </Button>

                                <Button
                                  type="button"
                                  onClick={async () => {
                                    setOpenDropdownId(null);
                                    setActionLoadingId(seller.id);
                                    const res = await adminApi.transferSellerRole(seller.id, 'Wholesaler');
                                    if (res.success) {
                                      onShowToast(`Transferred to Wholesaler (${res.seller?.shop_id})`);
                                      await loadSellers();
                                    } else {
                                      onShowToast(res.error || 'Failed role transfer');
                                    }
                                    setActionLoadingId(null);
                                  }}
                                  variant="ghost" className="w-full justify-between"
                                >
                                  <span className="flex items-center gap-2">
                                    <Building2 className="w-3.5 h-3.5 text-primary" />
                                    <span>Wholesaler (WHS-)</span>
                                  </span>
                                  {seller.business_type === 'Wholesaler' && <CheckCircle className="w-3 h-3 text-primary" />}
                                </Button>

                                <Button
                                  type="button"
                                  onClick={async () => {
                                    setOpenDropdownId(null);
                                    setActionLoadingId(seller.id);
                                    const res = await adminApi.transferSellerRole(seller.id, 'Importer');
                                    if (res.success) {
                                      onShowToast(`Transferred to Importer (${res.seller?.shop_id})`);
                                      await loadSellers();
                                    } else {
                                      onShowToast(res.error || 'Failed role transfer');
                                    }
                                    setActionLoadingId(null);
                                  }}
                                  variant="ghost" className="w-full justify-between"
                                >
                                  <span className="flex items-center gap-2">
                                    <Globe2 className="w-3.5 h-3.5 text-primary" />
                                    <span>Importer (IMP-)</span>
                                  </span>
                                  {seller.business_type === 'Importer' && <CheckCircle className="w-3 h-3 text-primary" />}
                                </Button>
                              </>
                            )}
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
          <PaginationControl
            page={sellerVerificationPagination.page}
            pageSize={sellerVerificationPagination.pageSize}
            totalItems={sellerVerificationPagination.totalItems}
            totalPages={sellerVerificationPagination.totalPages}
            onPageChange={sellerVerificationPagination.setPage}
            onPageSizeChange={sellerVerificationPagination.setPageSize}
            itemLabel="verifications"
            loading={loading}
            hideWhenEmpty
            className="border-t-0"
          />
        </div>
        </div>
      )}

      {/* KYC Document Lightbox Modal */}
      {previewDoc && (
        <Dialog open onOpenChange={(open) => !open && setPreviewDoc(null)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block p-0 sm:max-w-2xl max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <div className="p-4 bg-foreground text-background flex items-center justify-between">
              <div>
                <DialogTitle className="font-bold text-sm text-background/85">{previewDoc.title}</DialogTitle>
                <p className="text-xs text-background/65">Merchant: {previewDoc.sellerName}</p>
              </div>
              <Button
                type="button"
                onClick={() => setPreviewDoc(null)}
                variant="ghost" size="icon-xs"
              >
                <X />
              </Button>
            </div>
            <div className="p-4 bg-muted flex items-center justify-center max-h-[70vh] overflow-auto">
              {getKycDocumentUrl(previewDoc.url, 'full') ? (
                <img
                  src={getKycDocumentUrl(previewDoc.url, 'full')}
                  alt={previewDoc.title}
                  decoding="async"
                  className="max-h-[60vh] w-auto object-contain rounded-lg border border-border shadow-md"
                />
              ) : (
                <span className="text-xs text-muted-foreground italic">Document preview unavailable</span>
              )}
            </div>
            <div className="p-3 bg-card border-t border-border flex justify-end">
              <Button
                type="button"
                onClick={() => setPreviewDoc(null)}
              >
                Close Preview
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Interactive KYC Document Viewer Modal */}
      {kycModalSeller && (
        <Dialog open onOpenChange={(open) => !open && setKycModalSeller(null)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="p-0 sm:max-w-4xl max-h-[92vh] flex flex-col overflow-hidden gap-0"
          >
            
            {/* Modal Header */}
            <div className="p-4 sm:p-5 bg-foreground text-background flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-primary/20 text-background/85 flex items-center justify-center font-bold text-base border border-primary/30">
                  {kycModalSeller.name.charAt(0)}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <DialogTitle className="font-bold text-sm sm:text-base text-background">
                      {kycModalSeller.store_name || kycModalSeller.name}
                    </DialogTitle>
                    {kycModalSeller.shop_id && (
                      <span className="text-[10px] font-mono font-extrabold px-2 py-0.5 rounded bg-foreground text-background/85 border border-primary/30">
                        {kycModalSeller.shop_id}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-background/65 mt-0.5">
                    {kycModalSeller.email} · {kycModalSeller.business_type || 'Retailer'} Portal · Status: <span className="uppercase text-rating font-bold">{kycModalSeller.seller_status}</span>
                  </p>
                </div>
              </div>
              <Button
                type="button"
                onClick={() => setKycModalSeller(null)}
                variant="secondary" size="icon"
              >
                <X />
              </Button>
            </div>

            {/* Modal Body - Grid of Documents */}
            <div className="p-4 sm:p-6 bg-muted flex-1 overflow-y-auto space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black text-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <FileCheck2 className="w-4 h-4 text-primary" />
                  <span>Submitted Verification Documents</span>
                </h4>
                <span className="text-[11px] text-muted-foreground">
                  Submitted on {kycModalSeller.kyc_data?.submitted_at ? new Date(kycModalSeller.kyc_data.submitted_at).toLocaleDateString() : 'N/A'}
                </span>
              </div>

              {(() => {
                const isRetailer =
                  (kycModalSeller.business_type || 'Retailer').toLowerCase() === 'retailer' ||
                  (kycModalSeller.shop_id || '').startsWith('RTL-');

                return (
                  <div className={`grid grid-cols-1 sm:grid-cols-2 ${isRetailer ? 'lg:grid-cols-3' : 'lg:grid-cols-4'} gap-4`}>
                    {/* NID Front */}
                    <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-xs flex flex-col">
                      <div className="p-3 bg-muted border-b border-border flex items-center justify-between">
                        <span className="text-xs font-bold text-foreground">National ID (Front)</span>
                        <div className="flex items-center gap-1.5">
                          {kycModalSeller.kyc_data?.nid_front_url && (
                            <>
                              <a
                                href={getKycDocumentUrl(kycModalSeller.kyc_data.nid_front_url, 'full')}
                                target="_blank"
                                rel="noreferrer"
                                className="px-2.5 py-1 text-[10px] font-bold rounded-lg bg-card text-foreground hover:bg-muted border border-border transition-colors"
                              >
                                Open in New Tab
                              </a>
                              <Button
                                type="button"
                                onClick={() => setZoomImageUrl(getKycDocumentUrl(kycModalSeller.kyc_data?.nid_front_url, 'full') || null)}
                                size="xs"
                              >
                                <Eye data-icon="inline-start" />
                                Zoom
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="p-3 flex items-center justify-center bg-black/5 min-h-[180px]">
                        {getKycDocumentUrl(kycModalSeller.kyc_data?.nid_front_url, 'thumb') ? (
                          <img
                            src={getKycDocumentUrl(kycModalSeller.kyc_data?.nid_front_url, 'thumb')}
                            alt="NID Front"
                            loading="lazy"
                            decoding="async"
                            className="max-h-48 w-auto object-contain rounded-lg cursor-pointer shadow-sm hover:opacity-95 transition-opacity"
                            onClick={() => setZoomImageUrl(getKycDocumentUrl(kycModalSeller.kyc_data?.nid_front_url, 'full') || null)}
                          />
                        ) : (
                          <span className="text-xs text-muted-foreground italic">Not Uploaded</span>
                        )}
                      </div>
                    </div>

                    {/* NID Back */}
                    <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-xs flex flex-col">
                      <div className="p-3 bg-muted border-b border-border flex items-center justify-between">
                        <span className="text-xs font-bold text-foreground">National ID (Back)</span>
                        <div className="flex items-center gap-1.5">
                          {kycModalSeller.kyc_data?.nid_back_url && (
                            <>
                              <a
                                href={getKycDocumentUrl(kycModalSeller.kyc_data.nid_back_url, 'full')}
                                target="_blank"
                                rel="noreferrer"
                                className="px-2.5 py-1 text-[10px] font-bold rounded-lg bg-card text-foreground hover:bg-muted border border-border transition-colors"
                              >
                                Open in New Tab
                              </a>
                              <Button
                                type="button"
                                onClick={() => setZoomImageUrl(getKycDocumentUrl(kycModalSeller.kyc_data?.nid_back_url, 'full') || null)}
                                size="xs"
                              >
                                <Eye data-icon="inline-start" />
                                Zoom
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="p-3 flex items-center justify-center bg-black/5 min-h-[180px]">
                        {getKycDocumentUrl(kycModalSeller.kyc_data?.nid_back_url, 'thumb') ? (
                          <img
                            src={getKycDocumentUrl(kycModalSeller.kyc_data?.nid_back_url, 'thumb')}
                            alt="NID Back"
                            loading="lazy"
                            decoding="async"
                            className="max-h-48 w-auto object-contain rounded-lg cursor-pointer shadow-sm hover:opacity-95 transition-opacity"
                            onClick={() => setZoomImageUrl(getKycDocumentUrl(kycModalSeller.kyc_data?.nid_back_url, 'full') || null)}
                          />
                        ) : (
                          <span className="text-xs text-muted-foreground italic">Not Uploaded</span>
                        )}
                      </div>
                    </div>

                    {/* Applicant Photograph */}
                    <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-xs flex flex-col">
                      <div className="p-3 bg-muted border-b border-border flex items-center justify-between">
                        <span className="text-xs font-bold text-foreground">Applicant Photograph</span>
                        <div className="flex items-center gap-1.5">
                          {kycModalSeller.kyc_data?.photo_url && (
                            <>
                              <a
                                href={getKycDocumentUrl(kycModalSeller.kyc_data.photo_url, 'full')}
                                target="_blank"
                                rel="noreferrer"
                                className="px-2.5 py-1 text-[10px] font-bold rounded-lg bg-card text-foreground hover:bg-muted border border-border transition-colors"
                              >
                                Open in New Tab
                              </a>
                              <Button
                                type="button"
                                onClick={() => setZoomImageUrl(getKycDocumentUrl(kycModalSeller.kyc_data?.photo_url, 'full') || null)}
                                size="xs"
                              >
                                <Eye data-icon="inline-start" />
                                Zoom
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                      <div className="p-3 flex items-center justify-center bg-black/5 min-h-[180px]">
                        {getKycDocumentUrl(kycModalSeller.kyc_data?.photo_url, 'thumb') ? (
                          <img
                            src={getKycDocumentUrl(kycModalSeller.kyc_data?.photo_url, 'thumb')}
                            alt="Applicant Photo"
                            loading="lazy"
                            decoding="async"
                            className="max-h-48 w-auto object-contain rounded-lg cursor-pointer shadow-sm hover:opacity-95 transition-opacity"
                            onClick={() => setZoomImageUrl(getKycDocumentUrl(kycModalSeller.kyc_data?.photo_url, 'full') || null)}
                          />
                        ) : (
                          <span className="text-xs text-muted-foreground italic">Not Uploaded</span>
                        )}
                      </div>
                    </div>

                    {/* Trade License (Hidden for Retailer, Shown for Wholesaler & Importer) */}
                    {!isRetailer && (
                      <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-xs flex flex-col">
                        <div className="p-3 bg-muted border-b border-border flex items-center justify-between">
                          <span className="text-xs font-bold text-foreground">Trade License Document</span>
                          <div className="flex items-center gap-1.5">
                            {kycModalSeller.kyc_data?.trade_license_url && (
                              <>
                                <a
                                  href={getKycDocumentUrl(kycModalSeller.kyc_data.trade_license_url, 'full')}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="px-2.5 py-1 text-[10px] font-bold rounded-lg bg-card text-foreground hover:bg-muted border border-border transition-colors"
                                >
                                  Open in New Tab
                                </a>
                                <Button
                                  type="button"
                                  onClick={() => setZoomImageUrl(getKycDocumentUrl(kycModalSeller.kyc_data?.trade_license_url, 'full') || null)}
                                  size="xs"
                                >
                                  <Eye data-icon="inline-start" />
                                  Zoom
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                        <div className="p-3 flex items-center justify-center bg-black/5 min-h-[180px]">
                          {getKycDocumentUrl(kycModalSeller.kyc_data?.trade_license_url, 'thumb') ? (
                            <img
                              src={getKycDocumentUrl(kycModalSeller.kyc_data?.trade_license_url, 'thumb')}
                              alt="Trade License"
                              loading="lazy"
                              decoding="async"
                              className="max-h-48 w-auto object-contain rounded-lg cursor-pointer shadow-sm hover:opacity-95 transition-opacity"
                              onClick={() => setZoomImageUrl(getKycDocumentUrl(kycModalSeller.kyc_data?.trade_license_url, 'full') || null)}
                            />
                          ) : (
                            <span className="text-xs text-muted-foreground italic">Not Uploaded</span>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Submitted Address Information Section */}
              <div className="bg-card rounded-2xl border border-border p-4 shadow-xs space-y-3 mt-4">
                <h4 className="text-xs font-black text-foreground uppercase tracking-wider flex items-center gap-1.5 border-b border-border pb-2">
                  <MapPin className="w-4 h-4 text-primary" />
                  <span>Submitted Address Information</span>
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="p-3 bg-muted rounded-xl border border-border space-y-1">
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
                      Present Address
                    </span>
                    <p className="text-xs font-semibold text-foreground leading-relaxed">
                      {kycModalSeller.kyc_data?.present_address || kycModalSeller.address || 'Not Provided'}
                    </p>
                  </div>
                  <div className="p-3 bg-muted rounded-xl border border-border space-y-1">
                    <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider block">
                      Permanent Address
                    </span>
                    <p className="text-xs font-semibold text-foreground leading-relaxed">
                      {kycModalSeller.kyc_data?.permanent_address || kycModalSeller.address || 'Not Provided'}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer - Quick Verification Action Buttons */}
            {canEdit && (
              <div className="p-4 bg-card border-t border-border flex flex-wrap items-center justify-between gap-3 shrink-0">
                <span className="text-xs text-muted-foreground font-medium">
                  Quick Audit Actions:
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    disabled={actionLoadingId === kycModalSeller.id}
                    onClick={async () => {
                      await handleUpdateStatus(kycModalSeller.id, kycModalSeller.name, 'approved');
                      setKycModalSeller(null);
                    }}
                  >
                    <CheckCircle data-icon="inline-start" />
                    <span>Approve</span>
                  </Button>

                  <Button
                    type="button"
                    disabled={actionLoadingId === kycModalSeller.id}
                    onClick={async () => {
                      await handleUpdateStatus(kycModalSeller.id, kycModalSeller.name, 'need_docs');
                      setKycModalSeller(null);
                    }}
                  >
                    <AlertCircle data-icon="inline-start" />
                    <span>Need Docs</span>
                  </Button>

                  <Button
                    type="button"
                    disabled={actionLoadingId === kycModalSeller.id}
                    onClick={async () => {
                      await handleUpdateStatus(kycModalSeller.id, kycModalSeller.name, 'rejected');
                      setKycModalSeller(null);
                    }}
                    variant="destructive"
                  >
                    <XCircle data-icon="inline-start" />
                    <span>Reject</span>
                  </Button>

                  {kycModalSeller.seller_status === 'suspended' ? (
                    <Button
                      type="button"
                      disabled={actionLoadingId === kycModalSeller.id}
                      onClick={async () => {
                        await handleUpdateStatus(kycModalSeller.id, kycModalSeller.name, 'pending');
                        setKycModalSeller(null);
                      }}
                    >
                      <Unlock data-icon="inline-start" />
                      <span>Unsuspend</span>
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      disabled={actionLoadingId === kycModalSeller.id}
                      onClick={async () => {
                        await handleUpdateStatus(kycModalSeller.id, kycModalSeller.name, 'suspended');
                        setKycModalSeller(null);
                      }}
                    >
                      <Lock data-icon="inline-start" />
                      <span>Suspend</span>
                    </Button>
                  )}
                </div>
              </div>
            )}

          </DialogContent>
        </Dialog>
      )}

      {/* Zoom Image Lightbox */}
      {zoomImageUrl && (
        <div className="fixed inset-0 z-60 bg-black/90 flex items-center justify-center p-4">
          <div className="relative max-w-5xl w-full max-h-[90vh] flex flex-col items-center">
            <Button
              type="button"
              onClick={() => setZoomImageUrl(null)}
              variant="ghost" size="icon" className="absolute -top-12 right-0 rounded-full"
            >
              <X />
            </Button>
            {getKycDocumentUrl(zoomImageUrl, 'full') && (
              <img
                src={getKycDocumentUrl(zoomImageUrl, 'full')}
                alt="Zoomed Document"
                decoding="async"
                className="max-h-[80vh] w-auto object-contain rounded-2xl shadow-2xl border border-border"
              />
            )}
          </div>
        </div>
      )}
    </div>
  );
};

