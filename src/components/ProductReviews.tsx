import React from 'react';
import { Star, Store, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { Review } from '../types/marketplace';
import { OptimizedImage } from './OptimizedImage';
import { SellerLevelBadge } from './SellerLevelBadge';

interface ProductReviewsProps {
  reviews: Review[];
}

export const ProductReviews: React.FC<ProductReviewsProps> = ({ reviews }) => {
  // Filter out any unpublished reviews defensively on client as well
  const visibleReviews = reviews.filter((r) => r.status !== 'unpublished');

  return (
    <div className="mt-8">
      <h2 className="text-xl font-semibold text-foreground mb-4">Customer Reviews</h2>
      {visibleReviews.length === 0 ? null : (
        <div className="space-y-4">
          {visibleReviews.map((review) => (
            <div key={review.id} className="bg-card p-5 rounded-2xl shadow-xs border border-border space-y-3">
              {/* Header: Rating stars, customer name, date */}
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex items-center">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        size={16}
                        className={`${star <= review.rating ? 'fill-primary text-primary' : 'text-muted-foreground'}`}
                      />
                    ))}
                  </div>
                  <span className="text-xs font-bold text-foreground">{review.rating}.0</span>
                  <span className="text-muted-foreground">•</span>
                  <span className="text-xs font-semibold text-foreground flex items-center gap-1">
                    <span>{review.user_name || 'Verified Buyer'}</span>
                    <CheckCircle2 className="w-3.5 h-3.5 text-success inline" />
                  </span>
                </div>
                <span className="text-xs text-muted-foreground">
                  {new Date(review.created_at).toLocaleDateString([], {
                    year: 'numeric',
                    month: 'short',
                    day: 'numeric',
                  })}
                </span>
              </div>

              {/* Review Comment */}
              {review.comment && (
                <p className="text-sm text-foreground leading-relaxed font-normal">{review.comment}</p>
              )}

              {/* Photos */}
              {Array.isArray(review.image_urls) && review.image_urls.length > 0 && (
                <div className="flex items-center gap-2 pt-1 flex-wrap">
                  {review.image_urls.map((imgUrl, i) => (
                    <a
                      key={i}
                      href={imgUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="w-14 h-14 rounded-xl overflow-hidden border border-border bg-muted"
                    >
                      <OptimizedImage src={imgUrl} alt={`Review ${i + 1}`} sizes="56px" className="w-full h-full object-cover" />
                    </a>
                  ))}
                </div>
              )}

              {/* Replies Thread Section - Mirroring Admin Dashboard Layout */}
              {(review.seller_reply || review.admin_reply) && (
                <div className="mt-3 space-y-2 pt-3 border-t border-border text-xs">
                  {review.seller_reply && (
                    <div className="bg-primary/5 border border-primary/20 rounded-xl p-3 flex items-start gap-2.5">
                      <Store className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <div className="flex items-center justify-between flex-wrap gap-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-primary text-[11px] inline-flex items-center gap-1">
                              <span>Seller Response ({review.seller_store_name || review.seller_name || 'Store'})</span>
                              <SellerLevelBadge
                                sellerId={review.seller_id}
                                level={review.seller_level}
                                label={review.seller_level_label}
                                badgeUrl={review.seller_badge_url}
                                size="xs"
                              />
                            </span>
                          </div>
                          {review.seller_reply_at && (
                            <span className="text-[10px] text-primary font-medium">
                              {new Date(review.seller_reply_at).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                        <p className="text-foreground mt-1">{review.seller_reply}</p>
                      </div>
                    </div>
                  )}

                  {review.admin_reply && (
                    <div className="bg-info/5 border border-info/20 rounded-xl p-3 flex items-start gap-2.5">
                      <ShieldCheck className="w-4 h-4 text-info shrink-0 mt-0.5" />
                      <div className="flex-1">
                        <div className="flex items-center justify-between flex-wrap gap-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-info text-[11px]">
                              Official AR Market Platform Reply
                            </span>
                            <span className="bg-info/14 text-info text-[9px] font-semibold px-2 py-0.5 rounded-full flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3 text-info" />
                              Official Platform Badge
                            </span>
                          </div>
                          {review.admin_reply_at && (
                            <span className="text-[10px] text-info font-medium">
                              {new Date(review.admin_reply_at).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                        <p className="text-foreground mt-1">{review.admin_reply}</p>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

