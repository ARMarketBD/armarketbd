import React, { useState } from 'react';
import { X, MessageSquare, Send, CheckCircle2, Users2 } from 'lucide-react';
import { MarketFeedPost } from '../types/marketplace';
import { Button } from './ui/button';
import { NativeSelect, NativeSelectOption } from './ui/native-select';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';
import { Dialog, DialogContent, DialogTitle } from './ui/dialog';

interface JoinDiscussionModalProps {
  isOpen: boolean;
  onClose: () => void;
  selectedPost?: MarketFeedPost | null;
  onNewPost: (title: string, content: string, tag: string) => void;
}

export const JoinDiscussionModal: React.FC<JoinDiscussionModalProps> = ({
  isOpen,
  onClose,
  selectedPost,
  onNewPost,
}) => {
  const [topicTitle, setTopicTitle] = useState('');
  const [topicContent, setTopicContent] = useState('');
  const [tag, setTag] = useState('General Trade');
  const [submitted, setSubmitted] = useState(false);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (topicTitle.trim() && topicContent.trim()) {
      onNewPost(topicTitle, topicContent, tag);
      setSubmitted(true);
      setTimeout(() => {
        setSubmitted(false);
        setTopicTitle('');
        setTopicContent('');
        onClose();
      }, 1500);
    }
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className="block sm:max-w-lg p-6 sm:p-8 max-h-[calc(100dvh-2rem)] overflow-y-auto"
      >
        <Button
          type="button"
          onClick={onClose}
          variant="ghost" size="icon-sm" className="absolute top-4 right-4"
        >
          <X />
        </Button>

        <div className="flex items-center gap-3 mb-4">
          <div className="w-10 h-10 rounded-xl bg-primary/8 text-primary flex items-center justify-center">
            <Users2 className="w-5 h-5 text-primary" />
          </div>
          <div>
            <DialogTitle className="text-lg font-bold text-foreground font-display">
              {selectedPost ? 'Join Discussion' : 'Start Market Feed Discussion'}
            </DialogTitle>
            <p className="text-xs text-muted-foreground">
              {selectedPost
                ? `Replying to "${selectedPost.title}"`
                : 'Share wholesale leads, supplier reviews, or customs inquiries'}
            </p>
          </div>
        </div>

        {submitted ? (
          <div className="py-8 flex flex-col items-center justify-center text-center text-success space-y-2">
            <CheckCircle2 className="w-12 h-12 text-success" />
            <h3 className="text-base font-bold text-foreground">Post Published!</h3>
            <p className="text-xs text-muted-foreground">Your message is live in the AR Market BD Market Feed.</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Category Tag
              </label>
              <NativeSelect
                value={tag}
                onChange={(e) => setTag(e.target.value)}
                className="w-full"
              >
                <NativeSelectOption value="Group Buy & Logistics">Bulk Buy & Logistics</NativeSelectOption>
                <NativeSelectOption value="Vendor Reviews">Vendor Reviews</NativeSelectOption>
                <NativeSelectOption value="Customs & Trade">Customs & Trade</NativeSelectOption>
                <NativeSelectOption value="Wholesale Sourcing">Wholesale Sourcing</NativeSelectOption>
                <NativeSelectOption value="General Trade">General Trade</NativeSelectOption>
              </NativeSelect>
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Discussion Title
              </label>
              <Input
                type="text"
                required
                value={topicTitle}
                onChange={(e) => setTopicTitle(e.target.value)}
                placeholder="e.g. Sourcing certified electronic parts from Jane Wholesaler..."
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-foreground mb-1">
                Message / Inquiries
              </label>
              <Textarea
                required
                rows={4}
                value={topicContent}
                onChange={(e) => setTopicContent(e.target.value)}
                placeholder="Describe your inquiry, MOQs needed, or feedback for fellow marketplace vendors..."
              />
            </div>

            <div className="pt-2 flex items-center justify-end gap-3">
              <Button
                type="button"
                onClick={onClose}
                variant="ghost"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="lg"
              >
                <Send data-icon="inline-start" />
                <span>Post to Market Feed</span>
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
};
