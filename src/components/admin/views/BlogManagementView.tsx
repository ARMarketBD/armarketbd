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
            <button
              type="button"
              onClick={handleCancelForm}
              className="p-2 rounded-xl bg-white border border-slate-200 text-slate-700 hover:text-[#008080] hover:border-[#008080]/40 transition-colors cursor-pointer"
              title="Back to Blog List"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 font-display">
                {editingBlogId ? 'Edit Blog Post' : 'Add New Blog'}
              </h2>
              <p className="text-xs text-slate-500">
                Write formatted editorial content, assign category & SEO metadata, and control visibility.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={handleCancelForm}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-bold transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSaveBlog}
              disabled={saving}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer disabled:opacity-60"
            >
              {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              <span>{saving ? 'Saving...' : 'Save Blog'}</span>
            </button>
          </div>
        </div>

        <form onSubmit={handleSaveBlog} className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Left Main Content Column (2/3 width) */}
          <div className="lg:col-span-2 space-y-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-5 shadow-2xs">
              {/* 1. Blog Title */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Blog Title <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formState.title}
                  onChange={(e) => handleTitleChange(e.target.value)}
                  placeholder="e.g., How to Source Wholesale Products Safely on AR Market BD"
                  className="w-full px-3.5 py-2.5 text-sm font-medium text-slate-900 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] focus:ring-2 focus:ring-[#008080]/15"
                />
              </div>

              {/* 2. Short Description */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    Short Description <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-[11px] text-slate-400">
                    {formState.short_description.length} chars
                  </span>
                </div>
                <textarea
                  required
                  rows={3}
                  value={formState.short_description}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, short_description: e.target.value }))
                  }
                  placeholder="Write a concise summary displayed on the Homepage and Blog cards..."
                  className="w-full px-3.5 py-2.5 text-sm text-slate-800 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] focus:ring-2 focus:ring-[#008080]/15 resize-y"
                />
              </div>

              {/* 5. Blog Content (Rich Text Editor) */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Blog Content <span className="text-rose-500">*</span>
                </label>
                <BlogRichTextEditor
                  value={formState.content_html}
                  onChange={(html) => setFormState((prev) => ({ ...prev, content_html: html }))}
                  onError={onShowToast}
                />
              </div>
            </div>

            {/* SEO Configuration Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 space-y-4 shadow-2xs">
              <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
                <Globe className="w-4 h-4 text-[#008080]" />
                <h3 className="text-sm font-bold text-slate-900 font-display">
                  Search Engine Optimization (SEO)
                </h3>
              </div>

              {/* 10. URL Slug */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-700">URL Slug</label>
                  <button
                    type="button"
                    onClick={() => {
                      setSlugManuallyEdited(false);
                      setFormState((prev) => ({
                        ...prev,
                        slug: slugifyBlogTitle(prev.title),
                      }));
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#008080] hover:underline cursor-pointer"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span>Regenerate from Title</span>
                  </button>
                </div>
                <div className="flex items-center rounded-xl border border-slate-200 overflow-hidden focus-within:border-[#008080] focus-within:ring-2 focus-within:ring-[#008080]/15">
                  <span className="px-3 py-2.5 bg-slate-50 border-r border-slate-200 text-xs font-mono text-slate-500 shrink-0">
                    /blog/
                  </span>
                  <input
                    type="text"
                    value={formState.slug}
                    onChange={(e) => {
                      setSlugManuallyEdited(true);
                      setFormState((prev) => ({ ...prev, slug: e.target.value }));
                    }}
                    placeholder="auto-generated-from-title"
                    className="w-full px-3 py-2.5 text-xs font-mono text-slate-800 bg-white focus:outline-none"
                  />
                </div>
              </div>

              {/* 8. SEO Title */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-700">SEO Title</label>
                  <span className="text-[11px] text-slate-400">
                    {(formState.seo_title || formState.title).length}/70 recommended
                  </span>
                </div>
                <input
                  type="text"
                  value={formState.seo_title}
                  onChange={(e) => setFormState((prev) => ({ ...prev, seo_title: e.target.value }))}
                  placeholder="Optional custom Google search title (defaults to Blog Title)"
                  className="w-full px-3.5 py-2 text-xs text-slate-800 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                />
              </div>

              {/* 9. Meta Description */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-700">Meta Description</label>
                  <span className="text-[11px] text-slate-400">
                    {(formState.meta_description || formState.short_description).length}/160 recommended
                  </span>
                </div>
                <textarea
                  rows={2}
                  value={formState.meta_description}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, meta_description: e.target.value }))
                  }
                  placeholder="Optional concise snippet for Google Search results (defaults to Short Description)"
                  className="w-full px-3.5 py-2 text-xs text-slate-800 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                />
              </div>
            </div>
          </div>

          {/* Right Settings Column (1/3 width) */}
          <div className="space-y-5">
            {/* 7. Publish Status & 6. Author Name */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-2xs">
              <h3 className="text-sm font-bold text-slate-900 font-display border-b border-slate-100 pb-2.5">
                Publishing Details
              </h3>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Publish Status
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFormState((prev) => ({ ...prev, status: 'published' }))}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      formState.status === 'published'
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-700'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Published
                  </button>
                  <button
                    type="button"
                    onClick={() => setFormState((prev) => ({ ...prev, status: 'unpublished' }))}
                    className={`py-2 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      formState.status === 'unpublished'
                        ? 'bg-amber-50 border-amber-500 text-amber-800'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    Unpublished
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Author Name <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formState.author_name}
                  onChange={(e) =>
                    setFormState((prev) => ({ ...prev, author_name: e.target.value }))
                  }
                  placeholder="e.g., AR Market Editorial Team"
                  className="w-full px-3.5 py-2 text-xs text-slate-900 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                />
              </div>

              {/* 4. Category + Add New Category */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    Category <span className="text-rose-500">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowAddCategory((v) => !v)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#008080] hover:underline cursor-pointer"
                  >
                    <FolderPlus className="w-3.5 h-3.5" />
                    <span>{showAddCategory ? 'Close' : 'Add Category'}</span>
                  </button>
                </div>

                <select
                  value={formState.category_id}
                  onChange={(e) => {
                    const selected = categories.find((c) => c.id === e.target.value);
                    setFormState((prev) => ({
                      ...prev,
                      category_id: e.target.value,
                      category_name: selected?.name || prev.category_name,
                    }));
                  }}
                  className="w-full px-3.5 py-2.5 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                >
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>

                {showAddCategory && (
                  <div className="mt-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                    <label className="block text-[11px] font-bold text-slate-600">
                      New Category Name
                    </label>
                    <div className="flex items-center gap-2">
                      <input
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
                        className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-[#008080]"
                      />
                      <button
                        type="button"
                        onClick={handleAddCategory}
                        disabled={creatingCategory}
                        className="px-3 py-1.5 rounded-lg bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                      >
                        {creatingCategory ? '...' : 'Add'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* 3. Featured Image (16:9 preview + Upload) */}
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 shadow-2xs">
              <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                <h3 className="text-sm font-bold text-slate-900 font-display">
                  Featured Image
                </h3>
                <span className="text-[11px] text-slate-400">16:9 Cover</span>
              </div>

              {formState.featured_image ? (
                <div className="space-y-3">
                  <div className="aspect-video w-full rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
                    <OptimizedImage
                      src={formState.featured_image}
                      alt={formState.title || 'Featured blog preview'}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => featuredFileRef.current?.click()}
                      disabled={uploadingCover}
                      className="flex-1 py-2 px-3 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:border-[#008080] hover:text-[#008080] transition-colors cursor-pointer"
                    >
                      {uploadingCover ? 'Uploading...' : 'Replace Image'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setFormState((prev) => ({ ...prev, featured_image: '' }))}
                      className="p-2 rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                      title="Remove Featured Image"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => featuredFileRef.current?.click()}
                  disabled={uploadingCover}
                  className="aspect-video w-full rounded-xl border-2 border-dashed border-slate-200 hover:border-[#008080] bg-slate-50/70 hover:bg-teal-50/30 flex flex-col items-center justify-center gap-2 text-slate-500 hover:text-[#008080] transition-colors cursor-pointer p-4 text-center"
                >
                  {uploadingCover ? (
                    <Loader2 className="w-7 h-7 animate-spin text-[#008080]" />
                  ) : (
                    <ImagePlus className="w-7 h-7 text-[#008080]" />
                  )}
                  <span className="text-xs font-bold">
                    {uploadingCover ? 'Uploading Cover Image...' : 'Upload Featured Cover Image'}
                  </span>
                  <span className="text-[11px] text-slate-400">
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
            <div className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center gap-3 shadow-2xs">
              <button
                type="button"
                onClick={handleCancelForm}
                className="flex-1 py-2.5 px-4 rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-bold transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="flex-1 inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer disabled:opacity-60"
              >
                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                <span>{saving ? 'Saving...' : 'Save Blog'}</span>
              </button>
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
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white rounded-2xl border border-slate-200 p-5 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#008080]/10 text-[#008080] flex items-center justify-center">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900 font-display">Blog Management</h2>
            <p className="text-xs text-slate-500">
              Create, edit, publish, and organize AR Market BD editorial articles.
            </p>
          </div>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={handleOpenCreateForm}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold shadow-sm transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add New Blog</span>
          </button>
        )}
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl w-fit">
          <button
            type="button"
            onClick={() => setStatusFilter('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              statusFilter === 'all'
                ? 'bg-white text-slate-900 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All ({counts.total})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('published')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              statusFilter === 'published'
                ? 'bg-white text-emerald-700 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Published ({counts.published})
          </button>
          <button
            type="button"
            onClick={() => setStatusFilter('unpublished')}
            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              statusFilter === 'unpublished'
                ? 'bg-white text-amber-700 shadow-2xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Unpublished ({counts.unpublished})
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search blogs by title, category, or author..."
            className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] focus:bg-white"
          />
        </div>
      </div>

      {/* Uploaded Blogs Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
        {loading ? (
          <div className="py-16 flex flex-col items-center justify-center gap-3 text-slate-500">
            <Loader2 className="w-6 h-6 animate-spin text-[#008080]" />
            <span className="text-xs font-semibold">Loading uploaded blogs...</span>
          </div>
        ) : filteredBlogs.length === 0 ? (
          <div className="py-16 px-4 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
              <FileText className="w-6 h-6" />
            </div>
            <h3 className="text-sm font-bold text-slate-900">
              {blogs.length === 0 ? 'No blogs created yet' : 'No matching blog posts'}
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              {blogs.length === 0
                ? 'Click "Add New Blog" to write your first marketplace guide or announcement.'
                : 'Try adjusting your search query or publish status filter.'}
            </p>
            {blogs.length === 0 && canCreate && (
              <button
                type="button"
                onClick={handleOpenCreateForm}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add New Blog</span>
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="py-3.5 px-4">Featured Image</th>
                  <th className="py-3.5 px-4">Blog Title</th>
                  <th className="py-3.5 px-4">Category</th>
                  <th className="py-3.5 px-4">Publish Date</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {paginatedBlogs.map((blog) => {
                  const isPublished = blog.status === 'published';
                  const isToggling = togglingStatusId === blog.id;
                  return (
                    <tr
                      key={blog.id}
                      className={`transition-colors hover:bg-slate-50/80 ${
                        !isPublished ? 'bg-amber-50/20' : ''
                      }`}
                    >
                      <td className="py-3.5 px-4 w-32">
                        <div className="aspect-video w-28 rounded-lg overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center">
                          {blog.featured_image ? (
                            <OptimizedImage
                              src={blog.featured_image}
                              alt={blog.title}
                              sizes="120px"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <FileText className="w-5 h-5 text-slate-300" />
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 max-w-xs">
                        <p className="font-bold text-slate-900 text-sm line-clamp-1">
                          {blog.title}
                        </p>
                        <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                          /blog/{blog.slug}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap font-semibold text-slate-700">
                        {blog.category_name}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap text-slate-600">
                        {blog.published_at ? formatBlogDate(blog.published_at) : '—'}
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                            isPublished ? 'text-emerald-700' : 'text-amber-700'
                          }`}
                        >
                          <span
                            className={`w-2 h-2 rounded-full ${
                              isPublished ? 'bg-emerald-500' : 'bg-amber-500'
                            }`}
                          />
                          {isPublished ? 'Published' : 'Unpublished'}
                        </span>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {canEdit && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleToggleStatus(blog)}
                                disabled={isToggling}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold transition-colors cursor-pointer disabled:opacity-50 ${
                                  isPublished
                                    ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                    : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                }`}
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
                              </button>

                              <button
                                type="button"
                                onClick={() => handleOpenEditForm(blog)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:border-[#008080] hover:text-[#008080] text-[11px] font-bold transition-colors cursor-pointer"
                                title="Edit Blog"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                <span>Edit</span>
                              </button>
                            </>
                          )}

                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setBlogToDelete(blog)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100 text-[11px] font-bold transition-colors cursor-pointer"
                              title="Delete Blog"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>Delete</span>
                            </button>
                          )}

                          {!canEdit && !canDelete && (
                            <span className="text-[11px] text-slate-400 font-medium">View Only</span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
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
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
          <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 font-display">
                  Delete Blog Post?
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Are you sure you want to permanently delete{' '}
                  <span className="font-bold text-slate-900">"{blogToDelete.title}"</span>? This
                  action cannot be undone.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setBlogToDelete(null)}
                disabled={deleting}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                disabled={deleting}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {deleting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                <span>{deleting ? 'Deleting...' : 'Confirm Delete'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
