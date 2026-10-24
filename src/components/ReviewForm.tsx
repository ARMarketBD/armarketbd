import React, { useState } from 'react';
import { Star } from 'lucide-react';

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
    <form onSubmit={handleSubmit} className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
      <h3 className="text-lg font-semibold text-gray-800 mb-2">Write a Review</h3>
      <div className="flex mb-2">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            size={24}
            className={`cursor-pointer ${star <= rating ? 'fill-[#008080] text-[#008080]' : 'text-gray-300'}`}
            onClick={() => setRating(star)}
          />
        ))}
      </div>
      <textarea
        className="w-full p-2 border border-gray-200 rounded-lg focus:border-[#008080] focus:ring-1 focus:ring-[#008080] outline-none"
        rows={3}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="Share your thoughts..."
        required
      />
      <button
        type="submit"
        disabled={submitting}
        className="mt-2 bg-[#008080] text-white py-2 px-4 rounded-lg hover:bg-[#006666] transition-colors"
      >
        {submitting ? 'Submitting...' : 'Submit Review'}
      </button>
    </form>
  );
};
