import React, { useState } from 'react';
import { Star } from 'lucide-react';
import { Textarea } from './ui/textarea';
import { Button } from './ui/button';

interface ReviewFormProps {
  orderId: string;
  productId: string;
  onReviewSubmitted: () => void;
}

export const ReviewForm: React.FC<ReviewFormProps> = ({ orderId, productId, onReviewSubmitted }) => {
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const response = await fetch('/api/user/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ order_id: orderId, product_id: productId, rating, comment }),
      });
      if (response.ok) {
        onReviewSubmitted();
        setComment('');
      } else {
        const data = await response.json();
        alert(data.error || 'Failed to submit review.');
      }
    } catch (err) {
      alert('Failed to submit review.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="bg-card p-4 rounded-xl shadow-sm border border-border">
      <h3 className="text-lg font-semibold text-foreground mb-2">Write a Review</h3>
      <div className="flex mb-2">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            size={24}
            className={`cursor-pointer ${star <= rating ? 'fill-primary text-primary' : 'text-muted-foreground'}`}
            onClick={() => setRating(star)}
          />
        ))}
      </div>
      <Textarea
        rows={3}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="Share your thoughts..."
        required
      />
      <Button
        type="submit"
        disabled={submitting}
        className="mt-2"
      >
        {submitting ? 'Submitting...' : 'Submit Review'}
      </Button>
    </form>
  );
};
