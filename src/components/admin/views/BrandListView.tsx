import React, { useState, useEffect } from 'react';
import {
  Tag,
  Plus,
  Search,
  Edit2,
  Trash2,
  CheckCircle2,
  XCircle,
  Sparkles,
  ExternalLink,
  RotateCcw,
  AlertTriangle,
  X,
  Eye,
  Filter,
  Star,
  Globe,
  Package,
  Layers,
  ArrowRight,
  ShieldCheck,
} from 'lucide-react';
import { BrandItem, brandService } from '../../../services/brandService';
import { PaginationControl } from '../../PaginationControl';
import { usePagination } from '../../../hooks/usePagination';
import { useAuth } from '../../../context/AuthContext';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { Dialog, DialogContent, DialogTitle } from '../../ui/dialog';

interface BrandListViewProps {
  onNavigateToAdd: () => void;
  onNavigateToEdit: (brandId: string) => void;
  onShowToast: (message: string) => void;
}

export const BrandListView: React.FC<BrandListViewProps> = ({
  onNavigateToAdd,
  onNavigateToEdit,
  onShowToast,
}) => {
  const { user } = useAuth();
  const canCreate = hasModuleActionPermission(user, 'brand', 'create');
  const canEdit = hasModuleActionPermission(user, 'brand', 'edit');
  const canDelete = hasModuleActionPermission(user, 'brand', 'delete');
  const [brands, setBrands] = useState<BrandItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'featured'>('all');
  const [deletingBrand, setDeletingBrand] = useState<BrandItem | null>(null);

  const loadBrands = () => {
    setBrands(brandService.getBrands());
  };

  useEffect(() => {
    loadBrands();
  }, []);

  const handleConfirmDelete = () => {
    if (!deletingBrand) return;
    const success = brandService.deleteBrand(deletingBrand.id);
    if (success) {
      onShowToast(`Brand "${deletingBrand.name}" deleted successfully.`);
      loadBrands();
    } else {
      onShowToast('Failed to delete brand.');
    }
    setDeletingBrand(null);
  };

  const handleToggleActive = (brand: BrandItem) => {
    const updated = brandService.updateBrand(brand.id, { is_active: !brand.is_active });
    if (updated) {
      onShowToast(`Brand "${brand.name}" is now ${updated.is_active ? 'Active' : 'Inactive'}.`);
      loadBrands();
    }
  };

  const handleToggleFeatured = (brand: BrandItem) => {
    const updated = brandService.updateBrand(brand.id, { is_featured: !brand.is_featured });
    if (updated) {
      onShowToast(
        `Brand "${brand.name}" ${updated.is_featured ? 'marked as Featured Brand' : 'removed from Featured'}.`
      );
      loadBrands();
    }
  };

  const filteredBrands = brands.filter((brand) => {
    const q = searchQuery.toLowerCase().trim();
    const matchQuery =
      !q ||
      brand.name.toLowerCase().includes(q) ||
      brand.slug.toLowerCase().includes(q) ||
      (brand.category && brand.category.toLowerCase().includes(q)) ||
      (brand.origin && brand.origin.toLowerCase().includes(q)) ||
      (brand.seo_keywords && brand.seo_keywords.toLowerCase().includes(q));

    if (statusFilter === 'active') return matchQuery && brand.is_active;
    if (statusFilter === 'inactive') return matchQuery && !brand.is_active;
    if (statusFilter === 'featured') return matchQuery && brand.is_featured;
    return matchQuery;
  });

  // Calculate live statistics
  const totalCount = brands.length;
  const activeCount = brands.filter((b) => b.is_active).length;
  const featuredCount = brands.filter((b) => b.is_featured).length;
  const totalProducts = brands.reduce((sum, b) => sum + (b.productsCount || 0), 0);

  const brandsPagination = usePagination({
    totalItems: filteredBrands.length,
    resetKey: [searchQuery, statusFilter],
  });
  const paginatedBrands = brandsPagination.paginateItems(filteredBrands);

  return (
    <div className="space-y-6 animate-in fade-in duration-200 pb-16">
      {/* 1. Top Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-primary/10 text-primary border border-primary/20 mb-1.5">
            <Tag className="w-3.5 h-3.5" />
            <span>Brand Settings & Registry</span>
          </div>
          <h1 className="text-2xl font-black text-foreground tracking-tight font-display">
            Brand Management
          </h1>
          <p className="text-xs text-muted-foreground max-w-2xl mt-1">
            Manage official marketplace global brands, manufacturer identities, verified storefront slugs, and market-researched SEO metadata.
          </p>
        </div>

        {canCreate && (
          <Button
            onClick={onNavigateToAdd}
            size="lg"
          >
            <Plus data-icon="inline-start" />
            <span>Add New Brand</span>
          </Button>
        )}
      </div>

      {/* 2. Quick Metrics Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
        <div className="p-4 bg-card rounded-2xl border border-border shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-muted-foreground">Total Brands</p>
            <p className="text-2xl font-black text-foreground mt-0.5">{totalCount}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-muted flex items-center justify-center text-muted-foreground">
            <Tag className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 bg-card rounded-2xl border border-border shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-success">Active Brands</p>
            <p className="text-2xl font-black text-success mt-0.5">{activeCount}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-success/8 flex items-center justify-center text-success">
            <CheckCircle2 className="w-5 h-5" />
          </div>
        </div>

        <div className="p-4 bg-card rounded-2xl border border-border shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-warning">Featured Brands</p>
            <p className="text-2xl font-black text-warning mt-0.5">{featuredCount}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-warning/8 flex items-center justify-center text-warning">
            <Star className="w-5 h-5 fill-rating text-warning" />
          </div>
        </div>

        <div className="p-4 bg-card rounded-2xl border border-border shadow-xs flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold text-primary">Linked Catalog</p>
            <p className="text-2xl font-black text-primary mt-0.5">{totalProducts}</p>
          </div>
          <div className="w-10 h-10 rounded-xl bg-primary/8 flex items-center justify-center text-primary">
            <Package className="w-5 h-5" />
          </div>
        </div>
      </div>

      {/* 3. Search & Filter Bar */}
      <div className="p-4 bg-card rounded-2xl border border-border shadow-xs flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        {/* Search */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
          <Input
            type="text"
            placeholder="Search brands by name, slug, category, origin or keyword..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-10 pr-9"
          />
          {searchQuery && (
            <Button
              onClick={() => setSearchQuery('')}
              variant="ghost" size="icon" className="absolute right-3 top-1/2 -translate-y-1/2"
            >
              <X />
            </Button>
          )}
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
          <Button
            onClick={() => setStatusFilter('all')}
            variant={statusFilter === 'all' ? 'default' : 'secondary'} size="sm"
          >
            All ({brands.length})
          </Button>
          <Button
            onClick={() => setStatusFilter('active')}
            variant={statusFilter === 'active' ? 'default' : 'secondary'} size="sm"
          >
            Active ({activeCount})
          </Button>
          <Button
            onClick={() => setStatusFilter('featured')}
            variant={statusFilter === 'featured' ? 'default' : 'secondary'} size="sm"
          >
            Featured ({featuredCount})
          </Button>
          <Button
            onClick={() => setStatusFilter('inactive')}
            variant={statusFilter === 'inactive' ? 'destructive' : 'secondary'} size="sm"
          >
            Inactive ({brands.length - activeCount})
          </Button>
        </div>
      </div>

      {/* 4. Brands Table */}
      <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
        {filteredBrands.length === 0 ? (
          <div className="p-12 text-center">
            <div className="w-16 h-16 rounded-2xl bg-primary/8 text-primary flex items-center justify-center mx-auto mb-4 border border-primary/20">
              <Tag className="w-8 h-8" />
            </div>
            <h3 className="text-base font-bold text-foreground">No brands found</h3>
            <p className="text-xs text-muted-foreground max-w-sm mx-auto mt-1 mb-5">
              {searchQuery
                ? `No brands matched your search "${searchQuery}". Try a different keyword.`
                : 'No brands currently registered in the database. Add your first official brand.'}
            </p>
            {searchQuery ? (
              <Button
                onClick={() => setSearchQuery('')}
                variant="secondary"
              >
                Clear Search
              </Button>
            ) : canCreate ? (
              <Button
                onClick={onNavigateToAdd}
                size="lg"
              >
                + Register First Brand
              </Button>
            ) : null}
          </div>
        ) : (
          <>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Brand Identity</TableHead>
                  <TableHead>Slug & URL</TableHead>
                  <TableHead>Category & Origin</TableHead>
                  <TableHead className="text-center">Products</TableHead>
                  <TableHead className="text-center">Featured</TableHead>
                  <TableHead className="text-center">Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedBrands.map((brand) => (
                  <TableRow key={brand.id} className="group">
                    {/* Brand Identity: Logo + Name */}
                    <TableCell className="whitespace-normal">
                      <div className="flex items-center gap-3">
                        <div className="w-11 h-11 rounded-xl bg-muted border border-border overflow-hidden flex items-center justify-center shrink-0 p-0.5 shadow-2xs group-hover:border-primary/30 transition-all">
                          {brand.logo_url?.trim() ? (
                            <img
                              src={brand.logo_url.trim()}
                              alt={brand.name}
                              className="w-full h-full object-cover rounded-lg"
                              onError={(e) => {
                                (e.currentTarget as HTMLElement).style.display = 'none';
                              }}
                            />
                          ) : (
                            <div className="w-full h-full flex items-center justify-center bg-primary/8 text-primary font-black text-sm rounded-lg">
                              {brand.name.substring(0, 2).toUpperCase()}
                            </div>
                          )}
                        </div>

                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="font-bold text-foreground text-sm group-hover:text-primary transition-colors">
                              {brand.name}
                            </span>
                            {brand.wordmark && (
                              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-semibold border border-border">
                                {brand.wordmark}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-1 max-w-xs">
                            {brand.description || `Official ${brand.name} brand catalog`}
                          </p>
                        </div>
                      </div>
                    </TableCell>

                    {/* Slug & URL */}
                    <TableCell className="whitespace-normal">
                      <div className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground bg-muted px-2 py-1 rounded-md border border-border">
                        <span>/brand/{brand.slug}</span>
                      </div>
                      {brand.seo_title && (
                        <p className="text-[10px] text-muted-foreground mt-1 line-clamp-1 max-w-[200px]" title={brand.seo_title}>
                          SEO: {brand.seo_title}
                        </p>
                      )}
                    </TableCell>

                    {/* Category & Origin */}
                    <TableCell className="whitespace-normal">
                      <div className="space-y-1">
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-primary/8 text-primary border border-primary/30">
                          <Layers className="w-2.5 h-2.5 text-primary" />
                          <span>{brand.category || 'General'}</span>
                        </span>
                        {brand.origin && (
                          <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                            <Globe className="w-3 h-3 text-muted-foreground" />
                            <span>{brand.origin}</span>
                          </div>
                        )}
                      </div>
                    </TableCell>

                    {/* Catalog Products */}
                    <TableCell className="text-center whitespace-normal">
                      <span className="inline-block px-2.5 py-1 rounded-full text-[11px] font-bold bg-muted text-foreground">
                        {brand.productsCount || 0}
                      </span>
                    </TableCell>

                    {/* Featured Star Toggle */}
                    <TableCell className="text-center whitespace-normal">
                      <button
                        disabled={!canEdit}
                        onClick={() => canEdit && handleToggleFeatured(brand)}
                        title={canEdit ? (brand.is_featured ? 'Remove from Featured' : 'Mark as Featured') : 'Featured status'}
                        className={`p-1.5 rounded-lg transition-all ${
                          canEdit ? 'cursor-pointer' : 'cursor-default opacity-80'
                        } ${
                          brand.is_featured
                            ? 'text-warning bg-warning/8 hover:bg-warning/14'
                            : 'text-muted-foreground hover:text-muted-foreground hover:bg-muted'
                        }`}
                      >
                        <Star className={`w-4 h-4 ${brand.is_featured ? 'fill-rating' : ''}`} />
                      </button>
                    </TableCell>

                    {/* Active/Inactive Status Toggle */}
                    <TableCell className="text-center whitespace-normal">
                      <button
                        disabled={!canEdit}
                        onClick={() => canEdit && handleToggleActive(brand)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold transition-all ${
                          canEdit ? 'cursor-pointer' : 'cursor-default opacity-80'
                        } ${
                          brand.is_active
                            ? 'bg-success/8 text-success border border-success/30 hover:bg-success/14'
                            : 'bg-muted text-muted-foreground border border-border hover:bg-accent'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            brand.is_active ? 'bg-success animate-pulse' : 'bg-muted-foreground/60'
                          }`}
                        />
                        <span>{brand.is_active ? 'Active' : 'Inactive'}</span>
                      </button>
                    </TableCell>

                    {/* Actions: Edit & Delete */}
                    <TableCell className="text-right whitespace-normal">
                      <div className="flex items-center justify-end gap-1.5">
                        {canEdit && (
                          <Button
                            onClick={() => onNavigateToEdit(brand.id)}
                            variant="ghost" size="icon-sm" aria-label="Edit Brand"
                            title="Edit Brand"
                          >
                            <Edit2 />
                          </Button>
                        )}
                        {canDelete && (
                          <Button
                            onClick={() => setDeletingBrand(brand)}
                            variant="ghost" size="icon-sm" aria-label="Delete Brand"
                            title="Delete Brand"
                          >
                            <Trash2 />
                          </Button>
                        )}
                        {!canEdit && !canDelete && (
                          <span className="text-[11px] text-muted-foreground font-medium">View Only</span>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <PaginationControl
            page={brandsPagination.page}
            pageSize={brandsPagination.pageSize}
            totalItems={filteredBrands.length}
            totalPages={brandsPagination.totalPages}
            itemLabel="brands"
            onPageChange={brandsPagination.setPage}
            onPageSizeChange={brandsPagination.setPageSize}
          />
          </>
        )}
      </div>

      {/* 5. Delete Confirmation Modal */}
      {deletingBrand && (
        <Dialog open onOpenChange={(open) => !open && setDeletingBrand(null)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block sm:max-w-md p-6 max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <div className="flex items-center gap-3 text-destructive mb-3">
              <div className="w-10 h-10 rounded-xl bg-destructive/8 flex items-center justify-center border border-destructive/20">
                <AlertTriangle className="w-5 h-5 text-destructive" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold text-foreground">Delete Brand</DialogTitle>
                <p className="text-xs text-muted-foreground">Irreversible Action</p>
              </div>
            </div>

            <p className="text-xs text-muted-foreground mb-4 leading-relaxed">
              Are you sure you want to permanently delete the brand{' '}
              <strong className="text-foreground font-bold">"{deletingBrand.name}"</strong> (slug:{' '}
              <code className="text-primary font-mono">{deletingBrand.slug}</code>)? Any products linked to this brand will lose their brand attribution.
            </p>

            <div className="flex items-center justify-end gap-2.5">
              <Button
                onClick={() => setDeletingBrand(null)}
                variant="secondary"
              >
                Cancel
              </Button>
              <Button
                onClick={handleConfirmDelete}
                variant="destructive"
              >
                Yes, Delete Brand
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};
