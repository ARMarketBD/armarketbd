import React, { useState, useEffect, useCallback } from 'react';
import {
  MessageSquareShare,
  Search,
  RefreshCw,
  Eye,
  EyeOff,
  Pin,
  PinOff,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Image as ImageIcon,
  Video,
  X,
  Store,
  User,
} from 'lucide-react';
import {
  adminApi,
  AdminFeedPostItem,
  AdminFeedPostStats,
} from '../../../services/adminApi';
import { usePagination } from '../../../hooks/usePagination';
import { PaginationControl } from '../../PaginationControl';
import { useAuth } from '../../../context/AuthContext';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';

type FeedStatusTab = 'all' | 'published' | 'unpublished';

interface FeedPostManagementViewProps {
  onShowToast: (msg: string) => void;
}

export const FeedPostManagementView: React.FC<FeedPostManagementViewProps> = ({
  onShowToast,
}) => {
  const { user } = useAuth();
  const canEdit = hasModuleActionPermission(user, 'manage-feed-post', 'edit');
  const canDelete = hasModuleActionPermission(user, 'manage-feed-post', 'delete');
  const [posts, setPosts] = useState<AdminFeedPostItem[]>([]);
  const [stats, setStats] = useState<AdminFeedPostStats>({
    total: 0,
    published: 0,
    unpublished: 0,
    pinned: 0,
  });
  const [activeTab, setActiveTab] = useState<FeedStatusTab>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [processingId, setProcessingId] = useState<string | null>(null);

  // Modals
  const [previewPost, setPreviewPost] = useState<AdminFeedPostItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AdminFeedPostItem | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  const fetchPosts = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await adminApi.getFeedPosts({
        status: activeTab,
        q: searchQuery,
      });
      if (res.success) {
        setPosts(res.posts || []);
        if (res.stats) {
          setStats(res.stats);
        }
      } else {
        onShowToast(res.error || 'Failed to load feed posts.');
      }
    } catch {
      onShowToast('Network error loading feed posts.');
    } finally {
      setIsLoading(false);
    }
  }, [activeTab, searchQuery, onShowToast]);

  useEffect(() => {
    fetchPosts();
  }, [fetchPosts]);

  const handleToggleStatus = async (post: AdminFeedPostItem) => {
    const nextStatus: 'published' | 'unpublished' =
      post.status === 'unpublished' ? 'published' : 'unpublished';
    setProcessingId(`status-${post.id}`);
    try {
      const res = await adminApi.updateFeedPostStatus(post.id, nextStatus);
      if (res.success) {
        onShowToast(
          nextStatus === 'unpublished'
            ? 'Post unpublished and hidden from the public Market Feed.'
            : 'Post published and visible on the public Market Feed.'
        );
        if (previewPost?.id === post.id && res.post) {
          setPreviewPost(res.post);
        }
        await fetchPosts();
      } else {
        onShowToast(res.error || 'Failed to update post visibility.');
      }
    } catch {
      onShowToast('Network error updating post visibility.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleTogglePin = async (post: AdminFeedPostItem) => {
    const nextPinned = !Boolean(post.is_pinned);
    setProcessingId(`pin-${post.id}`);
    try {
      const res = await adminApi.toggleFeedPostPin(post.id, nextPinned);
      if (res.success) {
        onShowToast(
          nextPinned ? 'Post pinned to top of feed.' : 'Post unpinned.'
        );
        if (previewPost?.id === post.id && res.post) {
          setPreviewPost(res.post);
        }
        await fetchPosts();
      } else {
        onShowToast(res.error || 'Failed to update pin state.');
      }
    } catch {
      onShowToast('Network error updating pin state.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const res = await adminApi.deleteFeedPost(deleteTarget.id);
      if (res.success) {
        onShowToast('Feed post permanently deleted.');
        if (previewPost?.id === deleteTarget.id) {
          setPreviewPost(null);
        }
        setDeleteTarget(null);
        await fetchPosts();
      } else {
        onShowToast(res.error || 'Failed to delete feed post.');
      }
    } catch {
      onShowToast('Network error deleting feed post.');
    } finally {
      setIsDeleting(false);
    }
  };

  const postPagination = usePagination({
    totalItems: posts.length,
    resetKey: [activeTab, searchQuery],
  });
  const paginatedPosts = postPagination.paginateItems(posts);

  const statusTabs: { key: FeedStatusTab; label: string; count: number }[] = [
    { key: 'all', label: 'All Posts', count: stats.total },
    { key: 'published', label: 'Published', count: stats.published },
    { key: 'unpublished', label: 'Unpublished / Hidden', count: stats.unpublished },
  ];

  const formatDate = (iso?: string) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString([], {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  };

  return (
    <div className="space-y-5">
      {/* 1. Header Banner */}
      <div className="bg-white rounded-2xl p-5 border border-slate-200/80 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-50 text-[#008080] flex items-center justify-center shrink-0">
            <MessageSquareShare className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-slate-900 tracking-tight">
              Manage Feed Posts
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Review, hide/unpublish, pin, or permanently remove seller and buyer community posts without affecting live feed integrity.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => fetchPosts()}
          disabled={isLoading}
          className="px-3.5 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer self-start sm:self-auto shrink-0 whitespace-nowrap"
        >
          <RefreshCw
            className={`w-3.5 h-3.5 text-slate-500 ${isLoading ? 'animate-spin' : ''}`}
          />
          <span>Refresh</span>
        </button>
      </div>

      {/* 2. Summary Stats Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-2xs">
          <p className="text-xs font-semibold text-slate-500">Total Feed Posts</p>
          <p className="text-2xl font-extrabold text-slate-900 tabular-nums mt-1">
            {stats.total}
          </p>
          <span className="text-[11px] text-slate-400">All community & seller posts</span>
        </div>

        <div className="bg-emerald-50/50 p-4 rounded-xl border border-emerald-100 shadow-2xs">
          <p className="text-xs font-semibold text-emerald-800">Published</p>
          <p className="text-2xl font-extrabold text-emerald-700 tabular-nums mt-1">
            {stats.published}
          </p>
          <span className="text-[11px] text-emerald-700 font-medium">
            Visible on public Market Feed
          </span>
        </div>

        <div className="bg-amber-50/50 p-4 rounded-xl border border-amber-100 shadow-2xs">
          <p className="text-xs font-semibold text-amber-800">Unpublished / Hidden</p>
          <p className="text-2xl font-extrabold text-amber-700 tabular-nums mt-1">
            {stats.unpublished}
          </p>
          <span className="text-[11px] text-amber-700 font-medium">
            Hidden from public feed
          </span>
        </div>

        <div className="bg-teal-50/50 p-4 rounded-xl border border-teal-100 shadow-2xs">
          <p className="text-xs font-semibold text-teal-800">Pinned Posts</p>
          <p className="text-2xl font-extrabold text-[#008080] tabular-nums mt-1">
            {stats.pinned}
          </p>
          <span className="text-[11px] text-teal-700 font-medium">
            Prioritized at top of stream
          </span>
        </div>
      </div>

      {/* 3. Status Filter Tabs & Search Toolbar */}
      <div className="bg-white rounded-2xl p-3 border border-slate-200/80 shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0 scrollbar-none"
          role="tablist"
          aria-label="Feed post visibility filter"
        >
          {statusTabs.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer ${
                  isActive
                    ? 'bg-[#008080] text-white shadow-sm shadow-teal-700/20'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] font-black px-1.5 py-0.5 rounded-full tabular-nums ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-slate-200/80 text-slate-700'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-80 shrink-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search post, author, or group..."
            className="w-full pl-9 pr-8 py-2 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-2 focus:ring-teal-500/15 bg-slate-50/50 hover:bg-white transition-all font-medium text-slate-800 placeholder:text-slate-400"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 4. Structured Moderation Data Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 text-[11px] font-bold uppercase tracking-wider">
              <tr>
                <th className="py-3 px-4">Post & Content</th>
                <th className="py-3 px-4">Author</th>
                <th className="py-3 px-4">Group / Topic</th>
                <th className="py-3 px-4">Visibility Status</th>
                <th className="py-3 px-4">Created</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                [1, 2, 3, 4].map((row) => (
                  <tr key={row}>
                    <td colSpan={6} className="py-4 px-4">
                      <div className="h-9 bg-slate-100 animate-pulse rounded-lg w-full" />
                    </td>
                  </tr>
                ))
              ) : posts.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-14 px-4 text-center">
                    <div className="max-w-sm mx-auto space-y-2">
                      <div className="w-11 h-11 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                        {activeTab === 'unpublished' ? (
                          <EyeOff className="w-5 h-5" />
                        ) : (
                          <MessageSquareShare className="w-5 h-5" />
                        )}
                      </div>
                      <p className="text-sm font-bold text-slate-800">
                        {activeTab === 'unpublished'
                          ? 'No unpublished or hidden posts'
                          : activeTab === 'published'
                          ? 'No published feed posts found'
                          : 'No feed posts available'}
                      </p>
                      <p className="text-xs text-slate-500">
                        {searchQuery
                          ? 'No posts match your current search filter.'
                          : activeTab === 'unpublished'
                          ? 'When you unpublish or hide a post from the public Market Feed, it will appear here for review or restoration.'
                          : 'Posts published by verified sellers and buyers on the Market Feed will appear here.'}
                      </p>
                      {(searchQuery || activeTab !== 'all') && (
                        <button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setActiveTab('all');
                          }}
                          className="mt-2 px-3.5 py-1.5 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold transition-colors cursor-pointer"
                        >
                          Show All Posts
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedPosts.map((post) => {
                  const isUnpublished = post.status === 'unpublished';
                  const isStatusBusy = processingId === `status-${post.id}`;
                  const isPinBusy = processingId === `pin-${post.id}`;

                  return (
                    <tr
                      key={post.id}
                      className={`transition-colors ${
                        isUnpublished
                          ? 'bg-amber-50/25 hover:bg-amber-50/45'
                          : 'hover:bg-slate-50/75'
                      }`}
                    >
                      {/* Column 1: Post & Media */}
                      <td className="py-3.5 px-4 max-w-md">
                        <div className="flex items-start gap-3">
                          {(() => {
                            const firstImg = (post.image_urls?.find((u) => u && u.trim()) || post.image_url || '').trim();
                            return firstImg ? (
                              <div className="relative w-11 h-11 shrink-0">
                                <img
                                  src={firstImg}
                                  alt={post.article_title || 'Post media'}
                                  referrerPolicy="no-referrer"
                                  className="w-11 h-11 rounded-lg object-cover border border-slate-200 bg-slate-100"
                                />
                                {post.image_urls && post.image_urls.filter((u) => u && u.trim()).length > 1 && (
                                  <span className="absolute -bottom-1 -right-1 px-1 py-0.2 rounded bg-slate-900/90 text-white text-[9px] font-bold tabular-nums">
                                    +{post.image_urls.filter((u) => u && u.trim()).length - 1}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <div className="w-11 h-11 rounded-lg border border-slate-200 bg-slate-50 text-slate-400 flex items-center justify-center shrink-0">
                                {post.video_url ? (
                                  <Video className="w-4 h-4 text-[#008080]" />
                                ) : (
                                  <FileText className="w-4 h-4" />
                                )}
                              </div>
                            );
                          })()}

                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-slate-900 line-clamp-1">
                                {post.article_title ||
                                  (post.content.length > 52
                                    ? `${post.content.slice(0, 52)}...`
                                    : post.content)}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-600 line-clamp-2 leading-relaxed">
                              {post.content}
                            </p>
                            <div className="flex items-center gap-2 text-[10px] text-slate-400 font-mono tabular-nums pt-0.5">
                              <span>ID: {post.id}</span>
                              {post.image_url && (
                                <span className="inline-flex items-center gap-0.5 font-sans text-slate-500">
                                  · <ImageIcon className="w-3 h-3" /> Image
                                </span>
                              )}
                              {post.video_url && (
                                <span className="inline-flex items-center gap-0.5 font-sans text-slate-500">
                                  · <Video className="w-3 h-3" /> Video
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      {/* Column 2: Author */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          {post.author_avatar?.trim() ? (
                            <img
                              src={post.author_avatar.trim()}
                              alt={post.author_name}
                              referrerPolicy="no-referrer"
                              className="w-7 h-7 rounded-full object-cover border border-slate-200 shrink-0"
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-full bg-teal-50 text-[#008080] flex items-center justify-center font-bold text-[10px] shrink-0">
                              {(post.author_name || 'U').slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-900 truncate max-w-[150px]">
                              {post.author_name || 'Community User'}
                            </p>
                            <p className="text-[10px] text-slate-500 flex items-center gap-1 truncate max-w-[160px]">
                              {post.author_store_name ? (
                                <>
                                  <Store className="w-3 h-3 text-[#008080] shrink-0" />
                                  <span className="truncate">{post.author_store_name}</span>
                                </>
                              ) : (
                                <>
                                  <User className="w-3 h-3 text-slate-400 shrink-0" />
                                  <span className="capitalize">{post.author_role || 'buyer'}</span>
                                </>
                              )}
                            </p>
                          </div>
                        </div>
                      </td>

                      {/* Column 3: Community / Group */}
                      <td className="py-3.5 px-4">
                        <span className="text-xs font-medium text-slate-700">
                          {post.group || post.tag || 'General Discussion'}
                        </span>
                      </td>

                      {/* Column 4: Visibility Status */}
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${
                              isUnpublished
                                ? 'bg-amber-100 text-amber-800 border-amber-200'
                                : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                            }`}
                          >
                            {isUnpublished ? (
                              <>
                                <EyeOff className="w-3 h-3" />
                                <span>Unpublished / Hidden</span>
                              </>
                            ) : (
                              <>
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Published</span>
                              </>
                            )}
                          </span>

                          {post.is_pinned && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-teal-50 text-[#008080] border border-teal-200">
                              <Pin className="w-2.5 h-2.5" />
                              <span>Pinned</span>
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Column 5: Created Date */}
                      <td className="py-3.5 px-4 whitespace-nowrap text-[11px] text-slate-500 font-mono tabular-nums">
                        {formatDate(post.created_at)}
                      </td>

                      {/* Column 6: Actions */}
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {canEdit && (
                            <button
                              type="button"
                              disabled={isStatusBusy}
                              onClick={() => handleToggleStatus(post)}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 ${
                                isUnpublished
                                  ? 'bg-[#008080] hover:bg-[#006666] text-white'
                                  : 'bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-200'
                              }`}
                              title={
                                isUnpublished
                                  ? 'Restore post to public Market Feed'
                                  : 'Unpublish and hide post from public Market Feed'
                              }
                            >
                              {isStatusBusy ? (
                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              ) : isUnpublished ? (
                                <>
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Publish</span>
                                </>
                              ) : (
                                <>
                                  <EyeOff className="w-3.5 h-3.5" />
                                  <span>Unpublish</span>
                                </>
                              )}
                            </button>
                          )}

                          {canEdit && (
                            <button
                              type="button"
                              disabled={isPinBusy}
                              onClick={() => handleTogglePin(post)}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50 ${
                                post.is_pinned
                                  ? 'bg-teal-50 text-[#008080] border border-teal-300 hover:bg-teal-100'
                                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
                              }`}
                              title={post.is_pinned ? 'Unpin post' : 'Pin post to top'}
                            >
                              {isPinBusy ? (
                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              ) : post.is_pinned ? (
                                <>
                                  <PinOff className="w-3.5 h-3.5" />
                                  <span>Unpin</span>
                                </>
                              ) : (
                                <>
                                  <Pin className="w-3.5 h-3.5" />
                                  <span>Pin</span>
                                </>
                              )}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => setPreviewPost(post)}
                            className="p-1.5 rounded-lg text-slate-600 hover:text-[#008080] hover:bg-teal-50 border border-slate-200 transition-colors cursor-pointer shrink-0"
                            title="Inspect full post"
                          >
                            <FileText className="w-3.5 h-3.5" />
                          </button>

                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(post)}
                              className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-50 border border-rose-200 transition-colors cursor-pointer shrink-0"
                              title="Delete post permanently"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
        <PaginationControl
          page={postPagination.page}
          pageSize={postPagination.pageSize}
          totalItems={postPagination.totalItems}
          totalPages={postPagination.totalPages}
          onPageChange={postPagination.setPage}
          onPageSizeChange={postPagination.setPageSize}
          itemLabel="posts"
          loading={isLoading}
          hideWhenEmpty
        />
      </div>

      {/* Preview Modal */}
      {previewPost && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white max-w-xl w-full rounded-2xl shadow-xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <MessageSquareShare className="w-5 h-5 text-[#008080]" />
                <h3 className="font-bold text-slate-900 text-sm">Post Moderation Preview</h3>
              </div>
              <button
                type="button"
                onClick={() => setPreviewPost(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/50 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <p className="text-xs font-bold text-slate-900">{previewPost.author_name}</p>
                  <p className="text-[11px] text-slate-500">
                    {previewPost.group || previewPost.tag || 'General Discussion'} ·{' '}
                    <span className="font-mono tabular-nums">{formatDate(previewPost.created_at)}</span>
                  </p>
                </div>

                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${
                    previewPost.status === 'unpublished'
                      ? 'bg-amber-100 text-amber-800 border-amber-200'
                      : 'bg-emerald-100 text-emerald-800 border-emerald-200'
                  }`}
                >
                  {previewPost.status === 'unpublished' ? (
                    <>
                      <EyeOff className="w-3 h-3" />
                      <span>Unpublished / Hidden</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle2 className="w-3 h-3" />
                      <span>Published</span>
                    </>
                  )}
                </span>
              </div>

              {previewPost.article_title && (
                <h4 className="text-base font-bold text-slate-900">
                  {previewPost.article_title}
                </h4>
              )}

              <div className="p-3.5 bg-slate-50 rounded-xl border border-slate-200/80 text-xs text-slate-700 leading-relaxed whitespace-pre-line">
                {previewPost.content}
              </div>

              {previewPost.image_urls && previewPost.image_urls.filter((u) => u && u.trim()).length > 1 ? (
                <div className="grid grid-cols-2 gap-2">
                  {previewPost.image_urls
                    .filter((u) => u && u.trim())
                    .map((imgUrl, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100 h-40"
                      >
                        <img
                          src={imgUrl.trim()}
                          alt={`Post attachment ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                    ))}
                </div>
              ) : previewPost.image_url?.trim() ? (
                <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-100 max-h-64">
                  <img
                    src={previewPost.image_url.trim()}
                    alt={previewPost.article_title || 'Post attachment'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain max-h-64"
                  />
                </div>
              ) : null}

              {previewPost.video_url && (
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs text-slate-600 flex items-center gap-2">
                  <Video className="w-4 h-4 text-[#008080]" />
                  <span className="truncate font-mono">{previewPost.video_url}</span>
                </div>
              )}
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
              <div>
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(previewPost)}
                    className="px-3 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 border border-rose-200 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2">
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => handleTogglePin(previewPost)}
                    className="px-3.5 py-2 text-xs font-bold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer"
                  >
                    {previewPost.is_pinned ? (
                      <>
                        <PinOff className="w-3.5 h-3.5 text-[#008080]" />
                        <span>Unpin</span>
                      </>
                    ) : (
                      <>
                        <Pin className="w-3.5 h-3.5 text-[#008080]" />
                        <span>Pin Post</span>
                      </>
                    )}
                  </button>
                )}

                {canEdit && (
                  <button
                    type="button"
                    onClick={() => handleToggleStatus(previewPost)}
                    className={`px-4 py-2 text-xs font-bold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer ${
                      previewPost.status === 'unpublished'
                        ? 'bg-[#008080] hover:bg-[#006666] text-white'
                        : 'bg-amber-500 hover:bg-amber-600 text-white'
                    }`}
                  >
                    {previewPost.status === 'unpublished' ? (
                      <>
                        <Eye className="w-3.5 h-3.5" />
                        <span>Publish Post</span>
                      </>
                    ) : (
                      <>
                        <EyeOff className="w-3.5 h-3.5" />
                        <span>Unpublish / Hide</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white max-w-md w-full rounded-2xl shadow-xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-rose-100 bg-rose-50/50 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Delete Feed Post Permanently?</h3>
                <p className="text-xs text-rose-600 mt-0.5">This action cannot be undone.</p>
              </div>
            </div>

            <div className="p-5 space-y-3 text-xs text-slate-600">
              <p>
                Are you sure you want to permanently remove this post by{' '}
                <strong className="text-slate-900">{deleteTarget.author_name}</strong>?
              </p>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-slate-700 line-clamp-3">
                {deleteTarget.article_title
                  ? `${deleteTarget.article_title} — `
                  : ''}
                {deleteTarget.content}
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs transition-colors flex items-center gap-1.5 cursor-pointer"
              >
                {isDeleting ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Trash2 className="w-3.5 h-3.5" />
                )}
                <span>Permanently Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
