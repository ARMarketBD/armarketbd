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
import { Button } from '../ui/button';
import { cn } from '../../lib/utils';
import { Textarea } from '../ui/textarea';
import { Dialog, DialogContent, DialogTitle } from '../ui/dialog';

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
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-card p-6 rounded-2xl border border-border shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <div className="w-10 h-10 rounded-xl bg-primary/8 text-primary flex items-center justify-center font-bold">
              <Star className="w-5 h-5 fill-primary" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-foreground font-display">
                Customer Reviews & Ratings
              </h1>
              <p className="text-xs text-muted-foreground mt-0.5">
                Feedback on your products from verified buyers. Strengthen customer trust by replying promptly.
              </p>
            </div>
          </div>
        </div>
        <Button
          type="button"
          onClick={() => fetchSellerReviews()}
          disabled={isLoading}
          variant="secondary" className="self-start sm:self-auto"
        >
          <RefreshCw data-icon="inline-start" className={cn(isLoading ? 'animate-spin' : '')} />
          <span>Refresh</span>
        </Button>
      </div>

      {/* 2. Seller Rating Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        {/* Rating Average */}
        <div className="bg-primary/5 p-5 rounded-2xl border border-primary/20 flex items-center justify-between">
          <div>
            <span className="text-xs text-primary font-bold">Store Rating</span>
            <div className="flex items-baseline gap-2 mt-1">
              <span className="text-3xl font-extrabold text-primary font-display">
                {stats.averageRating}
              </span>
              <span className="text-xs text-primary font-medium">/ 5.0</span>
            </div>
            <div className="flex items-center gap-1 mt-1.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <Star
                  key={star}
                  className={`w-3.5 h-3.5 ${
                    star <= Math.round(stats.averageRating)
                      ? 'fill-primary text-primary'
                      : 'text-primary'
                  }`}
                />
              ))}
            </div>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-card text-primary flex items-center justify-center shadow-2xs">
            <Star className="w-6 h-6 fill-primary" />
          </div>
        </div>

        {/* Total Reviews */}
        <div className="bg-card p-5 rounded-2xl border border-border shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs text-muted-foreground font-semibold">Total Feedback</span>
            <p className="text-2xl sm:text-3xl font-extrabold text-foreground font-display mt-1">
              {stats.total}
            </p>
            <p className="text-[11px] text-muted-foreground mt-1">Verified customer reviews</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-muted text-muted-foreground flex items-center justify-center">
            <MessageSquare className="w-6 h-6" />
          </div>
        </div>

        {/* Customer Replies Sent */}
        <div className="bg-success/4 p-5 rounded-2xl border border-success/20 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs text-success font-semibold">Replied Reviews</span>
            <p className="text-2xl sm:text-3xl font-extrabold text-success font-display mt-1">
              {stats.repliedCount}
            </p>
            <p className="text-[11px] text-success mt-1">Seller responses sent</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-card text-success flex items-center justify-center shadow-2xs">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        {/* Pending Replies */}
        <div className="bg-warning/4 p-5 rounded-2xl border border-warning/20 shadow-xs flex items-center justify-between">
          <div>
            <span className="text-xs text-warning font-semibold">Awaiting Reply</span>
            <p className="text-2xl sm:text-3xl font-extrabold text-warning font-display mt-1">
              {stats.pendingReplyCount}
            </p>
            <p className="text-[11px] text-warning mt-1">Opportunities to connect</p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-card text-warning flex items-center justify-center shadow-2xs">
            <Clock className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* 3. Filter Controls Bar */}
      <div className="bg-card p-4 rounded-2xl border border-border shadow-xs flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            type="button"
            onClick={() => setReplyFilter('all')}
            variant={replyFilter === 'all' ? 'default' : 'secondary'} size="sm"
          >
            All Reviews ({reviews.length})
          </Button>
          <Button
            type="button"
            onClick={() => setReplyFilter('unreplied')}
            variant={replyFilter === 'unreplied' ? 'default' : 'outline'} size="sm"
          >
            Awaiting Reply ({stats.pendingReplyCount})
          </Button>
          <Button
            type="button"
            onClick={() => setReplyFilter('replied')}
            variant={replyFilter === 'replied' ? 'default' : 'outline'} size="sm"
          >
            Replied ({stats.repliedCount})
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5 bg-muted px-3 py-1.5 rounded-xl border border-border text-xs">
            <Star className="w-3.5 h-3.5 text-muted-foreground" />
            <select
              value={ratingFilter}
              onChange={(e) => setRatingFilter(e.target.value)}
              className="bg-transparent text-xs font-semibold text-foreground focus:outline-hidden cursor-pointer"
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
            <div key={i} className="h-32 bg-muted animate-pulse rounded-2xl w-full" />
          ))}
        </div>
      ) : filteredReviews.length === 0 ? (
        <div className="bg-card border border-dashed border-border rounded-2xl p-12 text-center space-y-3">
          <div className="w-12 h-12 bg-primary/8 text-primary flex items-center justify-center rounded-2xl mx-auto">
            <Star className="w-6 h-6" />
          </div>
          <h3 className="font-bold text-foreground text-sm">No reviews found</h3>
          <p className="text-xs text-muted-foreground max-w-sm mx-auto">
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
                className="bg-card rounded-2xl border border-border p-5 shadow-xs hover:border-border transition-all space-y-3"
              >
                {/* Product & Customer Details Row */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-border">
                  <div className="flex items-start gap-3">
                    <OptimizedImage
                      src={
                        rev.product_image ||
                        'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=100&q=80'
                      }
                      alt={rev.product_title || 'Product'}
                      sizes="48px"
                      className="w-12 h-12 rounded-xl object-cover border border-border shrink-0 bg-muted"
                    />
                    <div>
                      <h3 className="font-bold text-foreground text-sm">{rev.product_title || 'Product Item'}</h3>
                      <div className="flex items-center gap-2 text-xs text-muted-foreground mt-0.5 flex-wrap">
                        <span className="font-semibold text-foreground">{rev.user_name || 'Customer'}</span>
                        <span>•</span>
                        <span className="font-mono text-muted-foreground text-[11px]">Order {rev.order_id}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                    <div className="flex items-center gap-1 bg-warning/8 px-2 py-1 rounded-lg border border-warning/20">
                      <div className="flex items-center">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            className={`w-3.5 h-3.5 ${
                              star <= rev.rating ? 'fill-rating text-rating' : 'text-muted-foreground'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-xs font-bold text-warning ml-1">{rev.rating}.0</span>
                    </div>

                    <span className="text-[11px] text-muted-foreground">
                      {new Date(rev.created_at).toLocaleDateString([], {
                        year: 'numeric',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  </div>
                </div>

                {/* Customer Comment Text */}
                <div className="text-xs text-foreground leading-relaxed font-normal bg-muted p-3.5 rounded-xl border border-border">
                  {rev.comment || <span className="italic text-muted-foreground">Customer left a star rating without written text.</span>}

                  {Array.isArray(rev.image_urls) && rev.image_urls.length > 0 && (
                    <div className="flex items-center gap-2 pt-2.5 flex-wrap">
                      {rev.image_urls.map((imgUrl, imgIdx) => (
                        <a
                          key={imgIdx}
                          href={imgUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="rounded-lg overflow-hidden border border-border w-12 h-12 bg-muted shrink-0"
                        >
                          <OptimizedImage src={imgUrl} alt={`Photo ${imgIdx + 1}`} sizes="48px" className="w-full h-full object-cover" />
                        </a>
                      ))}
                    </div>
                  )}
                </div>

                {/* Existing Seller Reply (if any) */}
                {hasReplied && (
                  <div className="bg-primary/5 border border-primary/20 rounded-xl p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-primary flex items-center gap-1.5">
                        <Store className="w-3.5 h-3.5" />
                        <span>Your Seller Reply</span>
                      </span>
                      {rev.seller_reply_at && (
                        <span className="text-[10px] text-primary font-medium">
                          {new Date(rev.seller_reply_at).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                    <p className="text-foreground mt-1">{rev.seller_reply}</p>
                  </div>
                )}

                {/* Official Platform Admin Reply (if any, read-only for seller) */}
                {rev.admin_reply && (
                  <div className="bg-info/5 border border-info/20 rounded-xl p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-info flex items-center gap-1.5">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>AR Market Official Platform Reply</span>
                      </span>
                      {rev.admin_reply_at && (
                        <span className="text-[10px] text-info font-medium">
                          {new Date(rev.admin_reply_at).toLocaleDateString()}
                        </span>
                      )}
                    </div>
                    <p className="text-foreground mt-1">{rev.admin_reply}</p>
                  </div>
                )}

                {/* Action Bar: Strict Reply-Only access for Seller */}
                <div className="pt-2 flex items-center justify-between border-t border-border">
                  <span className="text-[11px] text-muted-foreground">
                    {hasReplied ? '✓ Replied to customer' : 'Awaiting your reply'}
                  </span>

                  <Button
                    type="button"
                    onClick={() => handleOpenReplyModal(rev)}
                    size="sm"
                  >
                    <MessageSquare data-icon="inline-start" />
                    <span>{hasReplied ? 'Edit Reply' : 'Seller Reply'}</span>
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Seller Reply Drawer/Modal */}
      {activeReplyReview && (
        <Dialog open onOpenChange={(open) => !open && setActiveReplyReview(null)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block p-0 sm:max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <div className="p-5 border-b border-border flex items-center justify-between bg-muted">
              <div className="flex items-center gap-2">
                <Store className="w-5 h-5 text-primary" />
                <DialogTitle className="font-bold text-foreground text-sm">
                  {activeReplyReview.seller_reply ? 'Edit Your Seller Reply' : 'Reply to Customer Review'}
                </DialogTitle>
              </div>
              <Button
                type="button"
                onClick={() => setActiveReplyReview(null)}
                variant="ghost" size="icon-xs"
              >
                <X />
              </Button>
            </div>

            <div className="p-5 space-y-4">
              {/* Product and Review context */}
              <div className="p-3 bg-muted rounded-xl border border-border text-xs space-y-1">
                <p className="font-bold text-foreground">{activeReplyReview.product_title}</p>
                <p className="text-muted-foreground">
                  Buyer: <span className="font-semibold">{activeReplyReview.user_name}</span> ({activeReplyReview.rating}★)
                </p>
                <p className="text-muted-foreground italic mt-1">&ldquo;{activeReplyReview.comment || 'No text'}&rdquo;</p>
              </div>

              {/* Quick Template Chips */}
              <div className="space-y-1">
                <span className="text-[11px] font-bold text-muted-foreground block">Quick Templates:</span>
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    type="button"
                    onClick={() =>
                      handleInsertTemplate('Thank you so much for your positive feedback! We hope to serve you again soon.')
                    }
                    variant="secondary" size="xs"
                  >
                    + Thank you for order
                  </Button>
                  <Button
                    type="button"
                    onClick={() =>
                      handleInsertTemplate('We appreciate your valuable feedback! We are constantly improving our product quality.')
                    }
                    variant="secondary" size="xs"
                  >
                    + Product quality assurance
                  </Button>
                  <Button
                    type="button"
                    onClick={() =>
                      handleInsertTemplate('We are very sorry for the issue. Please message us directly so we can resolve this for you right away!')
                    }
                    variant="secondary" size="xs"
                  >
                    + Customer support follow-up
                  </Button>
                </div>
              </div>

              {/* Reply Input Area */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-foreground block">
                  Your Public Response to Customer
                </label>
                <Textarea
                  rows={4}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write a polite, professional reply to this customer..."
                />
                <span className="text-[10px] text-muted-foreground block text-right">
                  {replyText.length} characters
                </span>
              </div>
            </div>

            <div className="p-4 bg-muted border-t border-border flex items-center justify-end gap-2">
              <Button
                type="button"
                onClick={() => setActiveReplyReview(null)}
                variant="ghost"
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={isSubmitting || !replyText.trim()}
                onClick={handleSubmitReply}
              >
                {isSubmitting ? <RefreshCw data-icon="inline-start" className="animate-spin" /> : <Send data-icon="inline-start" />}
                <span>Publish Seller Reply</span>
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};
