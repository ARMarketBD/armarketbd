import React, { useState, useEffect, useCallback } from 'react';
import {
  Star,
  MessageSquare,
  RefreshCw,
  Send,
  X,
  CheckCircle2,
  Clock,
  Sparkles,
  ShieldCheck,
  Package,
  Store,
  Filter,
} from 'lucide-react';
import { OptimizedImage } from '../OptimizedImage';

interface SellerReviewItem {
  id: string;
  user_id: string;
  user_name?: string;
  user_avatar?: string;
  product_id: string;
  product_title?: string;
  product_image?: string;
  seller_id?: string;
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

interface SellerReviewStats {
  total: number;
  repliedCount: number;
  pendingReplyCount: number;
  averageRating: number;
}

interface SellerReviewsViewProps {
  onShowToast: (msg: string) => void;
}

export const SellerReviewsView: React.FC<SellerReviewsViewProps> = ({ onShowToast }) => {
  const [reviews, setReviews] = useState<SellerReviewItem[]>([]);
  const [stats, setStats] = useState<SellerReviewStats>({
    total: 0,
    repliedCount: 0,
    pendingReplyCount: 0,
    averageRating: 5.0,
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [ratingFilter, setRatingFilter] = useState<string>('all');
  const [replyFilter, setReplyFilter] = useState<'all' | 'unreplied' | 'replied'>('all');

  // Modal / Drawer Reply State
  const [activeReplyReview, setActiveReplyReview] = useState<SellerReviewItem | null>(null);
  const [replyText, setReplyText] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const fetchSellerReviews = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/seller/reviews', {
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
        onShowToast(data.error || 'Failed to load store reviews');
      }
    } catch (err) {
      console.error('Error fetching seller reviews:', err);
      onShowToast('Network error loading store reviews.');
    } finally {
      setIsLoading(false);
    }
  }, [onShowToast]);

  useEffect(() => {
    fetchSellerReviews();
  }, [fetchSellerReviews]);

  // Open Reply Modal
  const handleOpenReplyModal = (review: SellerReviewItem) => {
    setActiveReplyReview(review);
    setReplyText(review.seller_reply || '');
  };

  // Submit or update Seller Reply (Sellers can update their reply anytime)
  const handleSubmitReply = async () => {
    if (!activeReplyReview || !replyText.trim()) return;
    setIsSubmitting(true);
    try {
      const res = await fetch(`/api/seller/reviews/${activeReplyReview.id}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ reply: replyText.trim() }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        onShowToast('Your seller reply has been saved and published!');
        const updatedTimestamp = new Date().toISOString();
        setReviews((prev) =>
          prev.map((r) =>
            r.id === activeReplyReview.id
              ? { ...r, seller_reply: replyText.trim(), seller_reply_at: updatedTimestamp }
              : r
          )
        );
        setActiveReplyReview(null);
        setReplyText('');
        // Refresh counts
        fetchSellerReviews();
      } else {
        onShowToast(data.error || 'Failed to submit seller reply');
      }
    } catch (err) {
      console.error('Error submitting seller reply:', err);
      onShowToast('Network error saving reply.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Quick message template insertion
  const handleInsertTemplate = (text: string) => {
    setReplyText((prev) => (prev ? `${prev} ${text}` : text));
  };

  // Filtered reviews list
  const filteredReviews = reviews.filter((r) => {
    if (ratingFilter !== 'all') {
      const star = parseInt(ratingFilter, 10);
      if (r.rating !== star) return false;
    }
    if (replyFilter === 'unreplied' && !!r.seller_reply) return false;
    if (replyFilter === 'replied' && !r.seller_reply) return false;
    return true;
  });

  return (
    <div className="space-y-6">
      {/* 1. Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-teal-50 text-[#008080] flex items-center justify-center font-bold">
              <Star className="w-5 h-5 fill-[#008080]" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 font-display">
                Customer Reviews & Ratings
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Feedback on your products from verified buyers. Strengthen customer trust by replying promptly.
              </p>
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={() => fetchSellerReviews()}
          disabled={isLoading}
          className="px-3.5 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-xl transition-colors flex items-center gap-1.5 cursor-pointer self-start sm:self-auto shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-slate-500 ${isLoading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* 2. Seller Rating Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        {/* Rating Average */}
        <div className="bg-teal-50/60 p-5 rounded-2xl border border-teal-100 flex items-center justify-between">
          <div>
            <span className="text-xs text-teal-800 font-bold">Store Rating</span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-3xl font-extrabold text-[#008080] font-display">
                {stats.averageRating}
              </span>
              <span className="text-xs text-teal-700 font-medium">/ 5.0</span>
            </div>
            <div className="flex items-center gap-1 mt-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <Star
                  key={star}
                  className={`w-3.5 h-3.5 ${
                    star <= Math.round(stats.averageRating)
                      ? 'fill-[#008080] text-[#008080]'
                      : 'text-teal-200'
                  }`}
                />
              ))}
            </div>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-white text-[#008080] flex items-center justify-center shadow-2xs">
            <Star className="w-6 h-6 fill-[#008080]" />
          </div>
        </div>

        {/* Total Reviews */}
        <div className="bg-white p-5 rounded-2xl border border-slate-200 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs text-slate-500 font-semibold">Total Feedback</span>
            <p className="text-2xl sm:text-3xl font-extrabold text-slate-900 font-display mt-1">
              {stats.total}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">Verified customer reviews</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-slate-50 text-slate-600 flex items-center justify-center">
            <MessageSquare className="w-6 h-6" />
          </div>
        </div>

        {/* Customer Replies Sent */}
        <div className="bg-emerald-50/50 p-5 rounded-2xl border border-emerald-100 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs text-emerald-800 font-semibold">Replied Reviews</span>
            <p className="text-2xl sm:text-3xl font-extrabold text-emerald-700 font-display mt-1">
              {stats.repliedCount}
            </p>
            <p className="text-[11px] text-emerald-600 mt-1">Seller responses sent</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-white text-emerald-600 flex items-center justify-center shadow-2xs">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        {/* Pending Replies */}
        <div className="bg-amber-50/50 p-5 rounded-2xl border border-amber-100 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs text-amber-800 font-semibold">Awaiting Reply</span>
            <p className="text-2xl sm:text-3xl font-extrabold text-amber-700 font-display mt-1">
              {stats.pendingReplyCount}
            </p>
            <p className="text-[11px] text-amber-600 mt-1">Opportunities to connect</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-white text-amber-600 flex items-center justify-center shadow-2xs">
            <Clock className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* 3. Filter Controls Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200 shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => setReplyFilter('all')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              replyFilter === 'all'
                ? 'bg-[#008080] text-white shadow-2xs'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            All Reviews ({reviews.length})
          </button>
          <button
            type="button"
            onClick={() => setReplyFilter('unreplied')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              replyFilter === 'unreplied'
                ? 'bg-amber-500 text-white shadow-2xs'
                : 'bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200'
            }`}
          >
            Awaiting Reply ({stats.pendingReplyCount})
          </button>
          <button
            type="button"
            onClick={() => setReplyFilter('replied')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
              replyFilter === 'replied'
                ? 'bg-emerald-600 text-white shadow-2xs'
                : 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200'
            }`}
          >
            Replied ({stats.repliedCount})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 bg-slate-50 px-3 py-1.5 rounded-xl border border-slate-200 text-xs">
            <Star className="w-3.5 h-3.5 text-slate-400" />
            <select
              value={ratingFilter}
              onChange={(e) => setRatingFilter(e.target.value)}
              className="bg-transparent text-xs font-semibold text-slate-700 focus:outline-hidden cursor-pointer"
            >
              <option value="all">All Ratings</option>
              <option value="5">5 Stars only</option>
              <option value="4">4 Stars only</option>
              <option value="3">3 Stars only</option>
              <option value="2">2 Stars only</option>
              <option value="1">1 Star only</option>
            </select>
          </div>
        </div>
      </div>

      {/* 4. Reviews List */}
      {isLoading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 bg-slate-100 animate-pulse rounded-2xl w-full" />
          ))}
        </div>
      ) : filteredReviews.length === 0 ? (
        <div className="bg-white border border-dashed border-slate-200 rounded-2xl p-12 text-center space-y-3">
          <div className="w-12 h-12 bg-teal-50 text-[#008080] flex items-center justify-center rounded-2xl mx-auto">
            <Star className="w-6 h-6" />
          </div>
          <h3 className="font-bold text-slate-900 text-sm">No reviews found</h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            {ratingFilter !== 'all' || replyFilter !== 'all'
              ? 'No reviews match your selected filter criteria.'
              : 'You have not received any customer reviews on your products yet. Keep delivering quality service!'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredReviews.map((rev) => {
            const hasReplied = Boolean(rev.seller_reply);

            return (
              <div
                key={rev.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:border-slate-300 transition-all space-y-3"
              >
                {/* Product & Customer Details Row */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-slate-100">
                  <div className="flex items-start gap-3">
                    <OptimizedImage
                      src={
                        rev.product_image ||
                        'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=100&q=80'
                      }
                      alt={rev.product_title || 'Product'}
                      sizes="48px"
                      className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0 bg-slate-100"
                    />
                    <div>
                      <h3 className="font-bold text-slate-900 text-sm">{rev.product_title || 'Product Item'}</h3>
                      <div className="flex items-center gap-2 text-xs text-slate-500 mt-0.5 flex-wrap">
                        <span className="font-semibold text-slate-700">{rev.user_name || 'Customer'}</span>
                        <span>•</span>
                        <span className="font-mono text-slate-500 text-[11px]">Order {rev.order_id}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                    <div className="flex items-center gap-1 bg-amber-50 px-2 py-1 rounded-lg border border-amber-100">
                      <div className="flex items-center">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            className={`w-3.5 h-3.5 ${
                              star <= rev.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-200'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-xs font-bold text-amber-900 ml-1">{rev.rating}.0</span>
                    </div>

                    <span className="text-[11px] text-slate-400">
                      {new Date(rev.created_at).toLocaleDateString([], {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  </div>
                </div>

                {/* Customer Comment Text */}
                <div className="text-xs text-slate-700 leading-relaxed font-normal bg-slate-50/60 p-3.5 rounded-xl border border-slate-100">
                  {rev.comment || <span className="italic text-slate-400">Customer left a star rating without written text.</span>}

                  {Array.isArray(rev.image_urls) && rev.image_urls.length > 0 && (
                    <div className="flex items-center gap-2 pt-2.5 flex-wrap">
                      {rev.image_urls.map((imgUrl, imgIdx) => (
                        <a
                          key={imgIdx}
                          href={imgUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-lg overflow-hidden border border-slate-200 w-12 h-12 bg-slate-100 shrink-0"
                        >
                          <OptimizedImage src={imgUrl} alt={`Photo ${imgIdx + 1}`} sizes="48px" className="w-full h-full object-cover" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                {/* Existing Seller Reply (if any) */}
                {hasReplied && (
                  <div className="bg-teal-50/60 border border-teal-100 rounded-xl p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-[#008080] flex items-center gap-1.5">
                        <Store className="w-3.5 h-3.5" />
                        <span>Your Seller Reply</span>
                      </span>
                      {rev.seller_reply_at && (
                        <span className="text-[10px] text-teal-700 font-medium">
                          {new Date(rev.seller_reply_at).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                    <p className="text-slate-700 mt-1">{rev.seller_reply}</p>
                  </div>
                )}

                {/* Official Platform Admin Reply (if any, read-only for seller) */}
                {rev.admin_reply && (
                  <div className="bg-indigo-50/60 border border-indigo-100 rounded-xl p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-indigo-700 flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>AR Market Official Platform Reply</span>
                      </span>
                      {rev.admin_reply_at && (
                        <span className="text-[10px] text-indigo-600 font-medium">
                          {new Date(rev.admin_reply_at).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                    <p className="text-slate-700 mt-1">{rev.admin_reply}</p>
                  </div>
                )}

                {/* Action Bar: Strict Reply-Only access for Seller */}
                <div className="pt-2 flex items-center justify-between border-t border-slate-100">
                  <span className="text-[11px] text-slate-400">
                    {hasReplied ? '✓ Replied to customer' : 'Awaiting your reply'}
                  </span>

                  <button
                    type="button"
                    onClick={() => handleOpenReplyModal(rev)}
                    className="px-3.5 py-1.5 bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold rounded-xl transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>{hasReplied ? 'Edit Reply' : 'Seller Reply'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Seller Reply Drawer/Modal */}
      {activeReplyReview && (
        <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 z-50">
          <div className="bg-white max-w-lg w-full rounded-2xl shadow-xl border border-slate-200 overflow-hidden animate-in fade-in zoom-in-95 duration-150">
            <div className="p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-2">
                <Store className="w-5 h-5 text-[#008080]" />
                <h3 className="font-bold text-slate-900 text-sm">
                  {activeReplyReview.seller_reply ? 'Edit Your Seller Reply' : 'Reply to Customer Review'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveReplyReview(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/50"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              {/* Product and Review context */}
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200/60 text-xs space-y-1">
                <p className="font-bold text-slate-800">{activeReplyReview.product_title}</p>
                <p className="text-slate-600">
                  Buyer: <span className="font-semibold">{activeReplyReview.user_name}</span> ({activeReplyReview.rating}★)
                </p>
                <p className="text-slate-500 italic mt-1">&ldquo;{activeReplyReview.comment || 'No text'}&rdquo;</p>
              </div>

              {/* Quick Template Chips */}
              <div className="space-y-1">
                <span className="text-[11px] font-bold text-slate-500 block">Quick Templates:</span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      handleInsertTemplate('Thank you so much for your positive feedback! We hope to serve you again soon.')
                    }
                    className="text-[11px] bg-slate-100 hover:bg-teal-50 hover:text-[#008080] text-slate-700 px-2.5 py-1 rounded-lg font-medium transition-colors"
                  >
                    + Thank you for order
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleInsertTemplate('We appreciate your valuable feedback! We are constantly improving our product quality.')
                    }
                    className="text-[11px] bg-slate-100 hover:bg-teal-50 hover:text-[#008080] text-slate-700 px-2.5 py-1 rounded-lg font-medium transition-colors"
                  >
                    + Product quality assurance
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleInsertTemplate('We are very sorry for the issue. Please message us directly so we can resolve this for you right away!')
                    }
                    className="text-[11px] bg-slate-100 hover:bg-rose-50 hover:text-rose-600 text-slate-700 px-2.5 py-1 rounded-lg font-medium transition-colors"
                  >
                    + Customer support follow-up
                  </button>
                </div>
              </div>

              {/* Reply Input Area */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-700 block">
                  Your Public Response to Customer
                </label>
                <textarea
                  rows={4}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write a polite, professional reply to this customer..."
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
                onClick={() => setActiveReplyReview(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmitting || !replyText.trim()}
                onClick={handleSubmitReply}
                className="px-4 py-2 bg-[#008080] hover:bg-[#006666] disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs transition-all flex items-center gap-1.5 cursor-pointer"
              >
                {isSubmitting ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
                <span>Publish Seller Reply</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
