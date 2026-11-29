import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Users2, MessageSquare, ThumbsUp, Clock, PlusCircle, ArrowRight, MoreHorizontal, UserPlus, UserMinus, Flag, Globe } from 'lucide-react';
import { MARKET_FEED_POSTS } from '../data/mockData';
import { MarketFeedPost } from '../types/marketplace';
import { useAuth } from '../context/AuthContext';
import { secureFetch } from '../services/authApi';
import { OptimizedImage } from './OptimizedImage';
import { SellerLevelBadge } from './SellerLevelBadge';

interface MarketFeedProps {
  onJoinDiscussion: () => void;
  onViewPost: (post: MarketFeedPost) => void;
}

export const MarketFeed: React.FC<MarketFeedProps> = ({
  onJoinDiscussion,
  onViewPost,
}) => {
  const { user, refreshUser } = useAuth();
  const [actionMenuPostId, setActionMenuPostId] = useState<string | null>(null);
  const [actionLoadingGroup, setActionLoadingGroup] = useState<string | null>(null);

  const showToast = (msg: string) => {
    // Note: MarketFeed doesn't have its own toast state in this simple version, 
    // but we can use window events or just console for now if onShowToast isn't passed.
    // However, looking at CustomerGroupsView, it takes onShowToast.
    // MarketFeed doesn't. I'll just use a simple alert or ignore for now, 
    // but better to add a local toast if needed.
    console.log(msg);
  };

  const getGroupAvatar = (groupName: string) => {
    const suggestions = [
      { name: 'Wholesale & B2B Traders BD', url: 'https://images.unsplash.com/photo-1542744173-8e7e53415bb0?auto=format&fit=crop&w=100&q=80' },
      { name: 'Smart Tech & Electronics Importers', url: 'https://images.unsplash.com/photo-1518770660439-4636190af475?auto=format&fit=crop&w=100&q=80' },
      { name: 'Fashion & Apparel Merchants', url: 'https://images.unsplash.com/photo-1441986300917-64674bd600d8?auto=format&fit=crop&w=100&q=80' },
      { name: 'Retailers Growth Alliance', url: 'https://images.unsplash.com/photo-1556740734-7f1a0297ba16?auto=format&fit=crop&w=100&q=80' },
      { name: 'AR Market BD Community Hub', url: 'https://images.unsplash.com/photo-1522202176988-66273c2fd55f?auto=format&fit=crop&w=100&q=80' },
    ];
    const match = suggestions.find(s => s.name === groupName);
    return match?.url;
  };

  // Live Seller Status Registry & Moderation Overrides for Auto-Hide / Restore on Homepage Section
  const [sellerStatusMap, setSellerStatusMap] = useState<
    Record<string, { status: string; is_locked: boolean; name: string }>
  >({});
  const [hiddenPostIds, setHiddenPostIds] = useState<string[]>([]);

  const fetchSellerStatuses = useCallback(async () => {
    try {
      const [sellerRes, modRes] = await Promise.all([
        fetch('/api/market-feed/sellers-status', { credentials: 'include' }),
        fetch('/api/market-feed/moderation-state', { credentials: 'include' }),
      ]);
      if (sellerRes.ok) {
        const json = await sellerRes.json();
        if (json.success && json.statusMap) {
          setSellerStatusMap(json.statusMap);
        }
      }
      if (modRes.ok) {
        const modJson = await modRes.json();
        if (modJson.success && Array.isArray(modJson.hiddenPostIds)) {
          setHiddenPostIds(modJson.hiddenPostIds);
        }
      }
    } catch {
      // Ignore background poll errors
    }
  }, []);

  useEffect(() => {
    fetchSellerStatuses();
    const interval = setInterval(fetchSellerStatuses, 4000);
    return () => clearInterval(interval);
  }, [fetchSellerStatuses]);

  // Filter posts based on seller status and report moderation state
  const visiblePosts = useMemo(() => {
    const hiddenSet = new Set(hiddenPostIds);
    return MARKET_FEED_POSTS.filter((post) => {
      if (hiddenSet.has(post.id)) {
        return false;
      }
      const authorId = post.authorId || post.author.id;
      const authorNameLower = post.author.name?.toLowerCase();

      const sellerInfo = authorId && sellerStatusMap[authorId]
        ? sellerStatusMap[authorId]
        : authorNameLower && sellerStatusMap[authorNameLower]
        ? sellerStatusMap[authorNameLower]
        : null;

      if (sellerInfo) {
        if (sellerInfo.is_locked || sellerInfo.status === 'suspended') {
          return false;
        }
      }
      return true;
    });
  }, [sellerStatusMap, hiddenPostIds]);

  return (
    <section id="market-feed-section" className="py-8 sm:py-10 bg-[#F8FAFA] border-b border-slate-100 scroll-mt-20">
      <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8">
        {/* Section Box Container */}
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-sm overflow-hidden p-6 sm:p-8 lg:p-10">
          {/* Header Row */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-slate-100">
            <div className="flex items-start gap-4">
              <div className="w-14 h-14 rounded-2xl bg-teal-50 text-[#008080] flex items-center justify-center shrink-0 border border-teal-200">
                <Users2 className="w-7 h-7 text-[#008080]" />
              </div>
              <div>
                <div className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#008080]">
                  <span>Market Feed & Discussions</span>
                  <span>·</span>
                  <span className="text-slate-400 font-normal">24,500+ Active Members</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-1 font-display">
                  Market Feed Discussions
                </h2>
                <p className="text-sm text-slate-500 mt-1 max-w-2xl">
                  Connect directly with verified merchants, wholesale buyers, and freight brokers. Share vendor reviews, explore bulk deals, and get real-time market updates.
                </p>
              </div>
            </div>

            {/* 'Join Discussion' Button */}
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onJoinDiscussion}
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-bold text-white bg-[#008080] hover:bg-[#006666] active:scale-95 rounded-xl shadow-md shadow-[#008080]/20 hover:shadow-lg transition-all cursor-pointer"
              >
                <PlusCircle className="w-4 h-4" />
                <span>Join Discussion</span>
              </button>
            </div>
          </div>

          {/* Discussion Preview Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-8">
            {visiblePosts.map((post: MarketFeedPost) => (
              <div
                key={post.id}
                onClick={() => onViewPost(post)}
                className="group flex flex-col bg-slate-50/70 hover:bg-white rounded-2xl border border-slate-200/70 hover:border-[#008080] hover:shadow-md transition-all duration-200 p-5 cursor-pointer"
              >
                {/* Post Header (Facebook Style) */}
                <div className="flex items-start justify-between gap-3 mb-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-teal-100 text-[#008080] flex items-center justify-center font-black text-xs border border-teal-100 shrink-0 overflow-hidden">
                      {post.group && getGroupAvatar(post.group) ? (
                        <OptimizedImage src={getGroupAvatar(post.group)} alt="Group" sizes="40px" className="w-full h-full object-cover" />
                      ) : (
                        (post.group || post.author.name).substring(0, 2).toUpperCase()
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-black text-slate-900 truncate">
                          {post.group || post.author.name}
                        </span>
                        {post.group && !(user?.joined_groups?.some(g => g.name === post.group)) && (
                          <span className="text-[9px] font-bold text-[#008080] bg-teal-50 px-1.5 py-0.2 rounded border border-teal-100 whitespace-nowrap">
                            + Join
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1 text-[10px] text-slate-400 mt-0.5">
                        <div className="w-3.5 h-3.5 rounded-full overflow-hidden bg-slate-200 border border-slate-100 shrink-0">
                          <OptimizedImage src={post.author.avatar || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=50&h=50&q=80'} alt="Author" sizes="24px" className="w-full h-full object-cover" />
                        </div>
                        <span className="font-semibold text-slate-600 truncate max-w-[80px]">{post.author.name}</span>
                        <SellerLevelBadge
                          sellerId={post.authorId || post.author.id}
                          level={post.author.sellerLevel}
                          label={post.author.sellerLevelLabel}
                          badgeUrl={post.author.sellerBadgeUrl}
                          size="xs"
                        />
                        <span>·</span>
                        <span>{post.timeAgo}</span>
                        <span>·</span>
                        <Globe className="w-2.5 h-2.5" />
                      </div>
                    </div>
                  </div>

                  <MoreHorizontal className="w-4 h-4 text-slate-400 shrink-0" />
                </div>

                {/* Post Title */}
                <h3 className="text-sm font-bold text-slate-900 group-hover:text-[#008080] transition-colors line-clamp-2 mb-2 leading-snug">
                  {post.title}
                </h3>

                {/* Preview snippet */}
                <p className="text-xs text-slate-600 line-clamp-3 leading-relaxed mb-4">
                  {post.preview}
                </p>

                {/* Author & Metrics footer */}
                <div className="mt-auto pt-3 border-t border-slate-200/60 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-teal-100 text-[#008080] font-bold text-xs flex items-center justify-center">
                      {post.author.name.slice(0, 2)}
                    </div>
                    <div className="flex flex-col">
                      <span className="text-xs font-semibold text-slate-800 leading-none inline-flex items-center gap-1">
                        <span>{post.author.name}</span>
                        <SellerLevelBadge
                          sellerId={post.authorId || post.author.id}
                          level={post.author.sellerLevel}
                          label={post.author.sellerLevelLabel}
                          badgeUrl={post.author.sellerBadgeUrl}
                          size="xs"
                        />
                      </span>
                      <span className="text-[10px] text-slate-400 leading-tight mt-0.5">
                        {post.author.role}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 text-xs text-slate-500">
                    <span className="flex items-center gap-1">
                      <MessageSquare className="w-3.5 h-3.5 text-[#008080]" />
                      <span className="tabular-nums font-semibold">{post.repliesCount}</span>
                    </span>
                    <span className="flex items-center gap-1">
                      <ThumbsUp className="w-3.5 h-3.5 text-slate-400" />
                      <span className="tabular-nums">{post.likesCount}</span>
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Bottom Community banner */}
          <div className="mt-8 p-4 rounded-xl bg-teal-50 border border-teal-200/60 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-xs text-teal-900">
              <span className="font-bold">Need assistance with custom wholesale pricing or import tariffs?</span>
              <span className="hidden md:inline text-teal-700">Join our 24/7 dedicated trade forum.</span>
            </div>
            <button
              type="button"
              onClick={onJoinDiscussion}
              className="text-xs font-bold text-[#008080] hover:text-[#006666] inline-flex items-center gap-1 cursor-pointer"
            >
              <span>Explore All 1,420 Discussions</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
