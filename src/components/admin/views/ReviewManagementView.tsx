import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Star,
  Search,
  Eye,
  EyeOff,
  MessageSquare,
  Trash2,
  AlertTriangle,
  RefreshCw,
  ShieldCheck,
  Store,
  CheckCircle2,
  X,
  Send,
  HelpCircle,
  Filter,
} from 'lucide-react';
import { usePagination } from '../../../hooks/usePagination';
import { PaginationControl } from '../../PaginationControl';
import { useAuth } from '../../../context/AuthContext';
import { hasModuleActionPermission } from '../../../utils/rbacCatalog';
import { Button } from '../../ui/button';
import { cn } from '../../../lib/utils';
import { Input } from '../../ui/input';
import { Textarea } from '../../ui/textarea';
import { Dialog, DialogContent, DialogTitle } from '../../ui/dialog';

interface ReviewItem {
  id: string;
  user_id: string;
  user_name?: string;
  user_email?: string;
  user_avatar?: string;
  product_id: string;
  product_title?: string;
  product_image?: string;
  seller_id?: string;
  seller_name?: string;
  order_id: string;
  rating: number;
  comment?: string;
  image_urls?: string[];
  status?: 'published' | 'unpublished';
  seller_reply?: string;
  seller_reply_at?: string;
  admin_reply?: string;
  admin_reply_at?: string;
  created_at: string;
  updated_at: string;
}

interface ReviewStats {
  total: number;
  published: number;
  unpublished: number;
  averageRating: number;
  withAdminReply: number;
  withSellerReply: number;
}

interface ReviewManagementViewProps {
  onShowToast: (msg: string) => void;
}

export const ReviewManagementView: React.FC<ReviewManagementViewProps> = ({ onShowToast }) => {
  const { user } = useAuth();
  const canEdit = hasModuleActionPermission(user, 'review-rating', 'edit');
  const canReply = hasModuleActionPermission(user, 'review-rating', 'reply');
  const canDelete = hasModuleActionPermission(user, 'review-rating', 'delete');
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [stats, setStats] = useState<ReviewStats>({
    total: 0,
    published: 0,
    unpublished: 0,
    averageRating: 5.0,
    withAdminReply: 0,
    withSellerReply: 0,
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [ratingFilter, setRatingFilter] = useState<string>('all');

  // Reply Modal State
  const [replyModalReview, setReplyModalReview] = useState<ReviewItem | null>(null);
  const [replyText, setReplyText] = useState<string>('');
  const [isSubmittingReply, setIsSubmittingReply] = useState<boolean>(false);

  // Delete Modal State
  const [deleteModalReview, setDeleteModalReview] = useState<ReviewItem | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  // Toggle status loading state per review id
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const fetchReviews = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.append('q', searchQuery.trim());
      if (statusFilter !== 'all') params.append('status', statusFilter);
      if (ratingFilter !== 'all') params.append('rating', ratingFilter);

      const res = await fetch(`/api/admin/reviews?${params.toString()}`, {
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setReviews(data.reviews || []);
        if (data.stats) {
          setStats(data.stats);
        }
      } else {
        onShowToast(data.error || 'Failed to load reviews');
      }
    } catch (err) {
      console.error('Error fetching admin reviews:', err);
      onShowToast('Network error loading reviews.');
    } finally {
      setIsLoading(false);
    }
  }, [searchQuery, statusFilter, ratingFilter, onShowToast]);

  useEffect(() => {
    fetchReviews();
  }, [fetchReviews]);

  const reviewPagination = usePagination({
    totalItems: reviews.length,
    resetKey: [searchQuery, statusFilter, ratingFilter],
  });
  const paginatedReviews = reviewPagination.paginateItems(reviews);

  // Handle status toggle (Published vs Unpublished)
  const handleToggleStatus = async (review: ReviewItem) => {
    const nextStatus = review.status === 'unpublished' ? 'published' : 'unpublished';
    setTogglingId(review.id);
    try {
      const res = await fetch(`/api/admin/reviews/${review.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setReviews((prev) =>
          prev.map((r) => (r.id === review.id ? { ...r, status: nextStatus } : r))
        );
        onShowToast(
          nextStatus === 'unpublished'
            ? 'Review unpublished: Completely hidden from public product page.'
            : 'Review published: Now visible to public customers.'
        );
        // Refresh counts
        fetchReviews();
      } else {
        onShowToast(data.error || 'Failed to update review status');
      }
    } catch (err) {
      console.error('Error toggling status:', err);
      onShowToast('Network error updating status.');
    } finally {
      setTogglingId(null);
    }
  };

  // Open Reply Modal
  const handleOpenReplyModal = (review: ReviewItem) => {
    setReplyModalReview(review);
    setReplyText(review.admin_reply || '');
  };

  // Submit Admin Reply
  const handleSubmitReply = async () => {
    if (!replyModalReview || !replyText.trim()) return;
    setIsSubmittingReply(true);
    try {
      const res = await fetch(`/api/admin/reviews/${replyModalReview.id}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ reply: replyText.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        onShowToast('Official admin response published successfully!');
        setReviews((prev) =>
          prev.map((r) =>
            r.id === replyModalReview.id
              ? { ...r, admin_reply: replyText.trim(), admin_reply_at: new Date().toISOString() }
              : r
          )
        );
        setReplyModalReview(null);
        setReplyText('');
      } else {
        onShowToast(data.error || 'Failed to submit admin reply');
      }
    } catch (err) {
      console.error('Error submitting reply:', err);
      onShowToast('Network error posting reply.');
    } finally {
      setIsSubmittingReply(false);
    }
  };

  // Confirm Delete Review
  const handleDeleteReview = async () => {
    if (!deleteModalReview) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`/api/admin/reviews/${deleteModalReview.id}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
      });
      const data = await res.json();
      if (res.ok && data.success) {
        onShowToast('Review has been permanently deleted.');
        setReviews((prev) => prev.filter((r) => r.id !== deleteModalReview.id));
        setDeleteModalReview(null);
        fetchReviews();
      } else {
        onShowToast(data.error || 'Failed to delete review');
      }
    } catch (err) {
      console.error('Error deleting review:', err);
      onShowToast('Network error deleting review.');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 1. Header & Title Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-card p-6 rounded-2xl border border-border shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-primary/8 text-primary flex items-center justify-center font-bold">
              <Star className="w-5 h-5 fill-primary" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-foreground font-display">
                Reviews & Ratings Management Hub
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Centralized platform moderation: reply to reviews, toggle public visibility, or permanently delete inappropriate content.
              </p>
            </div>
          </div>
        </div>
        <Button
          type="button"
          onClick={() => fetchReviews()}
          disabled={isLoading}
          variant="secondary" className="self-start sm:self-auto"
        >
          <RefreshCw data-icon="inline-start" className={cn(isLoading ? 'animate-spin' : '')} />
          <span>Refresh</span>
        </Button>
      </div>

      {/* 2. Top Summary Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <div className="bg-card p-4 rounded-xl border border-border shadow-2xs">
          <p className="text-xs font-semibold text-muted-foreground">Total Reviews</p>
          <p className="text-2xl font-extrabold text-foreground font-display mt-1">{stats.total}</p>
          <span className="text-[10px] text-muted-foreground">All submissions</span>
        </div>
        <div className="bg-success/4 p-4 rounded-xl border border-success/20 shadow-2xs">
          <p className="text-xs font-semibold text-success">Published</p>
          <p className="text-2xl font-extrabold text-success font-display mt-1">{stats.published}</p>
          <span className="text-[10px] text-success font-medium">Visible to public</span>
        </div>
        <div className="bg-warning/4 p-4 rounded-xl border border-warning/20 shadow-2xs">
          <p className="text-xs font-semibold text-warning">Unpublished (Hidden)</p>
          <p className="text-2xl font-extrabold text-warning font-display mt-1">{stats.unpublished}</p>
          <span className="text-[10px] text-warning font-medium">Hidden from customers</span>
        </div>
        <div className="bg-primary/4 p-4 rounded-xl border border-primary/20 shadow-2xs">
          <p className="text-xs font-semibold text-primary">Average Rating</p>
          <div className="flex items-center gap-1.5 mt-1">
            <span className="text-2xl font-extrabold text-primary font-display">{stats.averageRating}</span>
            <Star className="w-5 h-5 fill-primary text-primary" />
          </div>
          <span className="text-[10px] text-primary font-medium">Marketplace score</span>
        </div>
        <div className="bg-card p-4 rounded-xl border border-border shadow-2xs col-span-2 sm:col-span-1">
          <p className="text-xs font-semibold text-muted-foreground">Replied</p>
          <p className="text-2xl font-extrabold text-foreground font-display mt-1">
            {stats.withAdminReply + stats.withSellerReply}
          </p>
          <span className="text-[10px] text-muted-foreground">
            {stats.withAdminReply} admin / {stats.withSellerReply} seller
          </span>
        </div>
      </div>

      {/* 3. Search & Filter Bar */}
      <div className="bg-card p-4 rounded-2xl border border-border shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
          <Input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by product, customer, order ID, or review text..."
            className="pl-9"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 bg-muted px-2 py-1.5 rounded-xl border border-border text-xs">
            <Filter className="w-3.5 h-3.5 text-muted-foreground" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-transparent text-xs font-semibold text-foreground focus:outline-hidden cursor-pointer"
            >
              <option value="all">All Statuses</option>
              <option value="published">Published (Visible)</option>
              <option value="unpublished">Unpublished (Hidden)</option>
            </select>
          </div>

          <div className="flex items-center gap-1 bg-muted px-2 py-1.5 rounded-xl border border-border text-xs">
            <Star className="w-3.5 h-3.5 text-muted-foreground" />
            <select
              value={ratingFilter}
              onChange={(e) => setRatingFilter(e.target.value)}
              className="bg-transparent text-xs font-semibold text-foreground focus:outline-hidden cursor-pointer"
            >
              <option value="all">All Ratings</option>
              <option value="5">5 Stars</option>
              <option value="4">4 Stars</option>
              <option value="3">3 Stars</option>
              <option value="2">2 Stars</option>
              <option value="1">1 Star</option>
            </select>
          </div>
        </div>
      </div>

      {/* 4. Reviews List */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-36 bg-muted animate-pulse rounded-2xl w-full" />
          ))}
        </div>
      ) : reviews.length === 0 ? (
        <div className="bg-card border border-dashed border-border rounded-2xl p-12 text-center space-y-3">
          <div className="w-12 h-12 bg-muted text-muted-foreground flex items-center justify-center rounded-2xl mx-auto">
            <Star className="w-6 h-6" />
          </div>
          <h3 className="font-bold text-foreground text-sm">No reviews found</h3>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
            {searchQuery || statusFilter !== 'all' || ratingFilter !== 'all'
              ? 'No reviews match your current search and filter criteria. Try adjusting your filters.'
              : 'No customer reviews have been submitted yet.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3.5">
          {paginatedReviews.map((rev) => {
            const isUnpublished = rev.status === 'unpublished';
            const isTogglingThis = togglingId === rev.id;

            return (
              <div
                key={rev.id}
                className={`bg-card rounded-2xl border transition-all p-5 shadow-xs ${
                  isUnpublished ? 'border-warning/30 bg-warning/4' : 'border-border hover:border-border'
                }`}
              >
                {/* Header row: Product & Customer info + Status Badge */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-border">
                  <div className="flex items-start gap-3">
                    <img
                      src={
                        rev.product_image?.trim() ||
                        'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=100&q=80'
                      }
                      alt={rev.product_title || 'Product'}
                      className="w-12 h-12 rounded-xl object-cover border border-border shrink-0 bg-muted"
                    />
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-foreground text-sm">{rev.product_title || 'Product Item'}</h3>
                        <span className="text-[10px] bg-muted text-muted-foreground font-mono px-2 py-0.5 rounded-md">
                          Order {rev.order_id}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground mt-1 flex-wrap">
                        <span className="font-medium text-foreground">{rev.user_name || 'Customer'}</span>
                        {rev.user_email && <span className="text-muted-foreground">({rev.user_email})</span>}
                        <span>•</span>
                        <span className="flex items-center gap-1 text-muted-foreground">
                          <Store className="w-3 h-3 text-primary" />
                          <span>Seller: {rev.seller_name || rev.seller_id || 'Merchant'}</span>
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                    {/* Status Badge */}
                    <span
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                        isUnpublished
                          ? 'bg-warning/14 text-warning border border-warning/30'
                          : 'bg-success/14 text-success border border-success/30'
                      }`}
                    >
                      {isUnpublished ? (
                        <>
                          <EyeOff className="w-3 h-3 text-warning" />
                          <span>Unpublished (Hidden)</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3 h-3 text-success" />
                          <span>Published</span>
                        </>
                      )}
                    </span>

                    <span className="text-[11px] text-muted-foreground font-medium">
                      {new Date(rev.created_at).toLocaleDateString([], {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  </div>
                </div>

                {/* Rating & Comment Body */}
                <div className="py-3 space-y-2">
                  <div className="flex items-center gap-1.5">
                    <div className="flex items-center">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <Star
                          key={star}
                          className={`w-4 h-4 ${
                            star <= rev.rating ? 'fill-rating text-rating' : 'text-muted-foreground'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-xs font-bold text-foreground">{rev.rating}.0 / 5.0</span>
                  </div>

                  <p className="text-xs text-foreground leading-relaxed font-normal bg-muted p-3 rounded-xl border border-border">
                    {rev.comment || <span className="italic text-muted-foreground">No written text feedback provided.</span>}
                  </p>

                  {/* Uploaded Customer Photos */}
                  {Array.isArray(rev.image_urls) && rev.image_urls.filter((u) => u && u.trim()).length > 0 && (
                    <div className="flex items-center gap-2 pt-1 flex-wrap">
                      {rev.image_urls
                        .filter((u) => u && u.trim())
                        .map((imgUrl, imgIdx) => (
                          <a
                            key={imgIdx}
                            href={imgUrl.trim()}
                            target="_blank"
                            rel="noreferrer"
                            className="relative group rounded-lg overflow-hidden border border-border w-14 h-14 bg-muted"
                          >
                            <img src={imgUrl.trim()} alt={`Review photo ${imgIdx + 1}`} className="w-full h-full object-cover" />
                          </a>
                        ))}
                    </div>
                  )}
                </div>

                {/* Replies Thread Section */}
                {(rev.seller_reply || rev.admin_reply) && (
                  <div className="mt-2 space-y-2 pt-2 border-t border-border text-xs">
                    {rev.seller_reply && (
                      <div className="bg-primary/5 border border-primary/20 rounded-xl p-3 flex items-start gap-2.5">
                        <Store className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                        <div className="flex-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-primary text-[11px]">
                              Seller Reply ({rev.seller_name || 'Store'})
                            </span>
                            {rev.seller_reply_at && (
                              <span className="text-[10px] text-primary font-medium">
                                {new Date(rev.seller_reply_at).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                          <p className="text-foreground mt-1">{rev.seller_reply}</p>
                        </div>
                      </div>
                    )}

                    {rev.admin_reply && (
                      <div className="bg-info/5 border border-info/20 rounded-xl p-3 flex items-start gap-2.5">
                        <ShieldCheck className="w-4 h-4 text-info shrink-0 mt-0.5" />
                        <div className="flex-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-info text-[11px]">Official AR Market Platform Reply</span>
                            {rev.admin_reply_at && (
                              <span className="text-[10px] text-info font-medium">
                                {new Date(rev.admin_reply_at).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                          <p className="text-foreground mt-1">{rev.admin_reply}</p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Bottom Action Buttons: Full Admin Control */}
                <div className="mt-3 pt-3 border-t border-border flex items-center justify-between flex-wrap gap-2">
                  <div className="text-[11px] text-muted-foreground">
                    Review ID: <span className="font-mono text-muted-foreground">{rev.id}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* 1. Toggle Published / Unpublished */}
                    {canEdit && (
                      <Button
                        type="button"
                        disabled={isTogglingThis}
                        onClick={() => handleToggleStatus(rev)}
                        variant={isUnpublished ? 'default' : 'outline'} size="sm"
                      >
                        {isTogglingThis ? (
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

                    {/* 2. Admin Reply Button */}
                    {canReply && (
                      <Button
                        type="button"
                        onClick={() => handleOpenReplyModal(rev)}
                        size="sm"
                      >
                        <MessageSquare data-icon="inline-start" />
                        <span>{rev.admin_reply ? 'Edit Admin Reply' : 'Admin Reply'}</span>
                      </Button>
                    )}

                    {/* 3. Delete Review Button */}
                    {canDelete && (
                      <Button
                        type="button"
                        onClick={() => setDeleteModalReview(rev)}
                        variant="destructive" size="sm"
                      >
                        <Trash2 data-icon="inline-start" />
                        <span>Delete</span>
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          <div className="bg-card rounded-2xl border border-border shadow-xs overflow-hidden">
            <PaginationControl
              page={reviewPagination.page}
              pageSize={reviewPagination.pageSize}
              totalItems={reviewPagination.totalItems}
              totalPages={reviewPagination.totalPages}
              onPageChange={reviewPagination.setPage}
              onPageSizeChange={reviewPagination.setPageSize}
              itemLabel="reviews"
              loading={isLoading}
              hideWhenEmpty
              className="border-t-0"
            />
          </div>
        </div>
      )}

      {/* Reply Modal */}
      {replyModalReview && (
        <Dialog open onOpenChange={(open) => !open && setReplyModalReview(null)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block p-0 sm:max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <div className="p-5 border-b border-border flex items-center justify-between bg-muted">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-primary" />
                <DialogTitle className="font-bold text-foreground text-sm">Official Admin Response</DialogTitle>
              </div>
              <Button
                type="button"
                onClick={() => setReplyModalReview(null)}
                variant="ghost" size="icon-xs"
              >
                <X />
              </Button>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-3 bg-muted rounded-xl border border-border text-xs space-y-1">
                <p className="font-bold text-foreground">{replyModalReview.product_title}</p>
                <p className="text-muted-foreground">
                  Customer: <span className="font-semibold">{replyModalReview.user_name}</span> • Rating:{' '}
                  <span className="font-semibold">{replyModalReview.rating}★</span>
                </p>
                <p className="text-muted-foreground italic mt-1">&ldquo;{replyModalReview.comment || 'No comment text'}&rdquo;</p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-foreground block">
                  Official Platform Response Text
                </label>
                <Textarea
                  rows={4}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write an official message from AR Market BD Admin team..."
                />
                <span className="text-[10px] text-muted-foreground block text-right">
                  {replyText.length} characters
                </span>
              </div>
            </div>

            <div className="p-4 bg-muted border-t border-border flex items-center justify-end gap-2">
              <Button
                type="button"
                onClick={() => setReplyModalReview(null)}
                variant="ghost"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={isSubmittingReply || !replyText.trim()}
                onClick={handleSubmitReply}
              >
                {isSubmittingReply ? (
                  <RefreshCw data-icon="inline-start" className="animate-spin" />
                ) : (
                  <Send data-icon="inline-start" />
                )}
                <span>Save & Publish Reply</span>
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}

      {/* Delete Confirmation Modal */}
      {deleteModalReview && (
        <Dialog open onOpenChange={(open) => !open && setDeleteModalReview(null)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block p-0 sm:max-w-md max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <div className="p-5 border-b border-destructive/20 bg-destructive/4 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-destructive/14 text-destructive flex items-center justify-center font-bold shrink-0">
                <AlertTriangle className="w-5 h-5 text-destructive" />
              </div>
              <div>
                <DialogTitle className="font-bold text-foreground text-sm">Delete Review Permanently?</DialogTitle>
                <p className="text-xs text-destructive mt-0.5">This action is irreversible.</p>
              </div>
            </div>

            <div className="p-5 space-y-3 text-xs text-muted-foreground">
              <p>
                Are you sure you want to permanently delete this customer review for{' '}
                <strong className="text-foreground">{deleteModalReview.product_title}</strong>?
              </p>
              <div className="p-3 bg-muted rounded-xl border border-border space-y-1">
                <p className="font-bold text-foreground">
                  {deleteModalReview.user_name} ({deleteModalReview.rating}★)
                </p>
                <p className="text-muted-foreground italic">&ldquo;{deleteModalReview.comment}&rdquo;</p>
              </div>
              <p className="text-[11px] text-muted-foreground">
                It will be wiped from the SQLite database, public store displays, and seller statistics immediately.
              </p>
            </div>

            <div className="p-4 bg-muted border-t border-border flex items-center justify-end gap-2">
              <Button
                type="button"
                onClick={() => setDeleteModalReview(null)}
                variant="ghost"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={isDeleting}
                onClick={handleDeleteReview}
                variant="destructive"
              >
                {isDeleting ? <RefreshCw data-icon="inline-start" className="animate-spin" /> : <Trash2 data-icon="inline-start" />}
                <span>Permanently Delete</span>
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};
