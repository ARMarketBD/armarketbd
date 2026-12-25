import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FileText,
  Plus,
  Pencil,
  Trash2,
  Eye,
  EyeOff,
  Search,
  ImagePlus,
  Loader2,
  ArrowLeft,
  Save,
  X,
  FolderPlus,
  Globe,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { blogService } from '../../../services/blogService';
import { isSupportedImageFile, uploadOptimizedImage } from '../../../services/imageUploadService';
import { BlogCategory, BlogFormPayload, BlogPost, BlogStatus } from '../../../types/blog';
import { formatBlogDate, slugifyBlogTitle } from '../../../utils/seo';
import { OptimizedImage } from '../../OptimizedImage';
import { BlogRichTextEditor } from '../BlogRichTextEditor';
import { usePagination } from '../../../hooks/usePagination';
import { PaginationControl } from '../../PaginationControl';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';
import { Button } from '../../ui/button';
import { Input } from '../../ui/input';
import { Textarea } from '../../ui/textarea';
import { NativeSelect, NativeSelectOption } from '../../ui/native-select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { Dialog, DialogContent, DialogTitle } from '../../ui/dialog';

interface BlogManagementViewProps {
  onShowToast: (msg: string) => void;
}

const createInitialFormState = (authorName: string, defaultCat?: BlogCategory): BlogFormPayload => ({
  title: '',
  slug: '',
  short_description: '',
  content_html: '',
  featured_image: '',
  category_id: defaultCat?.id || '',
  category_name: defaultCat?.name || '',
  author_name: authorName || 'AR Market Editorial',
  status: 'published',
  seo_title: '',
  meta_description: '',
});

export const BlogManagementView: React.FC<BlogManagementViewProps> = ({ onShowToast }) => {
  const { user } = useAuth();
  const canCreate = hasModuleActionPermission(user, 'blog-management', 'create');
  const canEdit = hasModuleActionPermission(user, 'blog-management', 'edit');
  const canDelete = hasModuleActionPermission(user, 'blog-management', 'delete');
  const defaultAuthor = user?.name || 'AR Market Editorial';

  const [blogs, setBlogs] = useState<BlogPost[]>([]);
  const [categories, setCategories] = useState<BlogCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'unpublished'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  // View mode: list | form
  const [mode, setMode] = useState<'list' | 'form'>('list');
  const [editingBlogId, setEditingBlogId] = useState<string | null>(null);
  const [formState, setFormState] = useState<BlogFormPayload>(() =>
    createInitialFormState(defaultAuthor)
  );
  const [slugManuallyEdited, setSlugManuallyEdited] = useState(false);
  const [saving, setSaving] = useState(false);

  // Featured Image upload
  const featuredFileRef = useRef<HTMLInputElement>(null);
  const [uploadingCover, setUploadingCover] = useState(false);

  // Inline new category creation
  const [showAddCategory, setShowAddCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [creatingCategory, setCreatingCategory] = useState(false);

  // Delete confirmation modal
  const [blogToDelete, setBlogToDelete] = useState<BlogPost | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Status toggling state
  const [togglingStatusId, setTogglingStatusId] = useState<string | null>(null);

  const loadBlogs = useCallback(async () => {
    setLoading(true);
    try {
      const data = await blogService.adminGetBlogs();
      setBlogs(data.blogs);
      setCategories(data.categories);
    } catch (err: any) {
      onShowToast(err?.message || 'Failed to load blog posts.');
    } finally {
      setLoading(false);
    }
  }, [onShowToast]);

  useEffect(() => {
    loadBlogs();
  }, [loadBlogs]);

  const counts = useMemo(() => {
    const published = blogs.filter((b) => b.status === 'published').length;
    const unpublished = blogs.filter((b) => b.status === 'unpublished').length;
    return { total: blogs.length, published, unpublished };
  }, [blogs]);

  const filteredBlogs = useMemo(() => {
    return blogs.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        return (
          b.title.toLowerCase().includes(q) ||
          b.category_name.toLowerCase().includes(q) ||
          b.author_name.toLowerCase().includes(q) ||
          b.slug.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [blogs, statusFilter, searchQuery]);

  const blogPagination = usePagination({
    totalItems: filteredBlogs.length,
    resetKey: [statusFilter, searchQuery],
  });
  const paginatedBlogs = blogPagination.paginateItems(filteredBlogs);

  const handleOpenCreateForm = () => {
    setEditingBlogId(null);
    setSlugManuallyEdited(false);
    setFormState(createInitialFormState(defaultAuthor, categories[0]));
    setShowAddCategory(false);
    setNewCategoryName('');
    setMode('form');
  };

  const handleOpenEditForm = (blog: BlogPost) => {
    setEditingBlogId(blog.id);
    setSlugManuallyEdited(true);
    setFormState({
      title: blog.title,
      slug: blog.slug,
      short_description: blog.short_description,
      content_html: blog.content_html,
      featured_image: blog.featured_image,
      category_id: blog.category_id || categories[0]?.id || '',
      category_name: blog.category_name || categories[0]?.name || '',
      author_name: blog.author_name,
      status: blog.status,
      seo_title: blog.seo_title || '',
      meta_description: blog.meta_description || '',
    });
    setShowAddCategory(false);
    setNewCategoryName('');
    setMode('form');
  };

  const handleCancelForm = () => {
    setMode('list');
    setEditingBlogId(null);
  };

  const handleTitleChange = (title: string) => {
    setFormState((prev) => ({
      ...prev,
      title,
      slug: !slugManuallyEdited && !editingBlogId ? slugifyBlogTitle(title) : prev.slug,
    }));
  };

  const handleFeaturedImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!isSupportedImageFile(file, false)) {
      onShowToast('Unsupported image format. Please choose JPG, JPEG, PNG, WebP, or AVIF.');
      return;
    }

    setUploadingCover(true);
    try {
      const result = await uploadOptimizedImage(file, 'blog');
      setFormState((prev) => ({ ...prev, featured_image: result.url }));
      onShowToast('Featured image uploaded successfully.');
    } catch (err: any) {
      onShowToast(err?.message || 'Failed to upload featured image.');
    } finally {
      setUploadingCover(false);
    }
  };

  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newCategoryName.trim();
    if (trimmed.length < 2) {
      onShowToast('Category name must be at least 2 characters.');
      return;
    }

    setCreatingCategory(true);
    try {
      const res = await blogService.adminCreateCategory(trimmed);
      setCategories(res.categories);
      setFormState((prev) => ({
        ...prev,
        category_id: res.category.id,
        category_name: res.category.name,
      }));
      setNewCategoryName('');
      setShowAddCategory(false);
      onShowToast(
        res.created
          ? `Category "${res.category.name}" added.`
          : `Selected existing category "${res.category.name}".`
      );
    } catch (err: any) {
      onShowToast(err?.message || 'Failed to add category.');
    } finally {
      setCreatingCategory(false);
    }
  };

  const handleSaveBlog = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formState.title.trim() || formState.title.trim().length < 3) {
      onShowToast('Please enter a Blog Title (minimum 3 characters).');
      return;
    }
    if (!formState.short_description.trim()) {
      onShowToast('Please enter a Short Description.');
      return;
    }
    if (!formState.author_name.trim()) {
      onShowToast('Please enter an Author Name.');
      return;
    }
    const strippedContent = formState.content_html.replace(/<[^>]+>/g, '').trim();
    if (!strippedContent && !/<img\b/i.test(formState.content_html)) {
      onShowToast('Please write Blog Content before saving.');
      return;
    }

    setSaving(true);
    try {
      const payload: BlogFormPayload = {
        ...formState,
        slug: formState.slug.trim() || slugifyBlogTitle(formState.title),
      };

      if (editingBlogId) {
        const res = await blogService.adminUpdateBlog(editingBlogId, payload);
        setBlogs((prev) => prev.map((b) => (b.id === res.blog.id ? res.blog : b)));
        if (res.categories.length > 0) setCategories(res.categories);
        onShowToast(`Blog "${res.blog.title}" updated successfully.`);
      } else {
        const res = await blogService.adminCreateBlog(payload);
        setBlogs((prev) => [res.blog, ...prev]);
        if (res.categories.length > 0) setCategories(res.categories);
        onShowToast(`Blog "${res.blog.title}" saved successfully.`);
      }

      window.dispatchEvent(new CustomEvent('blogs-updated'));
      setMode('list');
      setEditingBlogId(null);
    } catch (err: any) {
      onShowToast(err?.message || 'Failed to save blog post.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleStatus = async (blog: BlogPost) => {
    const nextStatus: BlogStatus = blog.status === 'published' ? 'unpublished' : 'published';
    setTogglingStatusId(blog.id);
    try {
      const updated = await blogService.adminUpdateBlogStatus(blog.id, nextStatus);
      setBlogs((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      window.dispatchEvent(new CustomEvent('blogs-updated'));
      onShowToast(
        nextStatus === 'published'
          ? `"${updated.title}" is now Published.`
          : `"${updated.title}" moved to Unpublished (hidden from frontend).`
      );
    } catch (err: any) {
      onShowToast(err?.message || 'Failed to update publish status.');
    } finally {
      setTogglingStatusId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!blogToDelete) return;
    setDeleting(true);
    try {
      await blogService.adminDeleteBlog(blogToDelete.id);
      setBlogs((prev) => prev.filter((b) => b.id !== blogToDelete.id));
      window.dispatchEvent(new CustomEvent('blogs-updated'));
      onShowToast(`Deleted "${blogToDelete.title}".`);
      setBlogToDelete(null);
    } catch (err: any) {
      onShowToast(err?.message || 'Failed to delete blog post.');
    } finally {
      setDeleting(false);
    }
  };

  // ========================================================
  // FORM VIEW (CREATE / EDIT BLOG)
  // ========================================================
  if (mode === 'form') {
    return (
      <div className="space-y-6 max-w-6xl mx-auto">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <Button
              type="button"
              onClick={handleCancelForm}
              variant="outline" size="icon" aria-label="Back to Blog List"
              title="Back to Blog List"
            >
              <ArrowLeft />
            </Button>
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-foreground font-display">
                {editingBlogId ? 'Edit Blog Post' : 'Add New Blog'}
              </h2>
              <p className="text-xs text-muted-foreground">
                Write formatted editorial content, assign category & SEO metadata, and control visibility.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <Button
              type="button"
              onClick={handleCancelForm}
              variant="outline"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSaveBlog}
              disabled={saving}
            >
              {saving ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <Save data-icon="inline-start" />}
              <span>{saving ? 'Saving...' : 'Save Blog'}</span>
            </Button>
          </div>
        </div>

        <form onSubmit={handleSaveBlog} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Main Content Column (2/3 width) */}
          <div className="lg:col-span-2 space-y-5">
            <div className="bg-card rounded-2xl border border-border p-5 sm:p-6 space-y-5 shadow-2xs">
              {/* 1. Blog Title */}
              <div>
                <label className="block text-xs font-bold text-foreground mb-1.5">
                  Blog Title <span className="text-destructive">*</span>
                </label>
                <Input
                  type="text"
                  required
                  value={formState.title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder="e.g., How to Source Wholesale Products Safely on AR Market BD"
                />
              </div>

              {/* 2. Short Description */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-foreground">
                    Short Description <span className="text-destructive">*</span>
                  </label>
                  <span className="text-[11px] text-muted-foreground">
                    {formState.short_description.length} chars
                  </span>
                </div>
                <Textarea
                  required
                  rows={3}
                  value={formState.short_description}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, short_description: e.target.value }))
                  }
                  placeholder="Write a concise summary displayed on the Homepage and Blog cards..."
                />
              </div>

              {/* 5. Blog Content (Rich Text Editor) */}
              <div>
                <label className="block text-xs font-bold text-foreground mb-1.5">
                  Blog Content <span className="text-destructive">*</span>
                </label>
                <BlogRichTextEditor
                  value={formState.content_html}
                  onChange={(html) => setFormState((prev) => ({ ...prev, content_html: html }))}
                  onError={onShowToast}
                />
              </div>
            </div>

            {/* SEO Configuration Card */}
            <div className="bg-card rounded-2xl border border-border p-5 sm:p-6 space-y-4 shadow-2xs">
              <div className="flex items-center gap-2 border-b border-border pb-3">
                <Globe className="w-4 h-4 text-primary" />
                <h3 className="text-sm font-bold text-foreground font-display">
                  Search Engine Optimization (SEO)
                </h3>
              </div>

              {/* 10. URL Slug */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-foreground">URL Slug</label>
                  <Button
                    type="button"
                    onClick={() => {
                      setSlugManuallyEdited(false);
                      setFormState((prev) => ({
                        ...prev,
                        slug: slugifyBlogTitle(prev.title),
                      }));
                    }}
                    variant="link" size="sm"
                  >
                    <RefreshCw data-icon="inline-start" />
                    <span>Regenerate from Title</span>
                  </Button>
                </div>
                <div className="flex items-center rounded-xl border border-border overflow-hidden focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/15">
                  <span className="px-3 py-2.5 bg-muted border-r border-border text-xs font-mono text-muted-foreground shrink-0">
                    /blog/
                  </span>
                  <Input
                    type="text"
                    value={formState.slug}
                    onChange={(e) => {
                      setSlugManuallyEdited(true);
                      setFormState((prev) => ({ ...prev, slug: e.target.value }));
                    }}
                    placeholder="auto-generated-from-title"
                    className="font-mono"
                  />
                </div>
              </div>

              {/* 8. SEO Title */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-foreground">SEO Title</label>
                  <span className="text-[11px] text-muted-foreground">
                    {(formState.seo_title || formState.title).length}/70 recommended
                  </span>
                </div>
                <Input
                  type="text"
                  value={formState.seo_title}
                  onChange={(e) => setFormState((prev) => ({ ...prev, seo_title: e.target.value }))}
                  placeholder="Optional custom Google search title (defaults to Blog Title)"
                />
              </div>

              {/* 9. Meta Description */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-foreground">Meta Description</label>
                  <span className="text-[11px] text-muted-foreground">
                    {(formState.meta_description || formState.short_description).length}/160 recommended
                  </span>
                </div>
                <Textarea
                  rows={2}
                  value={formState.meta_description}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, meta_description: e.target.value }))
                  }
                  placeholder="Optional concise snippet for Google Search results (defaults to Short Description)"
                />
              </div>
            </div>
          </div>

          {/* Right Settings Column (1/3 width) */}
          <div className="space-y-5">
            {/* 7. Publish Status & 6. Author Name */}
            <div className="bg-card rounded-2xl border border-border p-5 space-y-4 shadow-2xs">
              <h3 className="text-sm font-bold text-foreground font-display border-b border-border pb-2.5">
                Publishing Details
              </h3>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1.5">
                  Publish Status
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <Button
                    type="button"
                    onClick={() => setFormState((prev) => ({ ...prev, status: 'published' }))}
                    variant="outline"
                  >
                    Published
                  </Button>
                  <Button
                    type="button"
                    onClick={() => setFormState((prev) => ({ ...prev, status: 'unpublished' }))}
                    variant="outline"
                  >
                    Unpublished
                  </Button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground mb-1.5">
                  Author Name <span className="text-destructive">*</span>
                </label>
                <Input
                  type="text"
                  required
                  value={formState.author_name}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, author_name: e.target.value }))
                  }
                  placeholder="e.g., AR Market Editorial Team"
                />
              </div>

              {/* 4. Category + Add New Category */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-foreground">
                    Category <span className="text-destructive">*</span>
                  </label>
                  <Button
                    type="button"
                    onClick={() => setShowAddCategory((v) => !v)}
                    variant="link" size="sm"
                  >
                    <FolderPlus data-icon="inline-start" />
                    <span>{showAddCategory ? 'Close' : 'Add Category'}</span>
                  </Button>
                </div>

                <NativeSelect
                  value={formState.category_id}
                  onChange={(e) => {
                    const selected = categories.find((c) => c.id === e.target.value);
                    setFormState((prev) => ({
                      ...prev,
                      category_id: e.target.value,
                      category_name: selected?.name || prev.category_name,
                    }));
                  }}
                  className="w-full"
                >
                  {categories.map((cat) => (
                    <NativeSelectOption key={cat.id} value={cat.id}>
                      {cat.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>

                {showAddCategory && (
                  <div className="mt-2.5 p-3 rounded-xl bg-muted border border-border space-y-2">
                    <label className="block text-[11px] font-bold text-muted-foreground">
                      New Category Name
                    </label>
                    <div className="flex items-center gap-2">
                      <Input
                        type="text"
                        value={newCategoryName}
                        onChange={(e) => setNewCategoryName(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddCategory(e);
                          }
                        }}
                        placeholder="e.g., Import Logistics"
                        className="flex-1"
                      />
                      <Button
                        type="button"
                        onClick={handleAddCategory}
                        disabled={creatingCategory}
                        size="sm"
                      >
                        {creatingCategory ? '...' : 'Add'}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 3. Featured Image (16:9 preview + Upload) */}
            <div className="bg-card rounded-2xl border border-border p-5 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between border-b border-border pb-2.5">
                <h3 className="text-sm font-bold text-foreground font-display">
                  Featured Image
                </h3>
                <span className="text-[11px] text-muted-foreground">16:9 Cover</span>
              </div>

              {formState.featured_image ? (
                <div className="space-y-3">
                  <div className="aspect-video w-full rounded-xl overflow-hidden border border-border bg-muted">
                    <OptimizedImage
                      src={formState.featured_image}
                      alt={formState.title || 'Featured blog preview'}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      type="button"
                      onClick={() => featuredFileRef.current?.click()}
                      disabled={uploadingCover}
                      variant="outline" className="flex-1"
                    >
                      {uploadingCover ? 'Uploading...' : 'Replace Image'}
                    </Button>
                    <Button
                      type="button"
                      onClick={() => setFormState((prev) => ({ ...prev, featured_image: '' }))}
                      variant="destructive" size="icon" aria-label="Remove Featured Image"
                      title="Remove Featured Image"
                    >
                      <X />
                    </Button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => featuredFileRef.current?.click()}
                  disabled={uploadingCover}
                  className="aspect-video w-full rounded-xl border-2 border-dashed border-border hover:border-primary bg-muted hover:bg-primary/4 flex flex-col items-center justify-center gap-2 text-muted-foreground hover:text-primary transition-colors cursor-pointer p-4 text-center"
                >
                  {uploadingCover ? (
                    <Loader2 className="w-7 h-7 animate-spin text-primary" />
                  ) : (
                    <ImagePlus className="w-7 h-7 text-primary" />
                  )}
                  <span className="text-xs font-bold">
                    {uploadingCover ? 'Uploading Cover Image...' : 'Upload Featured Cover Image'}
                  </span>
                  <span className="text-[11px] text-muted-foreground">
                    JPG, PNG, WebP, or AVIF (Recommended 16:9)
                  </span>
                </button>
              )}

              <input
                ref={featuredFileRef}
                type="file"
                accept=".jpg,.jpeg,.png,.webp,.avif,image/jpeg,image/png,image/webp,image/avif"
                onChange={handleFeaturedImageUpload}
                className="hidden"
              />
            </div>

            {/* Bottom Form Actions */}
            <div className="bg-card rounded-2xl border border-border p-4 flex items-center gap-3 shadow-2xs">
              <Button
                type="button"
                onClick={handleCancelForm}
                variant="outline" size="lg" className="flex-1"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={saving}
                size="lg" className="flex-1"
              >
                {saving ? <Loader2 data-icon="inline-start" className="animate-spin" /> : <Save data-icon="inline-start" />}
                <span>{saving ? 'Saving...' : 'Save Blog'}</span>
              </Button>
            </div>
          </div>
        </form>
      </div>
    );
  }

  // ========================================================
  // LIST VIEW (BLOG MANAGEMENT TABLE)
  // ========================================================
  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-card rounded-2xl border border-border p-5 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-foreground font-display">Blog Management</h2>
            <p className="text-xs text-muted-foreground">
              Create, edit, publish, and organize AR Market BD editorial articles.
            </p>
          </div>
        </div>

        {canCreate && (
          <Button
            type="button"
            onClick={handleOpenCreateForm}
            size="lg"
          >
            <Plus data-icon="inline-start" />
            <span>Add New Blog</span>
          </Button>
        )}
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-card rounded-2xl border border-border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
        <div className="flex items-center gap-1.5 bg-muted p-1 rounded-xl w-fit">
          <Button
            type="button"
            onClick={() => setStatusFilter('all')}
            variant={statusFilter === 'all' ? 'outline' : 'ghost'} size="sm"
          >
            All ({counts.total})
          </Button>
          <Button
            type="button"
            onClick={() => setStatusFilter('published')}
            variant={statusFilter === 'published' ? 'outline' : 'ghost'} size="sm"
          >
            Published ({counts.published})
          </Button>
          <Button
            type="button"
            onClick={() => setStatusFilter('unpublished')}
            variant={statusFilter === 'unpublished' ? 'outline' : 'ghost'} size="sm"
          >
            Unpublished ({counts.unpublished})
          </Button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search blogs by title, category, or author..."
            className="pl-9"
          />
        </div>
      </div>

      {/* Uploaded Blogs Table */}
      <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-2xs">
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-muted-foreground">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
            <span className="text-xs font-semibold">Loading uploaded blogs...</span>
          </div>
        ) : filteredBlogs.length === 0 ? (
          <div className="py-16 px-4 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-muted text-muted-foreground flex items-center justify-center mx-auto">
              <FileText className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-foreground">
              {blogs.length === 0 ? 'No blogs created yet' : 'No matching blog posts'}
            </h3>
            <p className="text-xs text-muted-foreground max-w-md mx-auto">
              {blogs.length === 0
                ? 'Click "Add New Blog" to write your first marketplace guide or announcement.'
                : 'Try adjusting your search query or publish status filter.'}
            </p>
            {blogs.length === 0 && canCreate && (
              <Button
                type="button"
                onClick={handleOpenCreateForm}
              >
                <Plus data-icon="inline-start" />
                <span>Add New Blog</span>
              </Button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Featured Image</TableHead>
                  <TableHead>Blog Title</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead>Publish Date</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedBlogs.map((blog) => {
                  const isPublished = blog.status === 'published';
                  const isToggling = togglingStatusId === blog.id;
                  return (
                    <TableRow
                      key={blog.id}
                    >
                      <TableCell className="w-32 whitespace-normal">
                        <div className="aspect-video w-28 rounded-lg overflow-hidden bg-muted border border-border flex items-center justify-center">
                          {blog.featured_image ? (
                            <OptimizedImage
                              src={blog.featured_image}
                              alt={blog.title}
                              sizes="120px"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <FileText className="w-5 h-5 text-muted-foreground" />
                          )}
                        </div>
                      </TableCell>

                      <TableCell className="max-w-xs whitespace-normal">
                        <p className="font-bold text-foreground text-sm line-clamp-1">
                          {blog.title}
                        </p>
                        <p className="text-[11px] font-mono text-muted-foreground truncate mt-0.5">
                          /blog/{blog.slug}
                        </p>
                      </TableCell>

                      <TableCell className="whitespace-nowrap font-semibold text-foreground">
                        {blog.category_name}
                      </TableCell>

                      <TableCell className="whitespace-nowrap text-muted-foreground">
                        {blog.published_at ? formatBlogDate(blog.published_at) : '—'}
                      </TableCell>

                      <TableCell className="whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                            isPublished ? 'text-success' : 'text-warning'
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              isPublished ? 'bg-success' : 'bg-warning'
                            }`}
                          />
                          {isPublished ? 'Published' : 'Unpublished'}
                        </span>
                      </TableCell>

                      <TableCell className="whitespace-nowrap text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {canEdit && (
                            <>
                              <Button
                                type="button"
                                onClick={() => handleToggleStatus(blog)}
                                disabled={isToggling}
                                variant="outline" size="sm"
                                title={isPublished ? 'Unpublish Blog' : 'Publish Blog'}
                              >
                                {isToggling ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : isPublished ? (
                                  <EyeOff className="w-3.5 h-3.5" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5" />
                                )}
                                <span>{isPublished ? 'Unpublish' : 'Publish'}</span>
                              </Button>

                              <Button
                                type="button"
                                onClick={() => handleOpenEditForm(blog)}
                                variant="outline" size="sm"
                                title="Edit Blog"
                              >
                                <Pencil data-icon="inline-start" />
                                <span>Edit</span>
                              </Button>
                            </>
                          )}

                          {canDelete && (
                            <Button
                              type="button"
                              onClick={() => setBlogToDelete(blog)}
                              variant="destructive" size="sm"
                              title="Delete Blog"
                            >
                              <Trash2 data-icon="inline-start" />
                              <span>Delete</span>
                            </Button>
                          )}

                          {!canEdit && !canDelete && (
                            <span className="text-[11px] text-muted-foreground font-medium">View Only</span>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
        <PaginationControl
          page={blogPagination.page}
          pageSize={blogPagination.pageSize}
          totalItems={blogPagination.totalItems}
          totalPages={blogPagination.totalPages}
          onPageChange={blogPagination.setPage}
          onPageSizeChange={blogPagination.setPageSize}
          itemLabel="blogs"
          loading={loading}
          hideWhenEmpty
        />
      </div>

      {/* Delete Confirmation Modal */}
      {blogToDelete && (
        <Dialog open onOpenChange={(open) => !open && setBlogToDelete(null)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block sm:max-w-md p-6 space-y-4 max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-destructive/8 text-destructive flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle className="text-base font-bold text-foreground font-display">
                  Delete Blog Post?
                </DialogTitle>
                <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                  Are you sure you want to permanently delete{' '}
                  <span className="font-bold text-foreground">"{blogToDelete.title}"</span>? This
                  action cannot be undone.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <Button
                type="button"
                onClick={() => setBlogToDelete(null)}
                disabled={deleting}
                variant="outline"
              >
                Cancel
              </Button>
              <Button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                variant="destructive"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{deleting ? 'Deleting...' : 'Confirm Delete'}</span>
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};
