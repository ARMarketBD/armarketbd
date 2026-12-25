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
import { Button } from '../../ui/button';
import { cn } from '../../../lib/utils';
import { Input } from '../../ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../../ui/table';
import { Dialog, DialogContent, DialogTitle } from '../../ui/dialog';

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
      <div className="bg-card rounded-2xl p-5 border border-border shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/8 text-primary flex items-center justify-center shrink-0">
            <MessageSquareShare className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-foreground tracking-tight">
              Manage Feed Posts
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Review, hide/unpublish, pin, or permanently remove seller and buyer community posts without affecting live feed integrity.
            </p>
          </div>
        </div>

        <Button
          type="button"
          onClick={() => fetchPosts()}
          disabled={isLoading}
          variant="secondary" className="self-start sm:self-auto"
        >
          <RefreshCw
            data-icon="inline-start" className={cn(isLoading ? 'animate-spin' : '')}
          />
          <span>Refresh</span>
        </Button>
      </div>

      {/* 2. Summary Stats Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-card p-4 rounded-xl border border-border shadow-2xs">
          <p className="text-xs font-semibold text-muted-foreground">Total Feed Posts</p>
          <p className="text-2xl font-extrabold text-foreground tabular-nums mt-1">
            {stats.total}
          </p>
          <span className="text-[11px] text-muted-foreground">All community & seller posts</span>
        </div>

        <div className="bg-success/4 p-4 rounded-xl border border-success/20 shadow-2xs">
          <p className="text-xs font-semibold text-success">Published</p>
          <p className="text-2xl font-extrabold text-success tabular-nums mt-1">
            {stats.published}
          </p>
          <span className="text-[11px] text-success font-medium">
            Visible on public Market Feed
          </span>
        </div>

        <div className="bg-warning/4 p-4 rounded-xl border border-warning/20 shadow-2xs">
          <p className="text-xs font-semibold text-warning">Unpublished / Hidden</p>
          <p className="text-2xl font-extrabold text-warning tabular-nums mt-1">
            {stats.unpublished}
          </p>
          <span className="text-[11px] text-warning font-medium">
            Hidden from public feed
          </span>
        </div>

        <div className="bg-primary/4 p-4 rounded-xl border border-primary/20 shadow-2xs">
          <p className="text-xs font-semibold text-primary">Pinned Posts</p>
          <p className="text-2xl font-extrabold text-primary tabular-nums mt-1">
            {stats.pinned}
          </p>
          <span className="text-[11px] text-primary font-medium">
            Prioritized at top of stream
          </span>
        </div>
      </div>

      {/* 3. Status Filter Tabs & Search Toolbar */}
      <div className="bg-card rounded-2xl p-3 border border-border shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div
          className="flex items-center gap-1.5 overflow-x-auto pb-1 lg:pb-0 scrollbar-none"
          role="tablist"
          aria-label="Feed post visibility filter"
        >
          {statusTabs.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <Button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setActiveTab(tab.key)}
                variant={isActive ? 'default' : 'ghost'}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] font-black px-1.5 py-0.5 rounded-full tabular-nums ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-accent text-foreground'
                  }`}
                >
                  {tab.count}
                </span>
              </Button>
            );
          })}
        </div>

        <div className="relative w-full lg:w-80 shrink-0">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search post, author, or group..."
            className="pl-9 pr-8"
          />
          {searchQuery && (
            <Button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              variant="ghost" size="icon" className="absolute right-2.5 top-1/2 -translate-y-1/2"
            >
              <X />
            </Button>
          )}
        </div>
      </div>

      {/* 4. Structured Moderation Data Table */}
      <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Post & Content</TableHead>
                <TableHead>Author</TableHead>
                <TableHead>Group / Topic</TableHead>
                <TableHead>Visibility Status</TableHead>
                <TableHead>Created</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                [1, 2, 3, 4].map((row) => (
                  <TableRow key={row}>
                    <TableCell colSpan={6} className="whitespace-normal">
                      <div className="h-9 bg-muted animate-pulse rounded-lg w-full" />
                    </TableCell>
                  </TableRow>
                ))
              ) : posts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center whitespace-normal">
                    <div className="max-w-sm mx-auto space-y-2">
                      <div className="w-11 h-11 rounded-xl bg-muted text-muted-foreground flex items-center justify-center mx-auto">
                        {activeTab === 'unpublished' ? (
                          <EyeOff className="w-5 h-5" />
                        ) : (
                          <MessageSquareShare className="w-5 h-5" />
                        )}
                      </div>
                      <p className="text-sm font-bold text-foreground">
                        {activeTab === 'unpublished'
                          ? 'No unpublished or hidden posts'
                          : activeTab === 'published'
                          ? 'No published feed posts found'
                          : 'No feed posts available'}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {searchQuery
                          ? 'No posts match your current search filter.'
                          : activeTab === 'unpublished'
                          ? 'When you unpublish or hide a post from the public Market Feed, it will appear here for review or restoration.'
                          : 'Posts published by verified sellers and buyers on the Market Feed will appear here.'}
                      </p>
                      {(searchQuery || activeTab !== 'all') && (
                        <Button
                          type="button"
                          onClick={() => {
                            setSearchQuery('');
                            setActiveTab('all');
                          }}
                          size="sm" className="mt-2"
                        >
                          Show All Posts
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                paginatedPosts.map((post) => {
                  const isUnpublished = post.status === 'unpublished';
                  const isStatusBusy = processingId === `status-${post.id}`;
                  const isPinBusy = processingId === `pin-${post.id}`;

                  return (
                    <TableRow
                      key={post.id}
                    >
                      {/* Column 1: Post & Media */}
                      <TableCell className="max-w-md whitespace-normal">
                        <div className="flex items-start gap-3">
                          {(() => {
                            const firstImg = (post.image_urls?.find((u) => u && u.trim()) || post.image_url || '').trim();
                            return firstImg ? (
                              <div className="relative w-11 h-11 shrink-0">
                                <img
                                  src={firstImg}
                                  alt={post.article_title || 'Post media'}
                                  referrerPolicy="no-referrer"
                                  className="w-11 h-11 rounded-lg object-cover border border-border bg-muted"
                                />
                                {post.image_urls && post.image_urls.filter((u) => u && u.trim()).length > 1 && (
                                  <span className="absolute -bottom-1 -right-1 px-1 py-0.2 rounded bg-black/90 text-white text-[9px] font-bold tabular-nums">
                                    +{post.image_urls.filter((u) => u && u.trim()).length - 1}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <div className="w-11 h-11 rounded-lg border border-border bg-muted text-muted-foreground flex items-center justify-center shrink-0">
                                {post.video_url ? (
                                  <Video className="w-4 h-4 text-primary" />
                                ) : (
                                  <FileText className="w-4 h-4" />
                                )}
                              </div>
                            );
                          })()}

                          <div className="min-w-0 space-y-0.5">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-bold text-foreground line-clamp-1">
                                {post.article_title ||
                                  (post.content.length > 52
                                    ? `${post.content.slice(0, 52)}...`
                                    : post.content)}
                              </span>
                            </div>
                            <p className="text-[11px] text-muted-foreground line-clamp-2 leading-relaxed">
                              {post.content}
                            </p>
                            <div className="flex items-center gap-2 text-[10px] text-muted-foreground font-mono tabular-nums pt-0.5">
                              <span>ID: {post.id}</span>
                              {post.image_url && (
                                <span className="inline-flex items-center gap-0.5 font-sans text-muted-foreground">
                                  · <ImageIcon className="w-3 h-3" /> Image
                                </span>
                              )}
                              {post.video_url && (
                                <span className="inline-flex items-center gap-0.5 font-sans text-muted-foreground">
                                  · <Video className="w-3 h-3" /> Video
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </TableCell>

                      {/* Column 2: Author */}
                      <TableCell className="whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          {post.author_avatar?.trim() ? (
                            <img
                              src={post.author_avatar.trim()}
                              alt={post.author_name}
                              referrerPolicy="no-referrer"
                              className="w-7 h-7 rounded-full object-cover border border-border shrink-0"
                            />
                          ) : (
                            <div className="w-7 h-7 rounded-full bg-primary/8 text-primary flex items-center justify-center font-bold text-[10px] shrink-0">
                              {(post.author_name || 'U').slice(0, 2).toUpperCase()}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-foreground truncate max-w-[150px]">
                              {post.author_name || 'Community User'}
                            </p>
                            <p className="text-[10px] text-muted-foreground flex items-center gap-1 truncate max-w-[160px]">
                              {post.author_store_name ? (
                                <>
                                  <Store className="w-3 h-3 text-primary shrink-0" />
                                  <span className="truncate">{post.author_store_name}</span>
                                </>
                              ) : (
                                <>
                                  <User className="w-3 h-3 text-muted-foreground shrink-0" />
                                  <span className="capitalize">{post.author_role || 'buyer'}</span>
                                </>
                              )}
                            </p>
                          </div>
                        </div>
                      </TableCell>

                      {/* Column 3: Community / Group */}
                      <TableCell className="whitespace-normal">
                        <span className="text-xs font-medium text-foreground">
                          {post.group || post.tag || 'General Discussion'}
                        </span>
                      </TableCell>

                      {/* Column 4: Visibility Status */}
                      <TableCell className="whitespace-nowrap">
                        <div className="flex flex-col items-start gap-1">
                          <span
                            className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${
                              isUnpublished
                                ? 'bg-warning/14 text-warning border-warning/30'
                                : 'bg-success/14 text-success border-success/30'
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
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold bg-primary/8 text-primary border border-primary/30">
                              <Pin className="w-2.5 h-2.5" />
                              <span>Pinned</span>
                            </span>
                          )}
                        </div>
                      </TableCell>

                      {/* Column 5: Created Date */}
                      <TableCell className="whitespace-nowrap text-muted-foreground font-mono tabular-nums">
                        {formatDate(post.created_at)}
                      </TableCell>

                      {/* Column 6: Actions */}
                      <TableCell className="text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {canEdit && (
                            <Button
                              type="button"
                              disabled={isStatusBusy}
                              onClick={() => handleToggleStatus(post)}
                              variant={isUnpublished ? 'default' : 'outline'} size="sm"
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
                            </Button>
                          )}

                          {canEdit && (
                            <Button
                              type="button"
                              disabled={isPinBusy}
                              onClick={() => handleTogglePin(post)}
                              variant="outline" size="sm"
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
                            </Button>
                          )}

                          <Button
                            type="button"
                            onClick={() => setPreviewPost(post)}
                            variant="outline" size="icon-sm" aria-label="Inspect full post"
                            title="Inspect full post"
                          >
                            <FileText />
                          </Button>

                          {canDelete && (
                            <Button
                              type="button"
                              onClick={() => setDeleteTarget(post)}
                              variant="destructive" size="icon-sm" aria-label="Delete post permanently"
                              title="Delete post permanently"
                            >
                              <Trash2 />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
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
        <Dialog open onOpenChange={(open) => !open && setPreviewPost(null)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block p-0 sm:max-w-xl max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <div className="p-5 border-b border-border flex items-center justify-between bg-muted">
              <div className="flex items-center gap-2">
                <MessageSquareShare className="w-5 h-5 text-primary" />
                <DialogTitle className="font-bold text-foreground text-sm">Post Moderation Preview</DialogTitle>
              </div>
              <Button
                type="button"
                onClick={() => setPreviewPost(null)}
                variant="ghost" size="icon-xs"
              >
                <X />
              </Button>
            </div>

            <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <p className="text-xs font-bold text-foreground">{previewPost.author_name}</p>
                  <p className="text-[11px] text-muted-foreground">
                    {previewPost.group || previewPost.tag || 'General Discussion'} ·{' '}
                    <span className="font-mono tabular-nums">{formatDate(previewPost.created_at)}</span>
                  </p>
                </div>

                <span
                  className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-[11px] font-bold border ${
                    previewPost.status === 'unpublished'
                      ? 'bg-warning/14 text-warning border-warning/30'
                      : 'bg-success/14 text-success border-success/30'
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
                <h4 className="text-base font-bold text-foreground">
                  {previewPost.article_title}
                </h4>
              )}

              <div className="p-3.5 bg-muted rounded-xl border border-border text-xs text-foreground leading-relaxed whitespace-pre-line">
                {previewPost.content}
              </div>

              {previewPost.image_urls && previewPost.image_urls.filter((u) => u && u.trim()).length > 1 ? (
                <div className="grid grid-cols-2 gap-2">
                  {previewPost.image_urls
                    .filter((u) => u && u.trim())
                    .map((imgUrl, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl overflow-hidden border border-border bg-muted h-40"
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
                <div className="rounded-xl overflow-hidden border border-border bg-muted max-h-64">
                  <img
                    src={previewPost.image_url.trim()}
                    alt={previewPost.article_title || 'Post attachment'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain max-h-64"
                  />
                </div>
              ) : null}

              {previewPost.video_url && (
                <div className="p-3 bg-muted rounded-xl border border-border text-xs text-muted-foreground flex items-center gap-2">
                  <Video className="w-4 h-4 text-primary" />
                  <span className="truncate font-mono">{previewPost.video_url}</span>
                </div>
              )}
            </div>

            <div className="p-4 bg-muted border-t border-border flex items-center justify-between gap-2 flex-wrap">
              <div>
                {canDelete && (
                  <Button
                    type="button"
                    onClick={() => setDeleteTarget(previewPost)}
                    variant="destructive"
                  >
                    <Trash2 data-icon="inline-start" />
                    <span>Delete</span>
                  </Button>
                )}
              </div>

              <div className="flex items-center gap-2">
                {canEdit && (
                  <Button
                    type="button"
                    onClick={() => handleTogglePin(previewPost)}
                    variant="outline"
                  >
                    {previewPost.is_pinned ? (
                      <>
                        <PinOff className="w-3.5 h-3.5 text-primary" />
                        <span>Unpin</span>
                      </>
                    ) : (
                      <>
                        <Pin className="w-3.5 h-3.5 text-primary" />
                        <span>Pin Post</span>
                      </>
                    )}
                  </Button>
                )}

                {canEdit && (
                  <Button
                    type="button"
                    onClick={() => handleToggleStatus(previewPost)}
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
                  </Button>
                )}
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <Dialog open onOpenChange={(open) => !open && setDeleteTarget(null)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block p-0 sm:max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <div className="p-5 border-b border-destructive/20 bg-destructive/4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-destructive/14 text-destructive flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <DialogTitle className="font-bold text-foreground text-sm">Delete Feed Post Permanently?</DialogTitle>
                <p className="text-xs text-destructive mt-0.5">This action cannot be undone.</p>
              </div>
            </div>

            <div className="p-5 space-y-3 text-xs text-muted-foreground">
              <p>
                Are you sure you want to permanently remove this post by{' '}
                <strong className="text-foreground">{deleteTarget.author_name}</strong>?
              </p>
              <div className="p-3 bg-muted rounded-xl border border-border text-foreground line-clamp-3">
                {deleteTarget.article_title
                  ? `${deleteTarget.article_title} — `
                  : ''}
                {deleteTarget.content}
              </div>
            </div>

            <div className="p-4 bg-muted border-t border-border flex items-center justify-end gap-2">
              <Button
                type="button"
                onClick={() => setDeleteTarget(null)}
                variant="ghost"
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
                  <RefreshCw data-icon="inline-start" className="animate-spin" />
                ) : (
                  <Trash2 data-icon="inline-start" />
                )}
                <span>Permanently Delete</span>
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};
