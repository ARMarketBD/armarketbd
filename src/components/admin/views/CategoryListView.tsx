import React, { useState, useEffect } from 'react';
import {
  Layers,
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
} from 'lucide-react';
import { CategoryItem, categoryService } from '../../../services/categoryService';
import { PaginationControl } from '../../PaginationControl';
import { usePagination } from '../../../hooks/usePagination';
import { useAuth } from '../../../context/AuthContext';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { Dialog, DialogContent, DialogTitle } from '../../ui/dialog';

interface CategoryListViewProps {
  onNavigateToAdd: () => void;
  onNavigateToEdit: (categoryId: string) => void;
  onShowToast: (message: string) => void;
}

export const CategoryListView: React.FC<CategoryListViewProps> = ({
  onNavigateToAdd,
  onNavigateToEdit,
  onShowToast,
}) => {
  const { user } = useAuth();
  const canCreate = hasModuleActionPermission(user, 'category', 'create');
  const canEdit = hasModuleActionPermission(user, 'category', 'edit');
  const canDelete = hasModuleActionPermission(user, 'category', 'delete');
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive' | 'featured'>('all');
  const [deletingCategory, setDeletingCategory] = useState<CategoryItem | null>(null);

  const loadCategories = () => {
    setCategories(categoryService.getCategories());
  };

  useEffect(() => {
    loadCategories();
  }, []);

  const handleConfirmDelete = () => {
    if (!deletingCategory) return;
    const success = categoryService.deleteCategory(deletingCategory.id);
    if (success) {
      onShowToast(`Category "${deletingCategory.name}" removed successfully.`);
      loadCategories();
    } else {
      onShowToast('Failed to delete category.');
    }
    setDeletingCategory(null);
  };

  const handleToggleActive = (cat: CategoryItem) => {
    const updated = categoryService.updateCategory(cat.id, { is_active: !cat.is_active });
    if (updated) {
      onShowToast(`Category "${cat.name}" is now ${updated.is_active ? 'Active' : 'Inactive'}.`);
      loadCategories();
    }
  };

  const handleToggleFeatured = (cat: CategoryItem) => {
    const updated = categoryService.updateCategory(cat.id, { is_featured: !cat.is_featured });
    if (updated) {
      onShowToast(`Category "${cat.name}" ${updated.is_featured ? 'marked as Featured Hub' : 'removed from Featured'}.`);
      loadCategories();
    }
  };

  const filteredCategories = categories.filter((cat) => {
    const matchQuery =
      cat.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      cat.slug.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (cat.seo_keywords && cat.seo_keywords.toLowerCase().includes(searchQuery.toLowerCase()));

    if (statusFilter === 'active') return matchQuery && cat.is_active;
    if (statusFilter === 'inactive') return matchQuery && !cat.is_active;
    if (statusFilter === 'featured') return matchQuery && cat.is_featured;
    return matchQuery;
  });

  const categoryPagination = usePagination({
    totalItems: filteredCategories.length,
    resetKey: [searchQuery, statusFilter],
  });
  const paginatedCategories = categoryPagination.paginateItems(filteredCategories);

  return (
    <div className="space-y-6 animate-in fade-in duration-200 pb-16">
      {/* 1. Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-black uppercase tracking-wider bg-primary/10 text-primary border border-primary/20 mb-1.5">
            <Layers className="w-3.5 h-3.5" />
            <span>Marketplace Taxonomy</span>
          </div>
          <h1 className="text-2xl font-black text-foreground tracking-tight font-display">
            Category Management
          </h1>
          <p className="text-xs text-muted-foreground max-w-2xl mt-1">
            Manage global marketplace category taxonomy, storefront featured hubs, and AI-optimized SEO meta rules.
          </p>
        </div>

        {/* Add New Category Button */}
        <div className="flex items-center gap-2 self-start sm:self-auto">
          <Button
            type="button"
            onClick={loadCategories}
            variant="outline" size="icon-lg" aria-label="Refresh list"
            title="Refresh list"
          >
            <RotateCcw />
          </Button>

          {canCreate && (
            <Button
              type="button"
              onClick={onNavigateToAdd}
              size="lg"
            >
              <Plus data-icon="inline-start" />
              <span>Add New Category</span>
            </Button>
          )}
        </div>
      </div>

      {/* 2. Search & Filter Bar */}
      <div className="bg-card p-4 rounded-2xl border border-border shadow-2xs flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search category name, slug or keywords..."
            className="pl-10"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          {[
            { id: 'all', label: `All (${categories.length})` },
            { id: 'active', label: `Active (${categories.filter((c) => c.is_active).length})` },
            { id: 'featured', label: `Featured Hubs (${categories.filter((c) => c.is_featured).length})` },
            { id: 'inactive', label: `Inactive (${categories.filter((c) => !c.is_active).length})` },
          ].map((tab) => (
            <Button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id as any)}
              variant={statusFilter === tab.id ? 'default' : 'secondary'} size="sm"
            >
              {tab.label}
            </Button>
          ))}
        </div>
      </div>

      {/* 3. Dynamic Category Table */}
      <div className="bg-card rounded-2xl border border-border shadow-2xs overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>#</TableHead>
                <TableHead>Category & Slug</TableHead>
                <TableHead>Promo Banner</TableHead>
                <TableHead>Products</TableHead>
                <TableHead>Featured Hub</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>SEO Health</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredCategories.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground font-semibold whitespace-normal">
                    No categories found matching "{searchQuery}".
                  </TableCell>
                </TableRow>
              ) : (
                paginatedCategories.map((cat, idx) => (
                  <TableRow key={cat.id}>
                    <TableCell className="font-mono text-muted-foreground whitespace-normal">
                      {categoryPagination.startIndex + idx + 1}
                    </TableCell>

                    {/* Category Icon, Name & Slug */}
                    <TableCell className="whitespace-normal">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl overflow-hidden bg-muted border border-border flex items-center justify-center shrink-0">
                          {cat.logo_url?.trim() ? (
                            <img
                              src={cat.logo_url.trim()}
                              alt={cat.name}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Layers className="w-5 h-5 text-muted-foreground" />
                          )}
                        </div>
                        <div>
                          <span className="font-extrabold text-foreground text-xs block hover:text-primary cursor-pointer">
                            {cat.name}
                          </span>
                          <span className="text-[11px] font-mono text-muted-foreground">
                            /{cat.slug}
                          </span>
                        </div>
                      </div>
                    </TableCell>

                    {/* Promo Banner Preview */}
                    <TableCell className="whitespace-normal">
                      {cat.banner_url?.trim() ? (
                        <div className="w-20 h-8 rounded-lg overflow-hidden border border-border">
                          <img
                            src={cat.banner_url.trim()}
                            alt="Banner"
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ) : (
                        <span className="text-[10px] text-muted-foreground italic">No Banner</span>
                      )}
                    </TableCell>

                    {/* Product count */}
                    <TableCell className="font-bold text-foreground whitespace-normal">
                      {cat.itemCount.toLocaleString()} Items
                    </TableCell>

                    {/* Featured Hub Badge / Toggle */}
                    <TableCell className="whitespace-normal">
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => canEdit && handleToggleFeatured(cat)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black transition-colors ${
                          canEdit ? 'cursor-pointer' : 'cursor-default opacity-80'
                        } ${
                          cat.is_featured
                            ? 'bg-warning/14 text-warning border border-warning/30'
                            : 'bg-muted text-muted-foreground hover:bg-accent'
                        }`}
                        title={canEdit ? 'Click to toggle featured hub' : 'Featured Hub status'}
                      >
                        <Star className={`w-3 h-3 ${cat.is_featured ? 'fill-rating text-warning' : ''}`} />
                        <span>{cat.is_featured ? 'Featured Hub' : 'Standard'}</span>
                      </button>
                    </TableCell>

                    {/* Active Status Badge / Toggle */}
                    <TableCell className="whitespace-normal">
                      <button
                        type="button"
                        disabled={!canEdit}
                        onClick={() => canEdit && handleToggleActive(cat)}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-black transition-colors ${
                          canEdit ? 'cursor-pointer' : 'cursor-default opacity-80'
                        } ${
                          cat.is_active
                            ? 'bg-success/8 text-success border border-success/30'
                            : 'bg-destructive/8 text-destructive border border-destructive/30'
                        }`}
                        title={canEdit ? 'Click to toggle active status' : 'Category status'}
                      >
                        {cat.is_active ? (
                          <>
                            <CheckCircle2 className="w-3 h-3 text-success" />
                            <span>Active</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-3 h-3 text-destructive" />
                            <span>Inactive</span>
                          </>
                        )}
                      </button>
                    </TableCell>

                    {/* SEO Health Badge */}
                    <TableCell className="whitespace-normal">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-primary/8 text-primary border border-primary/30 text-[10px] font-bold">
                        <Sparkles className="w-3 h-3" />
                        <span>AI Meta Ready</span>
                      </span>
                    </TableCell>

                    {/* Actions: Edit & Delete */}
                    <TableCell className="text-right whitespace-normal">
                      <div className="flex items-center justify-end gap-1.5">
                        {/* Edit Button */}
                        {canEdit && (
                          <Button
                            type="button"
                            onClick={() => onNavigateToEdit(cat.id)}
                            variant="secondary" size="icon-sm" aria-label="Edit Category Details & SEO"
                            title="Edit Category Details & SEO"
                          >
                            <Edit2 />
                          </Button>
                        )}

                        {/* Delete Button */}
                        {canDelete && (
                          <Button
                            type="button"
                            onClick={() => setDeletingCategory(cat)}
                            variant="secondary" size="icon-sm" aria-label="Delete Category"
                            title="Delete Category"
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
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <PaginationControl
          page={categoryPagination.page}
          pageSize={categoryPagination.pageSize}
          totalItems={filteredCategories.length}
          totalPages={categoryPagination.totalPages}
          itemLabel="categories"
          onPageChange={categoryPagination.setPage}
          onPageSizeChange={categoryPagination.setPageSize}
        />
      </div>

      {/* 4. Delete Confirmation Modal */}
      {deletingCategory && (
        <Dialog open onOpenChange={(open) => !open && setDeletingCategory(null)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block sm:max-w-md p-6 space-y-4 max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <div className="w-12 h-12 rounded-2xl bg-destructive/8 text-destructive flex items-center justify-center border border-destructive/20">
              <AlertTriangle className="w-6 h-6" />
            </div>

            <div className="space-y-1">
              <DialogTitle className="text-base font-bold text-foreground">
                Delete Category: "{deletingCategory.name}"?
              </DialogTitle>
              <p className="text-xs text-muted-foreground leading-relaxed">
                Are you sure you want to delete this category? This will completely remove the category node from the marketplace taxonomy and URL index.
              </p>
            </div>

            <div className="p-3 bg-muted rounded-xl border border-border text-[11px] font-mono text-foreground space-y-1">
              <div>Slug: /{deletingCategory.slug}</div>
              <div>Products: {deletingCategory.itemCount} Items currently indexed</div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                onClick={() => setDeletingCategory(null)}
                variant="outline"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleConfirmDelete}
                variant="destructive"
              >
                Yes, Delete Category
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};
