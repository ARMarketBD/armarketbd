import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Users,
  Search,
  Filter,
  RefreshCw,
  Mail,
  Phone,
  Store,
  DollarSign,
  Package,
  ShieldCheck,
  CheckCircle,
  Ban,
  ArrowUpDown,
  MoreVertical,
  Lock,
  Unlock,
  Edit,
  Trash2,
  Download,
  Calendar,
  X,
  AlertTriangle,
  Globe,
  BarChart2,
  CheckCircle2,
  MapPin,
  FileText,
  AlertCircle,
  Clock,
} from 'lucide-react';
import { adminApi, SellerRecord } from '../../../services/adminApi';
import { getCommissionFreeStatus } from '../../../utils/commissionFree';
import { PaginationControl } from '../../PaginationControl';
import { usePagination } from '../../../hooks/usePagination';
import { useAuth } from '../../../context/AuthContext';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';
import { Button } from '../../ui/button';
import { cn } from '../../../lib/utils';
import { Input } from '../../ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { Dialog, DialogContent, DialogTitle } from '../../ui/dialog';

interface ManageSellersViewProps {
  onShowToast: (msg: string) => void;
}

export const ManageSellersView: React.FC<ManageSellersViewProps> = ({ onShowToast }) => {
  const { user } = useAuth();
  const canEdit = hasModuleActionPermission(user, 'manage-sellers', 'edit');
  const canDelete = hasModuleActionPermission(user, 'manage-sellers', 'delete');
  const canExport = hasModuleActionPermission(user, 'manage-sellers', 'export_csv');
  const [sellers, setSellers] = useState<SellerRecord[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter States
  const [activeTab, setActiveTab] = useState<'all' | 'Retailer' | 'Wholesaler' | 'Importer'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFilter, setDateFilter] = useState('all');

  // 3-Dot Menu Dropdown state (seller ID whose menu is open)
  const [openMenuSellerId, setOpenMenuSellerId] = useState<string | null>(null);

  // Edit Profile Modal State
  const [editingSeller, setEditingSeller] = useState<SellerRecord | null>(null);
  const [editFormData, setEditFormData] = useState({
    name: '',
    store_name: '',
    email: '',
    phone: '',
    present_address: '',
    permanent_address: '',
  });
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  // Delete Confirmation Modal State
  const [deletingSeller, setDeletingSeller] = useState<SellerRecord | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Load Sellers
  const loadSellers = async () => {
    setLoading(true);
    try {
      const res = await adminApi.getSellers();
      if (res.success && res.sellers) {
        setSellers(res.sellers);
      }
      // Automatically mark seller registration notifications as read
      adminApi.markNotificationsRead(undefined, 'manage-sellers');
    } catch {
      onShowToast('Failed to load registered sellers');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSellers();
  }, []);

  // Close 3-dot menu when clicking outside
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (!target.closest('.seller-action-menu-container')) {
        setOpenMenuSellerId(null);
      }
    };
    document.addEventListener('click', handleClickOutside);
    return () => document.removeEventListener('click', handleClickOutside);
  }, []);

  // Stats Calculations
  const stats = useMemo(() => {
    const total = sellers.length;
    const retailers = sellers.filter((s) => s.business_type === 'Retailer' || (!s.business_type && !s.shop_id?.startsWith('WHS') && !s.shop_id?.startsWith('IMP'))).length;
    const wholesalers = sellers.filter((s) => s.business_type === 'Wholesaler' || s.shop_id?.startsWith('WHS')).length;
    const importers = sellers.filter((s) => s.business_type === 'Importer' || s.shop_id?.startsWith('IMP')).length;
    const lockedCount = sellers.filter((s) => s.is_locked || s.seller_status === 'suspended').length;
    return { total, retailers, wholesalers, importers, lockedCount };
  }, [sellers]);

  // Filtered Sellers
  const filtered = useMemo(() => {
    return sellers.filter((s) => {
      // Role / Tab filter
      if (activeTab !== 'all') {
        const bType = s.business_type || (s.shop_id?.startsWith('WHS') ? 'Wholesaler' : s.shop_id?.startsWith('IMP') ? 'Importer' : 'Retailer');
        if (bType !== activeTab) return false;
      }

      // Status filter
      if (statusFilter !== 'all') {
        if (statusFilter === 'locked') {
          if (!s.is_locked) return false;
        } else if (s.seller_status !== statusFilter) {
          return false;
        }
      }

      // Date filter
      if (dateFilter !== 'all' && s.created_at) {
        const createdDate = new Date(s.created_at);
        const now = new Date();
        if (dateFilter === '7days') {
          const diffDays = (now.getTime() - createdDate.getTime()) / (1000 * 3600 * 24);
          if (diffDays > 7) return false;
        } else if (dateFilter === '30days') {
          const diffDays = (now.getTime() - createdDate.getTime()) / (1000 * 3600 * 24);
          if (diffDays > 30) return false;
        } else if (dateFilter === 'this_month') {
          if (createdDate.getMonth() !== now.getMonth() || createdDate.getFullYear() !== now.getFullYear()) {
            return false;
          }
        }
      }

      // Search query (ID, Name, Mobile / Phone, Email, Store Name)
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase().trim();
        const matchName = s.name.toLowerCase().includes(query);
        const matchEmail = s.email.toLowerCase().includes(query);
        const matchShopId = s.shop_id ? s.shop_id.toLowerCase().includes(query) : false;
        const matchStore = s.store_name ? s.store_name.toLowerCase().includes(query) : false;
        const matchPhone = s.phone ? s.phone.toLowerCase().includes(query) : false;
        if (!matchName && !matchEmail && !matchShopId && !matchStore && !matchPhone) {
          return false;
        }
      }

      return true;
    });
  }, [sellers, activeTab, statusFilter, dateFilter, searchQuery]);

  const sellersPagination = usePagination({
    totalItems: filtered.length,
    resetKey: [activeTab, statusFilter, dateFilter, searchQuery],
  });
  const paginatedSellers = useMemo(
    () => sellersPagination.paginateItems(filtered),
    [sellersPagination, filtered]
  );

  // Export CSV Handler
  const handleExportCSV = () => {
    if (filtered.length === 0) {
      onShowToast('No sellers available to export.');
      return;
    }

    const headers = [
      'Shop ID',
      'Store Name',
      'Owner Name',
      'Business Type',
      'Email',
      'Phone',
      'Status',
      'Is Locked',
      'Products Count',
      'Total Sales (BDT)',
      'Registered Date',
    ];

    const rows = filtered.map((s) => [
      `"${s.shop_id || 'N/A'}"`,
      `"${(s.store_name || s.name).replace(/"/g, '""')}"`,
      `"${s.name.replace(/"/g, '""')}"`,
      `"${s.business_type || 'Retailer'}"`,
      `"${s.email}"`,
      `"${s.phone || 'N/A'}"`,
      `"${s.seller_status.toUpperCase()}"`,
      `"${s.is_locked ? 'YES' : 'NO'}"`,
      s.productCount,
      s.totalSalesAmount,
      `"${s.created_at ? new Date(s.created_at).toLocaleDateString() : 'N/A'}"`,
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map((e) => e.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `sellers_export_${activeTab}_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    onShowToast(`Exported ${filtered.length} sellers to CSV!`);
  };

  // Toggle Lock Account
  const handleToggleLock = async (seller: SellerRecord) => {
    setOpenMenuSellerId(null);
    const nextLockedState = !seller.is_locked;
    const confirmMsg = nextLockedState
      ? `Are you sure you want to LOCK account "${seller.store_name || seller.name}"? The seller will be blocked from accessing dashboard features.`
      : `Are you sure you want to UNLOCK account "${seller.store_name || seller.name}"? Full seller access will be restored.`;

    if (!window.confirm(confirmMsg)) return;

    try {
      const res = await adminApi.lockSeller(seller.id, nextLockedState, nextLockedState ? 'Locked by Administrator review' : undefined);
      if (res.success) {
        onShowToast(res.message || `Seller account ${nextLockedState ? 'locked' : 'unlocked'} successfully!`);
        loadSellers();
      } else {
        onShowToast(res.error || 'Failed to update lock status');
      }
    } catch {
      onShowToast('Network error updating lock status');
    }
  };

  // Open Edit Profile Modal with Dynamic KYC Address Auto-Populate
  const handleOpenEditModal = (seller: SellerRecord) => {
    setOpenMenuSellerId(null);
    setEditingSeller(seller);

    // Auto-populate present and permanent addresses from KYC verification data if available (empty if no KYC submitted)
    const kycPresent = seller.kyc_data?.present_address || '';
    const kycPermanent = seller.kyc_data?.permanent_address || '';

    setEditFormData({
      name: seller.name || '',
      store_name: seller.store_name || seller.name || '',
      email: seller.email || '',
      phone: seller.phone || '',
      present_address: kycPresent,
      permanent_address: kycPermanent,
    });
  };

  // Save Edit Profile Submit
  const handleSaveEditProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSeller) return;

    if (!editFormData.name.trim() || !editFormData.email.trim() || !editFormData.store_name.trim()) {
      onShowToast('Store Name, Owner Name, and Email are required.');
      return;
    }

    setIsSavingEdit(true);
    try {
      const res = await adminApi.updateSellerAdmin(editingSeller.id, {
        name: editFormData.name.trim(),
        store_name: editFormData.store_name.trim(),
        email: editFormData.email.trim(),
        phone: editFormData.phone.trim(),
        present_address: editFormData.present_address.trim(),
        permanent_address: editFormData.permanent_address.trim(),
      });

      if (res.success) {
        onShowToast(res.message || 'Seller profile updated successfully!');
        setEditingSeller(null);
        loadSellers();
      } else {
        onShowToast(res.error || 'Failed to update seller profile');
      }
    } catch {
      onShowToast('Network error saving profile changes');
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Open Delete Confirmation Modal
  const handleOpenDeleteModal = (seller: SellerRecord) => {
    setOpenMenuSellerId(null);
    setDeletingSeller(seller);
  };

  // Execute Delete
  const handleConfirmDelete = async () => {
    if (!deletingSeller) return;
    setIsDeleting(true);
    try {
      const res = await adminApi.deleteSeller(deletingSeller.id);
      if (res.success) {
        onShowToast(res.message || `Seller account deleted permanently.`);
        setDeletingSeller(null);
        loadSellers();
      } else {
        onShowToast(res.error || 'Failed to delete seller account');
      }
    } catch {
      onShowToast('Network error deleting seller account');
    } finally {
      setIsDeleting(false);
    }
  };

  // Quick toggle status (Approved / Suspended)
  const handleToggleStatus = async (seller: SellerRecord) => {
    setOpenMenuSellerId(null);
    const nextStatus = seller.seller_status === 'approved' ? 'suspended' : 'approved';
    const res = await adminApi.updateSellerStatus(seller.id, nextStatus);
    if (res.success) {
      onShowToast(`Seller status changed to ${nextStatus.toUpperCase()}`);
      loadSellers();
    } else {
      onShowToast(res.error || 'Failed to update status');
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Banner Header */}
      <div className="bg-card rounded-3xl p-6 border border-border shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="text-[10px] uppercase font-bold tracking-wider text-primary bg-primary/8 px-2 py-0.5 rounded-md border border-primary/20">
              Merchant Management
            </span>
          </div>
          <h2 className="text-xl font-black text-foreground font-display tracking-tight flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" />
            <span>Manage Registered Sellers & Merchants</span>
          </h2>
          <p className="text-xs text-muted-foreground mt-1">
            Filter, edit, manage permissions, lock accounts, or review sales metrics across all retailer, wholesaler, and importer accounts.
          </p>
        </div>

        <Button
          type="button"
          onClick={loadSellers}
          disabled={loading}
          variant="secondary" className="self-start sm:self-auto"
        >
          <RefreshCw data-icon="inline-start" className={cn(loading ? 'animate-spin' : '')} />
          <span>Refresh Data</span>
        </Button>
      </div>

      {/* Top Stat Cards (Retailers, Wholesalers, Importers, Locked) */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {/* Card 1: All Sellers */}
        <button
          type="button"
          onClick={() => setActiveTab('all')}
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
            activeTab === 'all'
              ? 'bg-primary/6 border-primary shadow-2xs ring-2 ring-ring/20'
              : 'bg-card border-border hover:border-border'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-muted-foreground uppercase">All Sellers</span>
            <Users className="w-4 h-4 text-primary" />
          </div>
          <p className="text-2xl font-black text-foreground mt-2 font-mono">{stats.total}</p>
          <span className="text-[10px] text-muted-foreground font-medium">Total registered</span>
        </button>

        {/* Card 2: Retailers */}
        <button
          type="button"
          onClick={() => setActiveTab('Retailer')}
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
            activeTab === 'Retailer'
              ? 'bg-primary/6 border-primary shadow-2xs ring-2 ring-ring/20'
              : 'bg-card border-border hover:border-border'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-primary uppercase">Retailers</span>
            <Store className="w-4 h-4 text-primary" />
          </div>
          <p className="text-2xl font-black text-primary mt-2 font-mono">{stats.retailers}</p>
          <span className="text-[10px] text-primary font-medium">B2C Retail stores</span>
        </button>

        {/* Card 3: Wholesalers */}
        <button
          type="button"
          onClick={() => setActiveTab('Wholesaler')}
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
            activeTab === 'Wholesaler'
              ? 'bg-warning/6 border-warning shadow-2xs ring-2 ring-warning/20'
              : 'bg-card border-border hover:border-border'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-warning uppercase">Wholesalers</span>
            <BarChart2 className="w-4 h-4 text-warning" />
          </div>
          <p className="text-2xl font-black text-warning mt-2 font-mono">{stats.wholesalers}</p>
          <span className="text-[10px] text-warning font-medium">Bulk B2B merchants</span>
        </button>

        {/* Card 4: Importers */}
        <button
          type="button"
          onClick={() => setActiveTab('Importer')}
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer ${
            activeTab === 'Importer'
              ? 'bg-info/6 border-info shadow-2xs ring-2 ring-info/20'
              : 'bg-card border-border hover:border-border'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-info uppercase">Importers</span>
            <Globe className="w-4 h-4 text-info" />
          </div>
          <p className="text-2xl font-black text-info mt-2 font-mono">{stats.importers}</p>
          <span className="text-[10px] text-info font-medium">Direct factory source</span>
        </button>

        {/* Card 5: Locked / Suspended */}
        <button
          type="button"
          onClick={() => {
            setActiveTab('all');
            setStatusFilter('locked');
          }}
          className={`p-4 rounded-2xl border text-left transition-all cursor-pointer col-span-2 sm:col-span-1 ${
            statusFilter === 'locked'
              ? 'bg-destructive/6 border-destructive shadow-2xs ring-2 ring-destructive/20'
              : 'bg-card border-border hover:border-border'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-destructive uppercase">Locked</span>
            <Lock className="w-4 h-4 text-destructive" />
          </div>
          <p className="text-2xl font-black text-destructive mt-2 font-mono">{stats.lockedCount}</p>
          <span className="text-[10px] text-destructive font-medium">Restricted / Suspended</span>
        </button>
      </div>

      {/* Role-Based Navigation Tabs */}
      <div className="flex items-center gap-2 border-b border-border pb-2 overflow-x-auto">
        <Button
          type="button"
          onClick={() => {
            setActiveTab('all');
            setStatusFilter('all');
          }}
          variant={activeTab === 'all' && statusFilter !== 'locked' ? 'default' : 'secondary'}
        >
          <Users data-icon="inline-start" />
          <span>All Sellers</span>
          <span className="px-1.5 py-0.2 rounded-md bg-white/20 text-[10px]">{stats.total}</span>
        </Button>

        <Button
          type="button"
          onClick={() => setActiveTab('Retailer')}
          variant={activeTab === 'Retailer' ? 'default' : 'secondary'}
        >
          <Store data-icon="inline-start" />
          <span>Retailers</span>
          <span className="px-1.5 py-0.2 rounded-md bg-primary/20 text-[10px]">{stats.retailers}</span>
        </Button>

        <Button
          type="button"
          onClick={() => setActiveTab('Wholesaler')}
          variant={activeTab === 'Wholesaler' ? 'default' : 'secondary'}
        >
          <BarChart2 data-icon="inline-start" />
          <span>Wholesalers</span>
          <span className="px-1.5 py-0.2 rounded-md bg-warning/20 text-[10px]">{stats.wholesalers}</span>
        </Button>

        <Button
          type="button"
          onClick={() => setActiveTab('Importer')}
          variant={activeTab === 'Importer' ? 'default' : 'secondary'}
        >
          <Globe data-icon="inline-start" />
          <span>Importers</span>
          <span className="px-1.5 py-0.2 rounded-md bg-info/20 text-[10px]">{stats.importers}</span>
        </Button>
      </div>

      {/* Top Action Bar: Search ID/Name/Mobile, Filter by Date, Export CSV */}
      <div className="bg-card rounded-2xl p-4 border border-border shadow-2xs flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
        {/* Search Input: Search ID, Name, Mobile... */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search ID, Name, Mobile, Email..."
            className="pl-10"
          />
        </div>

        {/* Filter Controls & Export CSV Button */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 md:pb-0">
          {/* Status Filter */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-muted text-xs font-semibold shrink-0">
            <Filter className="w-3.5 h-3.5 text-muted-foreground" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-transparent font-bold text-foreground focus:outline-none cursor-pointer"
            >
              <option value="all">All Statuses</option>
              <option value="approved">Approved</option>
              <option value="pending">Pending</option>
              <option value="suspended">Suspended</option>
              <option value="rejected">Rejected</option>
              <option value="locked">Locked Only</option>
            </select>
          </div>

          {/* Filter by Date */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-muted text-xs font-semibold shrink-0">
            <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="bg-transparent font-bold text-foreground focus:outline-none cursor-pointer"
            >
              <option value="all">Filter by Date (All Time)</option>
              <option value="7days">Last 7 Days</option>
              <option value="30days">Last 30 Days</option>
              <option value="this_month">This Month</option>
            </select>
          </div>

          {/* Export CSV Button (Teal #008080) */}
          {canExport && (
            <Button
              type="button"
              onClick={handleExportCSV}
              title="Download CSV report of current filtered sellers"
            >
              <Download data-icon="inline-start" />
              <span>Export CSV</span>
            </Button>
          )}
        </div>
      </div>

      {/* Sellers Data Table */}
      <div className="bg-card rounded-3xl border border-border shadow-2xs">
        <div className="overflow-x-auto min-h-[380px] pb-24">
          <Table className="min-w-[900px]">
            <TableHeader>
              <TableRow>
                <TableHead>Merchant / Store</TableHead>
                <TableHead>Role / ID</TableHead>
                <TableHead>Contact Info</TableHead>
                <TableHead>Catalog & Sales</TableHead>
                <TableHead>Status & Security</TableHead>
                <TableHead className="text-right">3-Dot Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground whitespace-normal">
                    <RefreshCw className="w-6 h-6 animate-spin mx-auto text-primary mb-2" />
                    <span>Loading registered sellers...</span>
                  </TableCell>
                </TableRow>
              ) : filtered.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground whitespace-normal">
                    <Package className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
                    <span className="block font-bold text-foreground">No sellers found</span>
                    <span className="text-[11px]">Try adjusting your search query, role tab, or date filter.</span>
                  </TableCell>
                </TableRow>
              ) : (
                paginatedSellers.map((seller, index) => {
                  const bType = seller.business_type || (seller.shop_id?.startsWith('WHS') ? 'Wholesaler' : seller.shop_id?.startsWith('IMP') ? 'Importer' : 'Retailer');
                  const isMenuOpen = openMenuSellerId === seller.id;

                  return (
                    <TableRow key={seller.id}>
                      {/* Merchant / Store */}
                      <TableCell className="whitespace-normal">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-xl bg-primary/8 text-primary flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden border border-primary/20 shadow-2xs">
                            {seller.avatar && seller.avatar.trim() ? (
                              <img src={seller.avatar} alt="" className="w-full h-full object-cover" />
                            ) : (
                              seller.name.charAt(0)
                            )}
                          </div>
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-foreground text-sm">{seller.store_name || seller.name}</span>
                              {seller.is_locked && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9px] font-black bg-destructive/14 text-destructive border border-destructive/30">
                                  <Lock className="w-2.5 h-2.5" />
                                  LOCKED
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-muted-foreground flex items-center gap-1.5 mt-0.5">
                              <span>Owner: {seller.name}</span>
                              {seller.created_at && (
                                <>
                                  <span>•</span>
                                  <span className="text-muted-foreground">Joined {new Date(seller.created_at).toLocaleDateString()}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>
                      </TableCell>

                      {/* Role / Shop ID */}
                      <TableCell className="whitespace-normal">
                        <div className="space-y-1">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider ${
                              bType === 'Wholesaler'
                                ? 'bg-warning/14 text-warning border border-warning/30'
                                : bType === 'Importer'
                                ? 'bg-info/14 text-info border border-info/30'
                                : 'bg-primary/14 text-primary border border-primary/30'
                            }`}
                          >
                            {bType}
                          </span>
                          <div className="font-mono text-[11px] font-bold text-foreground">
                            {seller.shop_id || 'ID N/A'}
                          </div>
                        </div>
                      </TableCell>

                      {/* Contact Info (Email & Phone) */}
                      <TableCell className="whitespace-normal">
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-1.5 text-foreground font-mono text-[11px]">
                            <Mail className="w-3 h-3 text-muted-foreground" />
                            <span>{seller.email}</span>
                          </div>
                          <div className="flex items-center gap-1.5 text-muted-foreground text-[11px]">
                            <Phone className="w-3 h-3 text-muted-foreground" />
                            <span>{seller.phone || 'No phone recorded'}</span>
                          </div>
                        </div>
                      </TableCell>

                      {/* Catalog & Sales */}
                      <TableCell className="whitespace-normal">
                        <div>
                          <div className="font-bold text-foreground">৳{seller.totalSalesAmount.toLocaleString()}</div>
                          <div className="text-[11px] text-muted-foreground font-semibold">{seller.productCount} Listed Products</div>
                        </div>
                      </TableCell>

                      {/* Status & Security */}
                      <TableCell className="whitespace-normal">
                        <div className="space-y-1">
                          <span
                            className={`inline-block text-[10px] font-extrabold px-2.5 py-0.5 rounded-full ${
                              seller.seller_status === 'approved'
                                ? 'bg-success/8 text-success border border-success/30'
                                : seller.seller_status === 'pending'
                                ? 'bg-warning/8 text-warning border border-warning/30'
                                : 'bg-destructive/8 text-destructive border border-destructive/30'
                            }`}
                          >
                            {seller.seller_status.toUpperCase()}
                          </span>
                          {seller.is_locked ? (
                            <div className="text-[10px] text-destructive font-bold flex items-center gap-1">
                              <Lock className="w-3 h-3" />
                              <span>Access Blocked</span>
                            </div>
                          ) : (
                            <div className="text-[10px] text-success font-medium flex items-center gap-1">
                              <CheckCircle className="w-3 h-3" />
                              <span>Active Access</span>
                            </div>
                          )}
                          {(() => {
                            const cfStatus = seller.commission_free_status || getCommissionFreeStatus(seller);
                            if (!cfStatus.isActive || !cfStatus.endAt) return null;
                            const endDateStr = new Date(cfStatus.endAt).toLocaleDateString('en-GB', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                            });
                            return (
                              <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-primary/8 text-primary border border-primary/30 text-[10px] font-bold tabular-nums">
                                <Clock className="w-2.5 h-2.5 shrink-0" />
                                <span>
                                  0% Comm-Free • {cfStatus.remainingDays > 0 ? `${cfStatus.remainingDays}d left` : `${cfStatus.remainingHours}h left`} (Ends {endDateStr})
                                </span>
                              </div>
                            );
                          })()}
                        </div>
                      </TableCell>

                      {/* 3-Dot Actions Menu */}
                      <TableCell className="text-right whitespace-normal">
                        {canEdit || canDelete ? (
                          <div className="relative inline-block text-left seller-action-menu-container">
                            <Button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setOpenMenuSellerId(isMenuOpen ? null : seller.id);
                              }}
                              variant="ghost" size="icon" aria-label="Open Action Menu"
                              title="Open Action Menu"
                            >
                              <MoreVertical />
                            </Button>

                            {/* Dropdown Menu Popup with z-50 and smart placement */}
                            {isMenuOpen && (
                              <div
                                className={`absolute right-0 w-52 bg-card rounded-2xl shadow-2xl border border-border py-1.5 z-50 text-left animate-in fade-in zoom-in-95 duration-100 ${
                                  index >= paginatedSellers.length - 2 && paginatedSellers.length > 2
                                    ? 'bottom-full mb-1.5'
                                    : 'top-full mt-1.5'
                                }`}
                              >
                                {canEdit && (
                                  <>
                                    {/* Option A: Edit Profile */}
                                    <Button
                                      type="button"
                                      onClick={() => handleOpenEditModal(seller)}
                                      variant="ghost" className="w-full"
                                    >
                                      <Edit data-icon="inline-start" />
                                      <span>Edit Profile</span>
                                    </Button>

                                    {/* Option B: Lock / Unlock Account */}
                                    <Button
                                      type="button"
                                      onClick={() => handleToggleLock(seller)}
                                      variant="ghost" className="w-full"
                                    >
                                      {seller.is_locked ? (
                                        <>
                                          <Unlock className="w-3.5 h-3.5 text-success" />
                                          <span>Unlock Account</span>
                                        </>
                                      ) : (
                                        <>
                                          <Lock className="w-3.5 h-3.5 text-warning" />
                                          <span>Lock Account</span>
                                        </>
                                      )}
                                    </Button>

                                    {/* Quick Status Toggle: Approve / Suspend */}
                                    <Button
                                      type="button"
                                      onClick={() => handleToggleStatus(seller)}
                                      variant="ghost" className="w-full"
                                    >
                                      {seller.seller_status === 'approved' ? (
                                        <>
                                          <Ban className="w-3.5 h-3.5 text-destructive" />
                                          <span>Suspend Seller</span>
                                        </>
                                      ) : (
                                        <>
                                          <CheckCircle2 className="w-3.5 h-3.5 text-success" />
                                          <span>Approve Seller</span>
                                        </>
                                      )}
                                    </Button>
                                  </>
                                )}

                                {canEdit && canDelete && <div className="my-1 border-t border-border" />}

                                {/* Option C: Delete Account */}
                                {canDelete && (
                                  <Button
                                    type="button"
                                    onClick={() => handleOpenDeleteModal(seller)}
                                    variant="destructive" className="w-full"
                                  >
                                    <Trash2 data-icon="inline-start" />
                                    <span>Delete Account</span>
                                  </Button>
                                )}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px] text-muted-foreground font-medium">View Only</span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
        <PaginationControl
          page={sellersPagination.page}
          pageSize={sellersPagination.pageSize}
          totalItems={filtered.length}
          totalPages={sellersPagination.totalPages}
          itemLabel="sellers"
          className="rounded-b-3xl"
          onPageChange={sellersPagination.setPage}
          onPageSizeChange={sellersPagination.setPageSize}
        />
      </div>

      {/* ================= EDIT PROFILE MODAL (Admin Edit) ================= */}
      {editingSeller && (
        <Dialog open onOpenChange={(open) => !open && setEditingSeller(null)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="p-0 sm:max-w-2xl max-h-[90vh] flex flex-col overflow-hidden gap-0"
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-border flex items-center justify-between bg-muted shrink-0">
              <div className="flex items-center gap-2.5">
                <div className="p-2 rounded-xl bg-primary/10 text-primary">
                  <Edit className="w-5 h-5" />
                </div>
                <div>
                  <DialogTitle className="text-base font-black text-foreground font-display">
                    Edit Seller Profile (Admin Edit)
                  </DialogTitle>
                  <p className="text-[11px] text-muted-foreground">
                    Update store name, owner name, contact email/phone, and KYC present/permanent addresses.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                onClick={() => setEditingSeller(null)}
                variant="ghost" size="icon"
              >
                <X />
              </Button>
            </div>

            {/* Modal Body Form */}
            <form onSubmit={handleSaveEditProfile} className="p-6 overflow-y-auto space-y-4 flex-1 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* 1. Store / Shop Name */}
                <div>
                  <label className="block font-bold text-foreground mb-1">
                    Store / Shop Name <span className="text-destructive">*</span>
                  </label>
                  <Input
                    type="text"
                    required
                    value={editFormData.store_name}
                    onChange={(e) => setEditFormData({ ...editFormData, store_name: e.target.value })}
                    placeholder="Store / Shop Name"
                  />
                </div>

                {/* 2. Owner Full Name */}
                <div>
                  <label className="block font-bold text-foreground mb-1">
                    Owner Full Name <span className="text-destructive">*</span>
                  </label>
                  <Input
                    type="text"
                    required
                    value={editFormData.name}
                    onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })}
                    placeholder="Owner Full Name"
                  />
                </div>

                {/* 3. Email Address */}
                <div>
                  <label className="block font-bold text-foreground mb-1">
                    Email Address <span className="text-destructive">*</span>
                  </label>
                  <Input
                    type="email"
                    required
                    value={editFormData.email}
                    onChange={(e) => setEditFormData({ ...editFormData, email: e.target.value })}
                    placeholder="Email Address"
                    className="font-mono"
                  />
                </div>

                {/* 4. Mobile / Phone Number */}
                <div>
                  <label className="block font-bold text-foreground mb-1">Mobile / Phone Number</label>
                  <Input
                    type="text"
                    value={editFormData.phone}
                    onChange={(e) => setEditFormData({ ...editFormData, phone: e.target.value })}
                    placeholder="+8801712345678"
                    className="font-mono"
                  />
                </div>

                {/* 5. Present Address */}
                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-bold text-foreground">Present Address</label>
                    {editingSeller.kyc_data?.present_address ? (
                      <span className="text-[10px] font-bold text-primary bg-primary/8 px-2 py-0.5 rounded border border-primary/30">
                        Auto-synced from KYC
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium text-muted-foreground bg-muted px-2 py-0.5 rounded">
                        Not Submitted in KYC
                      </span>
                    )}
                  </div>
                  <Input
                    type="text"
                    value={editFormData.present_address}
                    onChange={(e) => setEditFormData({ ...editFormData, present_address: e.target.value })}
                    placeholder="House / Road / Ward / Thana / District (Blank if no KYC submitted)"
                  />
                </div>

                {/* 6. Permanent Address */}
                <div className="sm:col-span-2">
                  <div className="flex items-center justify-between mb-1">
                    <label className="font-bold text-foreground">Permanent Address</label>
                    {editingSeller.kyc_data?.permanent_address ? (
                      <span className="text-[10px] font-bold text-primary bg-primary/8 px-2 py-0.5 rounded border border-primary/30">
                        Auto-synced from KYC
                      </span>
                    ) : (
                      <span className="text-[10px] font-medium text-muted-foreground bg-muted px-2 py-0.5 rounded">
                        Not Submitted in KYC
                      </span>
                    )}
                  </div>
                  <Input
                    type="text"
                    value={editFormData.permanent_address}
                    onChange={(e) => setEditFormData({ ...editFormData, permanent_address: e.target.value })}
                    placeholder="Village / Post / Thana / District (Blank if no KYC submitted)"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="pt-4 border-t border-border flex items-center justify-end gap-3">
                <Button
                  type="button"
                  onClick={() => setEditingSeller(null)}
                  variant="ghost"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSavingEdit}
                  size="lg"
                >
                  {isSavingEdit ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Saving Changes...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle className="w-3.5 h-3.5" />
                      <span>Save Profile Changes</span>
                    </>
                  )}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}

      {/* ================= DELETE CONFIRMATION MODAL ================= */}
      {deletingSeller && (
        <Dialog open onOpenChange={(open) => !open && setDeletingSeller(null)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block sm:max-w-md p-6 space-y-4 max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <div className="w-12 h-12 rounded-2xl bg-destructive/8 text-destructive flex items-center justify-center mx-auto border border-destructive/20">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="text-center space-y-2">
              <DialogTitle className="text-base font-black text-foreground font-display">
                Permanently Delete Seller Account?
              </DialogTitle>
              <p className="text-xs text-muted-foreground leading-relaxed">
                You are about to delete <strong>"{deletingSeller.store_name || deletingSeller.name}"</strong> ({deletingSeller.email}).
                This will remove the seller from the database. The user will be unable to log in, but can re-register in the future using this email and phone.
              </p>
            </div>

            <div className="pt-2 flex items-center gap-3">
              <Button
                type="button"
                onClick={() => setDeletingSeller(null)}
                variant="secondary" size="lg" className="flex-1"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                variant="destructive" size="lg" className="flex-1"
              >
                {isDeleting ? 'Deleting...' : 'Delete Permanently'}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};
