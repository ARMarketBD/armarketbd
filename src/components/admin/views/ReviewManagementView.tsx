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
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-teal-50 text-[#008080] flex items-center justify-center font-bold">
              <Star className="w-5 h-5 fill-[#008080]" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 font-display">
                Reviews & Ratings Management Hub
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Centralized platform moderation: reply to reviews, toggle public visibility, or permanently delete inappropriate content.
              </p>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => fetchReviews()}
          disabled={isLoading}
          className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer self-start sm:self-auto shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* 2. Top Summary Stat Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs">
          <p className="text-xs font-semibold text-slate-500">Total Reviews</p>
          <p className="text-2xl font-extrabold text-slate-900 font-display mt-1">{stats.total}</p>
          <span className="text-[10px] text-slate-400">All submissions</span>
        </div>
        <div className="bg-emerald-50/50 p-4 rounded-xl border border-emerald-100 shadow-2xs">
          <p className="text-xs font-semibold text-emerald-800">Published</p>
          <p className="text-2xl font-extrabold text-emerald-700 font-display mt-1">{stats.published}</p>
          <span className="text-[10px] text-emerald-700 font-medium">Visible to public</span>
        </div>
        <div className="bg-amber-50/50 p-4 rounded-xl border border-amber-100 shadow-2xs">
          <p className="text-xs font-semibold text-amber-800">Unpublished (Hidden)</p>
          <p className="text-2xl font-extrabold text-amber-700 font-display mt-1">{stats.unpublished}</p>
          <span className="text-[10px] text-amber-700 font-medium">Hidden from customers</span>
        </div>
        <div className="bg-teal-50/50 p-4 rounded-xl border border-teal-100 shadow-2xs">
          <p className="text-xs font-semibold text-teal-800">Average Rating</p>
          <div className="flex items-center gap-1.5 mt-1">
            <span className="text-2xl font-extrabold text-[#008080] font-display">{stats.averageRating}</span>
            <Star className="w-5 h-5 fill-[#008080] text-[#008080]" />
          </div>
          <span className="text-[10px] text-teal-700 font-medium">Marketplace score</span>
        </div>
        <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs col-span-2 sm:col-span-1">
          <p className="text-xs font-semibold text-slate-500">Replied</p>
          <p className="text-2xl font-extrabold text-slate-900 font-display mt-1">
            {stats.withAdminReply + stats.withSellerReply}
          </p>
          <span className="text-[10px] text-slate-400">
            {stats.withAdminReply} admin / {stats.withSellerReply} seller
          </span>
        </div>
      </div>

      {/* 3. Search & Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by product, customer, order ID, or review text..."
            className="w-full pl-9 pr-4 py-2 bg-slate-50 hover:bg-slate-100 focus:bg-white text-xs border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-[#008080]/30 transition-all font-medium text-slate-800"
          />
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <div className="flex items-center gap-1 bg-slate-50 px-2 py-1.5 rounded-xl border border-slate-200 text-xs">
            <Filter className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-hidden cursor-pointer"
            >
              <option value="all">All Statuses</option>
              <option value="published">Published (Visible)</option>
              <option value="unpublished">Unpublished (Hidden)</option>
            </select>
          </div>

          <div className="flex items-center gap-1 bg-slate-50 px-2 py-1.5 rounded-xl border border-slate-200 text-xs">
            <Star className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={ratingFilter}
              onChange={(e) => setRatingFilter(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-hidden cursor-pointer"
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
            <div key={i} className="h-36 bg-slate-100 animate-pulse rounded-2xl w-full" />
          ))}
        </div>
      ) : reviews.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-200 rounded-2xl p-12 text-center space-y-3">
          <div className="w-12 h-12 bg-slate-100 text-slate-400 flex items-center justify-center rounded-2xl mx-auto">
            <Star className="w-6 h-6" />
          </div>
          <h3 className="font-bold text-slate-900 text-sm">No reviews found</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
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
                className={`bg-white rounded-2xl border transition-all p-5 shadow-xs ${
                  isUnpublished ? 'border-amber-200 bg-amber-50/20' : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                {/* Header row: Product & Customer info + Status Badge */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="flex items-start gap-3">
                    <img
                      src={
                        rev.product_image?.trim() ||
                        'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=100&q=80'
                      }
                      alt={rev.product_title || 'Product'}
                      className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0 bg-slate-100"
                    />
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-bold text-slate-900 text-sm">{rev.product_title || 'Product Item'}</h3>
                        <span className="text-[10px] bg-slate-100 text-slate-600 font-mono px-2 py-0.5 rounded-md">
                          Order {rev.order_id}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 text-xs text-slate-500 mt-1 flex-wrap">
                        <span className="font-medium text-slate-700">{rev.user_name || 'Customer'}</span>
                        {rev.user_email && <span className="text-slate-400">({rev.user_email})</span>}
                        <span>•</span>
                        <span className="flex items-center gap-1 text-slate-500">
                          <Store className="w-3 h-3 text-[#008080]" />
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
                          ? 'bg-amber-100 text-amber-800 border border-amber-200'
                          : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                      }`}
                    >
                      {isUnpublished ? (
                        <>
                          <EyeOff className="w-3 h-3 text-amber-700" />
                          <span>Unpublished (Hidden)</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-3 h-3 text-emerald-700" />
                          <span>Published</span>
                        </>
                      )}
                    </span>

                    <span className="text-[11px] text-slate-400 font-medium">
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
                            star <= rev.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-200'
                          }`}
                        />
                      ))}
                    </div>
                    <span className="text-xs font-bold text-slate-800">{rev.rating}.0 / 5.0</span>
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed font-normal bg-slate-50/70 p-3 rounded-xl border border-slate-100">
                    {rev.comment || <span className="italic text-slate-400">No written text feedback provided.</span>}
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
                            className="relative group rounded-lg overflow-hidden border border-slate-200 w-14 h-14 bg-slate-100"
                          >
                            <img src={imgUrl.trim()} alt={`Review photo ${imgIdx + 1}`} className="w-full h-full object-cover" />
                          </a>
                        ))}
                    </div>
                  )}
                </div>

                {/* Replies Thread Section */}
                {(rev.seller_reply || rev.admin_reply) && (
                  <div className="mt-2 space-y-2 pt-2 border-t border-slate-100 text-xs">
                    {rev.seller_reply && (
                      <div className="bg-teal-50/60 border border-teal-100 rounded-xl p-3 flex items-start gap-2.5">
                        <Store className="w-4 h-4 text-[#008080] shrink-0 mt-0.5" />
                        <div className="flex-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-[#008080] text-[11px]">
                              Seller Reply ({rev.seller_name || 'Store'})
                            </span>
                            {rev.seller_reply_at && (
                              <span className="text-[10px] text-teal-700 font-medium">
                                {new Date(rev.seller_reply_at).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                          <p className="text-slate-700 mt-1">{rev.seller_reply}</p>
                        </div>
                      </div>
                    )}

                    {rev.admin_reply && (
                      <div className="bg-indigo-50/60 border border-indigo-100 rounded-xl p-3 flex items-start gap-2.5">
                        <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                        <div className="flex-1">
                          <div className="flex items-center justify-between">
                            <span className="font-bold text-indigo-700 text-[11px]">Official AR Market Platform Reply</span>
                            {rev.admin_reply_at && (
                              <span className="text-[10px] text-indigo-600 font-medium">
                                {new Date(rev.admin_reply_at).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                          <p className="text-slate-700 mt-1">{rev.admin_reply}</p>
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Bottom Action Buttons: Full Admin Control */}
                <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between flex-wrap gap-2">
                  <div className="text-[11px] text-slate-400">
                    Review ID: <span className="font-mono text-slate-500">{rev.id}</span>
                  </div>

                  <div className="flex items-center gap-2">
                    {/* 1. Toggle Published / Unpublished */}
                    {canEdit && (
                      <button
                        type="button"
                        disabled={isTogglingThis}
                        onClick={() => handleToggleStatus(rev)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                          isUnpublished
                            ? 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-2xs'
                            : 'bg-amber-100 hover:bg-amber-200 text-amber-900 border border-amber-200'
                        }`}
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
                      </button>
                    )}

                    {/* 2. Admin Reply Button */}
                    {canReply && (
                      <button
                        type="button"
                        onClick={() => handleOpenReplyModal(rev)}
                        className="px-3 py-1.5 bg-[#008080] hover:bg-[#006666] text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 shadow-2xs cursor-pointer"
                      >
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>{rev.admin_reply ? 'Edit Admin Reply' : 'Admin Reply'}</span>
                      </button>
                    )}

                    {/* 3. Delete Review Button */}
                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => setDeleteModalReview(rev)}
                        className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-600 border border-rose-200 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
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
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white max-w-lg w-full rounded-2xl shadow-xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#008080]" />
                <h3 className="font-bold text-slate-900 text-sm">Official Admin Response</h3>
              </div>
              <button
                type="button"
                onClick={() => setReplyModalReview(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/60 text-xs space-y-1">
                <p className="font-bold text-slate-800">{replyModalReview.product_title}</p>
                <p className="text-slate-600">
                  Customer: <span className="font-semibold">{replyModalReview.user_name}</span> • Rating:{' '}
                  <span className="font-semibold">{replyModalReview.rating}★</span>
                </p>
                <p className="text-slate-500 italic mt-1">&ldquo;{replyModalReview.comment || 'No comment text'}&rdquo;</p>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  Official Platform Response Text
                </label>
                <textarea
                  rows={4}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write an official message from AR Market BD Admin team..."
                  className="w-full p-3 text-xs bg-slate-50 focus:bg-white border border-slate-200 rounded-xl focus:outline-hidden focus:ring-2 focus:ring-[#008080]/30 transition-all text-slate-800"
                />
                <span className="text-[10px] text-slate-400 block text-right">
                  {replyText.length} characters
                </span>
              </div>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setReplyModalReview(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmittingReply || !replyText.trim()}
                onClick={handleSubmitReply}
                className="px-4 py-2 bg-[#008080] hover:bg-[#006666] disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                {isSubmittingReply ? (
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Send className="w-3.5 h-3.5" />
                )}
                <span>Save & Publish Reply</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteModalReview && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white max-w-md w-full rounded-2xl shadow-xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-rose-100 bg-rose-50/50 flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center font-bold shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-600" />
              </div>
              <div>
                <h3 className="font-bold text-slate-900 text-sm">Delete Review Permanently?</h3>
                <p className="text-xs text-rose-600 mt-0.5">This action is irreversible.</p>
              </div>
            </div>

            <div className="p-5 space-y-3 text-xs text-slate-600">
              <p>
                Are you sure you want to permanently delete this customer review for{' '}
                <strong className="text-slate-900">{deleteModalReview.product_title}</strong>?
              </p>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-1">
                <p className="font-bold text-slate-800">
                  {deleteModalReview.user_name} ({deleteModalReview.rating}★)
                </p>
                <p className="text-slate-600 italic">&ldquo;{deleteModalReview.comment}&rdquo;</p>
              </div>
              <p className="text-[11px] text-slate-400">
                It will be wiped from the SQLite database, public store displays, and seller statistics immediately.
              </p>
            </div>

            <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteModalReview(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleDeleteReview}
                className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                {isDeleting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                <span>Permanently Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
