import React, { useState, useEffect } from 'react';
import {
  Flame,
  Plus,
  Sparkles,
  Calendar,
  Clock,
  Edit2,
  Trash2,
  CheckCircle2,
  AlertCircle,
  Eye,
  ArrowRight,
  Hash,
  Tag,
  Sliders,
  Layers,
  Search,
} from 'lucide-react';
import {
  SpecialOfferItem,
  specialOfferService,
  OFFERS_UPDATED_EVENT,
} from '../../../services/specialOfferService';
import { SpecialOfferFormPage } from './SpecialOfferFormPage';
import { PaginationControl } from '../../PaginationControl';
import { usePagination } from '../../../hooks/usePagination';
import { useAuth } from '../../../context/AuthContext';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';

interface SpecialOffersViewProps {
  onShowToast: (msg: string) => void;
}

export const SpecialOffersView: React.FC<SpecialOffersViewProps> = ({
  onShowToast,
}) => {
  const { user } = useAuth();
  const canCreate = hasModuleActionPermission(user, 'special-offers', 'create');
  const canEdit = hasModuleActionPermission(user, 'special-offers', 'edit');
  const canDelete = hasModuleActionPermission(user, 'special-offers', 'delete');
  const [offers, setOffers] = useState<SpecialOfferItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  
  // View mode navigation for dedicated page (Requirement #2)
  const [viewMode, setViewMode] = useState<'list' | 'create' | 'edit'>(() => {
    if (typeof window !== 'undefined') {
      const path = window.location.pathname;
      if (path.includes('/special-offers/create')) return 'create';
      if (path.includes('/special-offers/edit/')) return 'edit';
    }
    return 'list';
  });

  const [editingOfferId, setEditingOfferId] = useState<string | null>(() => {
    if (typeof window !== 'undefined') {
      const match = window.location.pathname.match(/\/special-offers\/edit\/(.+)/);
      if (match) return match[1];
    }
    return null;
  });

  // Load offers from service and subscribe to live sync events
  const loadOffers = () => {
    setOffers(specialOfferService.getOffers());
  };

  useEffect(() => {
    loadOffers();

    const handleUpdate = () => {
      loadOffers();
    };

    window.addEventListener(OFFERS_UPDATED_EVENT, handleUpdate);
    window.addEventListener('storage', handleUpdate);

    return () => {
      window.removeEventListener(OFFERS_UPDATED_EVENT, handleUpdate);
      window.removeEventListener('storage', handleUpdate);
    };
  }, []);

  const handleNavigateToCreate = () => {
    setViewMode('create');
    setEditingOfferId(null);
    try {
      window.history.pushState({}, '', '/admin/special-offers/create');
    } catch (_) {}
  };

  const handleNavigateToEdit = (offerId: string) => {
    setViewMode('edit');
    setEditingOfferId(offerId);
    try {
      window.history.pushState({}, '', `/admin/special-offers/edit/${offerId}`);
    } catch (_) {}
  };

  const handleBackToList = () => {
    setViewMode('list');
    setEditingOfferId(null);
    try {
      window.history.pushState({}, '', '/admin/special-offers');
    } catch (_) {}
    loadOffers();
  };

  const handleDeleteOffer = (offer: SpecialOfferItem) => {
    if (
      window.confirm(
        `Are you sure you want to delete the offer campaign "${offer.campaignName}"? It will be immediately removed from the homepage.`
      )
    ) {
      specialOfferService.deleteOffer(offer.id);
      onShowToast(`Special offer "${offer.campaignName}" removed from homepage.`);
      loadOffers();
    }
  };

  const handleToggleStatus = (offer: SpecialOfferItem) => {
    try {
      const updated = specialOfferService.toggleOfferStatus(offer.id);
      onShowToast(
        `Offer status changed to ${updated.status?.toUpperCase() || 'UPDATED'}`
      );
      loadOffers();
    } catch (e: any) {
      onShowToast(e.message || 'Error updating status');
    }
  };

  // Dedicated Page for Creating Special Offer (Requirement #2)
  if (viewMode === 'create') {
    return (
      <SpecialOfferFormPage
        initialOfferId={null}
        onBack={handleBackToList}
        onShowToast={onShowToast}
      />
    );
  }

  // Dedicated Page for Editing Special Offer (Requirement #2)
  if (viewMode === 'edit') {
    return (
      <SpecialOfferFormPage
        initialOfferId={editingOfferId}
        onBack={handleBackToList}
        onShowToast={onShowToast}
      />
    );
  }

  // Filter offers by search query
  const filteredOffers = offers.filter((o) => {
    const q = searchQuery.toLowerCase();
    return (
      o.campaignName.toLowerCase().includes(q) ||
      o.badgeText.toLowerCase().includes(q) ||
      (o.description && o.description.toLowerCase().includes(q))
    );
  });

  // Calculate metrics
  const activeCount = offers.filter((o) => o.status === 'active').length;
  const scheduledCount = offers.filter((o) => o.status === 'scheduled').length;
  const expiredCount = offers.filter((o) => o.status === 'expired').length;

  const offersPagination = usePagination({
    totalItems: filteredOffers.length,
    resetKey: [searchQuery],
  });
  const paginatedOffers = offersPagination.paginateItems(filteredOffers);

  return (
    <div className="space-y-6">
      {/* 1. Header Banner & Dedicated Action Button */}
      <div className="bg-card rounded-2xl sm:rounded-3xl p-5 sm:p-7 border border-border shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1.5 max-w-2xl">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black bg-success/8 text-primary border border-success/30">
            <Flame className="w-3.5 h-3.5 text-destructive fill-destructive" />
            <span>Homepage Flash Promotions & Deals</span>
          </div>
          <h1 className="text-xl sm:text-2xl font-black text-foreground tracking-tight font-display">
            Special Offers & Flash Sales
          </h1>
          <p className="text-xs sm:text-sm text-muted-foreground font-medium leading-relaxed">
            Manage promotional banner creatives, campaign badge colors, sort orders, and discount schedules.
            All changes sync instantly to the homepage carousel without page reloads.
          </p>
        </div>

        {/* Primary "+ Add Special Offer" Button - Opens Dedicated Page (Requirement #2) */}
        {canCreate && (
          <div className="shrink-0 flex items-center gap-3">
            <Button
              type="button"
              onClick={handleNavigateToCreate}
              size="lg" className="w-full sm:w-auto group"
            >
              <Plus data-icon="inline-start" className="group-hover:rotate-90 transition-transform" />
              <span>Add Special Offer</span>
            </Button>
          </div>
        )}
      </div>

      {/* 2. Ultra-Slim Resolution Guide Banner (Requirement #3) */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-primary/8 via-success/8 to-primary/8 border border-primary/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
        <div className="flex items-start gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-primary text-primary-foreground flex items-center justify-center shrink-0 shadow-2xs">
            <Sparkles className="w-4 h-4 text-primary-foreground/80" />
          </div>
          <div>
            <h3 className="text-xs sm:text-sm font-black text-foreground">
              Creative Banner Asset Specifications
            </h3>
            <p className="text-xs font-bold text-primary">
              Recommended Resolution: Ultra-Slim Special Offer Banner: 1200 × 300 px or 1000 × 250 px (Aspect Ratio 4:1 - Extra Slim)
            </p>
          </div>
        </div>

        <div className="shrink-0 flex items-center gap-1.5 text-xs font-bold text-success bg-card/80 px-3 py-1.5 rounded-xl border border-success/30">
          <span className="w-2 h-2 rounded-full bg-success animate-pulse" />
          <span>Live Homepage Sync Active</span>
        </div>
      </div>

      {/* 3. Metrics Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-card p-4 rounded-2xl border border-border shadow-2xs">
          <span className="text-[11px] font-bold text-muted-foreground block">Total Campaigns</span>
          <span className="text-2xl font-black text-foreground font-mono">{offers.length}</span>
        </div>
        <div className="bg-card p-4 rounded-2xl border border-success/30 bg-success/4 shadow-2xs">
          <span className="text-[11px] font-bold text-success block">Live Active on Home</span>
          <span className="text-2xl font-black text-primary font-mono">{activeCount}</span>
        </div>
        <div className="bg-card p-4 rounded-2xl border border-info/30 bg-info/4 shadow-2xs">
          <span className="text-[11px] font-bold text-info block">Scheduled Upcoming</span>
          <span className="text-2xl font-black text-info font-mono">{scheduledCount}</span>
        </div>
        <div className="bg-card p-4 rounded-2xl border border-border shadow-2xs">
          <span className="text-[11px] font-bold text-muted-foreground block">Expired / Inactive</span>
          <span className="text-2xl font-black text-muted-foreground font-mono">{expiredCount}</span>
        </div>
      </div>

      {/* 4. Search and Toolbar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search campaigns, badges..."
            className="pl-9"
          />
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
        </div>

        <span className="text-xs text-muted-foreground font-medium">
          Showing {filteredOffers.length} of {offers.length} special offers
        </span>
      </div>

      {/* 5. Offers List Cards Grid */}
      {filteredOffers.length === 0 ? (
        <div className="bg-card rounded-3xl p-12 text-center border border-dashed border-border space-y-3">
          <div className="w-14 h-14 rounded-2xl bg-primary/8 text-primary flex items-center justify-center mx-auto shadow-2xs">
            <Flame className="w-7 h-7 text-primary" />
          </div>
          <h3 className="text-base font-black text-foreground">No Special Offer Campaigns Found</h3>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            {searchQuery
              ? 'No offers match your search filter. Try clearing the search query.'
              : 'There are currently no promotional banners. Click "Add Special Offer" to create your first homepage banner campaign.'}
          </p>
          {canCreate && (
            <Button
              type="button"
              onClick={handleNavigateToCreate}
              size="lg"
            >
              <Plus data-icon="inline-start" />
              <span>Add Special Offer</span>
            </Button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {paginatedOffers.map((offer) => {
            const isActive = offer.status === 'active';
            const isPaused = offer.status === 'paused';
            const isScheduled = offer.status === 'scheduled';
            const isExpired = offer.status === 'expired';

            return (
              <div
                key={offer.id}
                className="bg-card rounded-2xl sm:rounded-3xl border border-border hover:border-primary/30 shadow-xs hover:shadow-md transition-all flex flex-col justify-between overflow-hidden group"
              >
                {/* Banner Thumbnail (4:1 Ultra-Slim Aspect Ratio) & Badge Overlay */}
                <div className="relative h-32 sm:h-36 w-full bg-black border-b border-border overflow-hidden">
                  {offer.bannerImage?.trim() ? (
                    <img
                      src={offer.bannerImage.trim()}
                      alt={offer.campaignName}
                      className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-500"
                    />
                  ) : (
                    <div className="w-full h-full bg-gradient-to-br from-brand via-brand-accent to-brand" />
                  )}

                  {/* Badge Text with Custom Badge Color */}
                  <div
                    className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider text-background shadow-md flex items-center gap-1"
                    style={{ backgroundColor: offer.badgeColor || '#0f766e' }}
                  >
                    <Tag className="w-2.5 h-2.5" />
                    <span>{offer.badgeText || 'SPECIAL OFFER'}</span>
                  </div>

                  {/* Status Pill */}
                  <div className="absolute top-2.5 right-2.5">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                        isActive
                          ? 'bg-success text-success-foreground shadow-xs'
                          : isPaused
                          ? 'bg-warning text-warning-foreground shadow-xs'
                          : isScheduled
                          ? 'bg-info text-info-foreground shadow-xs'
                          : 'bg-destructive text-destructive-foreground shadow-xs'
                      }`}
                    >
                      {offer.status || 'Active'}
                    </span>
                  </div>

                  {/* Clean Position Floating Chip */}
                  <div className="absolute bottom-2.5 left-2.5">
                    <span className="px-2 py-0.5 rounded-md bg-black/70 backdrop-blur-xs text-[10px] text-white font-bold uppercase tracking-wider">
                      Position #{offer.sortOrder ?? 0}
                    </span>
                  </div>
                </div>

                {/* Card Content Body */}
                <div className="p-4 flex-1 flex flex-col justify-between space-y-2.5">
                  <div>
                    <h3 className="text-sm font-black text-foreground tracking-tight line-clamp-1">
                      {offer.campaignName}
                    </h3>
                    <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed font-medium mt-1">
                      {offer.description || 'Exclusive promotional flash deal with verified seller discounts.'}
                    </p>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-border text-[11px] text-muted-foreground">
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-muted-foreground" />
                        <span>Schedule:</span>
                      </span>
                      <span className="font-semibold text-foreground">
                        {offer.startDate} ~ {offer.expiryDate}
                      </span>
                    </div>

                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1">
                        <ArrowRight className="w-3.5 h-3.5 text-muted-foreground" />
                        <span>CTA Button:</span>
                      </span>
                      <span className="font-bold text-primary bg-primary/8 px-2 py-0.5 rounded-md">
                        {offer.ctaText || 'Shop Now'} →
                      </span>
                    </div>
                  </div>

                  {/* Card Actions Footer */}
                  <div className="pt-2.5 border-t border-border flex items-center justify-between gap-2">
                    {canEdit ? (
                      <Button
                        type="button"
                        onClick={() => handleToggleStatus(offer)}
                        variant="secondary" size="sm"
                      >
                        {isActive ? 'Pause Campaign' : 'Activate Live'}
                      </Button>
                    ) : (
                      <span className="text-[11px] font-semibold text-muted-foreground">View Only</span>
                    )}

                    <div className="flex items-center gap-1.5">
                      {canEdit && (
                        <Button
                          type="button"
                          onClick={() => handleNavigateToEdit(offer.id)}
                          variant="ghost" size="icon" aria-label="Edit Special Offer (Opens Dedicated Page)"
                          title="Edit Special Offer (Opens Dedicated Page)"
                        >
                          <Edit2 />
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          type="button"
                          onClick={() => handleDeleteOffer(offer)}
                          variant="ghost" size="icon" aria-label="Delete Offer"
                          title="Delete Offer"
                        >
                          <Trash2 />
                        </Button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
          </div>
          <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-xs">
            <PaginationControl
              page={offersPagination.page}
              pageSize={offersPagination.pageSize}
              totalItems={filteredOffers.length}
              totalPages={offersPagination.totalPages}
              itemLabel="special offers"
              onPageChange={offersPagination.setPage}
              onPageSizeChange={offersPagination.setPageSize}
            />
          </div>
        </div>
      )}
    </div>
  );
};
