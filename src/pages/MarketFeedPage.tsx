import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  Image as ImageIcon,
  Send,
  ThumbsUp,
  MessageSquare,
  Share2,
  Bookmark,
  Users,
  Calendar,
  Newspaper,
  TrendingUp,
  MapPin,
  ShieldCheck,
  Check,
  Plus,
  Search,
  Filter,
  Sparkles,
  MoreHorizontal,
  X,
  ExternalLink,
  Globe,
  Building2,
  Eye,
  EyeOff,
  BarChart2,
  BarChart3,
  ChevronRight,
  Clock,
  Play,
  CheckCircle2,
  Tag,
  Briefcase,
  AlertTriangle,
  Lock,
  ShieldAlert,
  Info,
  UserPlus,
  UserMinus,
  Flag,
  Trash2,
  AlertOctagon,
  Pin,
  Upload,
  SlidersHorizontal,
  LayoutGrid,
  Store,
  UserCheck,
  RotateCcw,
  Pencil,
  MoreVertical,
  Loader2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { secureFetch } from '../services/authApi';
import { SellerLevelBadge } from '../components/SellerLevelBadge';
import {
  MarketFeedPost,
  MarketFeedComment,
  MarketFeedPoll,
  Product,
  ProductSegment,
  DiscoverProductItem,
  FeedCarouselConfig,
  FeedNotificationItem,
} from '../types/marketplace';
import { MARKET_FEED_POSTS } from '../data/mockData';
import { DiscoverGroupsCarousel, UnjoinedGroupItem } from '../components/DiscoverGroupsCarousel';
import { HorizontalProductDiscovery } from '../components/HorizontalProductDiscovery';
import { MarketFeedNotificationBell } from '../components/MarketFeedNotificationBell';
import { FollowConnectionsModal } from '../components/FollowConnectionsModal';
import { SidebarProductSlider } from '../components/SidebarProductSlider';
import {
  validateFeedPostText,
  validateFeedPollInput,
  POST_RESTRICTION_ERROR,
} from '../utils/feedPostValidation';
import {
  POLL_DURATION_PRESETS,
  PollDurationPresetKey,
  formatPollTimeRemaining,
} from '../utils/feedContentClassifier';
import { OptimizedImage } from '../components/OptimizedImage';
import {
  marketFeedReportApi,
  MARKET_FEED_REPORT_REASONS,
  PublicFeedModerationState,
} from '../services/marketFeedReportService';
import { marketFeedApi } from '../services/marketFeedApi';
import { renderTextWithMentions, MentionInput } from '../utils/mentions';
import { PostImageLightbox } from '../components/PostImageLightbox';

interface MarketFeedPageProps {
  products?: Product[];
  onSelectProduct?: (product: Product) => void;
  onOpenAuth?: () => void;
  onJoinDiscussion?: () => void;
  onViewPost?: (post: MarketFeedPost) => void;
  onNavigatePage?: (pageId: string, urlPath?: string) => void;
  onSelectProfile?: (userId: string) => void;
}

type FeedFilterType = 'all' | 'sellers' | 'community' | 'own' | 'saved';

export const MarketFeedPage: React.FC<MarketFeedPageProps> = ({
  products,
  onSelectProduct,
  onOpenAuth,
  onJoinDiscussion,
  onViewPost,
  onNavigatePage,
  onSelectProfile,
}) => {
  const { user, refreshUser } = useAuth();

  const handleSelectProfile = (userIdOrName: string) => {
    if (onSelectProfile) {
      onSelectProfile(userIdOrName);
    } else {
      window.location.href = `/profile/${encodeURIComponent(userIdOrName)}`;
    }
  };
  const [isGuestLoginPromptOpen, setIsGuestLoginPromptOpen] = useState(false);
  const [fallbackProducts, setFallbackProducts] = useState<Product[]>([]);

  useEffect(() => {
    if (products !== undefined) return;
    let cancelled = false;
    fetch('/api/products/public', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        if (cancelled || !json?.success || !Array.isArray(json.products)) return;
        const mapped: Product[] = json.products
          .map((p: any) => {
            const numericStock = Number(p.stock || 0);
            const normalizedStatus = String(p.status || 'active').toLowerCase();
            const segment: ProductSegment =
              String(p.vendor_type || '').toLowerCase() === 'wholesaler'
                ? 'wholesale'
                : String(p.vendor_type || '').toLowerCase() === 'importer'
                ? 'import'
                : 'retail';
            const badgeLower = String(p.badge || '').trim().toLowerCase();
            return {
              id: String(p.id),
              title: p.title,
              segment,
              category: p.category || 'General',
              price: Number(p.price) || 0,
              originalPrice: p.old_price ? Number(p.old_price) : undefined,
              rating: 5.0,
              reviewsCount: 0,
              image: p.image_url || '',
              seller: {
                id: p.seller_id || '',
                name: p.seller_name || 'Verified Merchant',
                badge: p.badge || 'Verified Merchant',
                verified: false,
                level: p.seller_level || undefined,
                levelLabel: p.seller_level_label || undefined,
                badgeUrl: p.seller_badge_url || undefined,
              },
              inStock:
                numericStock > 0 &&
                normalizedStatus !== 'out_of_stock' &&
                normalizedStatus !== 'draft' &&
                normalizedStatus !== 'archived',
              stock: numericStock,
              status: normalizedStatus,
              isFeatured: Boolean(p.is_featured),
              isTrending: Boolean(
                p.is_trending ||
                  badgeLower === 'hot' ||
                  badgeLower === 'bestseller' ||
                  badgeLower === 'trending'
              ),
              description: p.description || '',
            };
          })
          .filter((p: Product) => p.inStock && (p.stock ?? 0) > 0);
        setFallbackProducts(mapped);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [products]);

  const catalogProducts = products ?? fallbackProducts;
  const featuredProducts = useMemo(
    () => catalogProducts.filter((p) => p.inStock && p.isFeatured === true),
    [catalogProducts]
  );
  const trendingProducts = useMemo(
    () => catalogProducts.filter((p) => p.inStock && p.isTrending === true),
    [catalogProducts]
  );

  const handleSliderProductClick = (product: Product) => {
    if (onSelectProduct) {
      onSelectProduct(product);
    } else {
      window.location.href = `/product/${product.id}`;
    }
  };

  // Profile Sidebar Display Info (Default to Md Mehedi Hasan if not logged in)
  const profileName = user?.name || 'Md Mehedi Hasan';
  const profileTitle = user?.store_name
    ? `${user.store_name} · ${user.business_type || 'Verified Merchant'}`
    : user?.business_type
    ? `${user.business_type} Merchant · AR Market BD`
    : user?.role === 'admin'
    ? 'Super Admin · AR Market BD'
    : 'AR Market Bd · Verified Merchant';
  const profileLocation = user?.address || 'Pabna, Rajshahi';
  const profileAvatar =
    user?.avatar ||
    'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&h=200&q=80';
  const profileCover =
    user?.cover_photo ||
    'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=800&h=240&q=80';

  // Live Seller Status Registry from Backend (Used for Auto-Hide / Auto-Unhide)
  const [sellerStatusMap, setSellerStatusMap] = useState<
    Record<string, { status: string; is_locked: boolean; name: string }>
  >({});

  const fetchSellerStatuses = useCallback(async () => {
    try {
      const res = await fetch('/api/market-feed/sellers-status', { credentials: 'include' });
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.statusMap) {
          setSellerStatusMap(json.statusMap);
        }
      }
    } catch {
      // Background poll silently handles network issues
    }
  }, []);

  useEffect(() => {
    fetchSellerStatuses();
    const interval = setInterval(fetchSellerStatuses, 3500);
    return () => clearInterval(interval);
  }, [fetchSellerStatuses]);

  // Seller Post Creation Restriction Rules:
  // - Admin & Buyer: Permitted
  // - Seller: ONLY allowed if seller_status === 'approved' AND is_locked !== true
  // - If PENDING, NEED DOCS, REJECTED, SUSPENDED, or LOCKED: Blocked from creating posts
  const isSeller = user?.role === 'seller';
  const isSellerLocked = Boolean(user?.is_locked);
  const sellerStatus = (user?.seller_status || 'pending').toLowerCase();
  const isSellerApproved = sellerStatus === 'approved';
  const isFeedRestricted = Boolean(user?.feed_restricted || user?.is_banned || user?.is_suspended);

  const isSellerRestricted = isSeller && (!isSellerApproved || isSellerLocked);
  const isPostingRestricted = isSellerRestricted || isFeedRestricted;
  const canCreatePost = !isPostingRestricted;

  let postRestrictionMessage = '';
  if (user?.is_banned) {
    postRestrictionMessage = user.ban_reason
      ? `Your account has been banned: ${user.ban_reason}`
      : 'Your account has been banned by Admin.';
  } else if (user?.is_suspended) {
    postRestrictionMessage = user.suspension_reason
      ? `Your Market Feed access is suspended (posts & comments disabled): ${user.suspension_reason}`
      : 'Your account is temporarily suspended from creating Market Feed posts and comments. Shopping and orders remain available.';
  } else if (user?.feed_restricted) {
    postRestrictionMessage = user.feed_restriction_reason
      ? `Your account is restricted from creating Market Feed posts and comments: ${user.feed_restriction_reason}`
      : 'Your account is restricted from creating Market Feed posts and comments.';
  } else if (isSellerLocked) {
    postRestrictionMessage = 'Your seller account is currently locked by Super Admin. Post creation is disabled.';
  } else if (isSeller && !isSellerApproved) {
    postRestrictionMessage = 'Your account must be Approved by Super Admin to create posts.';
  }

  // Smart Feed State (Initialized with MARKET_FEED_POSTS baseline, updated dynamically by server algorithm)
  const [posts, setPosts] = useState<MarketFeedPost[]>(MARKET_FEED_POSTS);
  const [isLoadingFeed, setIsLoadingFeed] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [hasMorePosts, setHasMorePosts] = useState(false);
  const [serverFilterCounts, setServerFilterCounts] = useState<Record<FeedFilterType, number> | null>(null);
  const [carouselConfig, setCarouselConfig] = useState<FeedCarouselConfig>({
    productIntervalMin: 5,
    productIntervalMax: 7,
    groupIntervalMin: 10,
    groupIntervalMax: 15,
  });
  const [discoverProducts, setDiscoverProducts] = useState<DiscoverProductItem[]>([]);
  const [highlightedPostId, setHighlightedPostId] = useState<string | null>(null);
  const [isAllGroupsModalOpen, setIsAllGroupsModalOpen] = useState(false);

  // Follow Graph & Live Profile Stats
  const [followedIdSet, setFollowedIdSet] = useState<Set<string>>(() => {
    const ids = new Set<string>();
    if (Array.isArray(user?.following_sellers)) {
      for (const s of user.following_sellers as any[]) {
        const entryId = typeof s === 'string' ? s : String(s?.id || s?.seller_id || '');
        if (entryId) ids.add(entryId);
      }
    }
    return ids;
  });
  const [myProfileStats, setMyProfileStats] = useState<{
    followersCount: number;
    followingCount: number;
  }>({
    followersCount: 0,
    followingCount: 0,
  });
  const [connectionsModalTarget, setConnectionsModalTarget] = useState<{
    userId: string;
    tab: 'followers' | 'following';
  } | null>(null);

  const [hiddenPostIds, setHiddenPostIds] = useState<string[]>([]);
  const [hiddenCommentIds, setHiddenCommentIds] = useState<string[]>([]);
  const [activeFilter, setActiveFilter] = useState<FeedFilterType>('all');
  const [searchFilter, setSearchFilter] = useState<string>('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);

  // Expanded Comments per post
  const [openComments, setOpenComments] = useState<Record<string, boolean>>({ 'post-own-1': true });
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [commentValidationErrors, setCommentValidationErrors] = useState<Record<string, string>>({});
  const [isSubmittingCommentPostId, setIsSubmittingCommentPostId] = useState<string | null>(null);
  const [actionMenuCommentId, setActionMenuCommentId] = useState<string | null>(null);

  // Expanded Post content (see more)
  const [expandedContent, setExpandedContent] = useState<Record<string, boolean>>({});
  const [lightboxState, setLightboxState] = useState<{
    images: string[];
    initialIndex: number;
    caption?: string;
  } | null>(null);

  // Create Post / Poll Modal State
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [composerMode, setComposerMode] = useState<'text' | 'poll'>('text');
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [newContent, setNewContent] = useState('');
  const [newImageUrls, setNewImageUrls] = useState<string[]>([]);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [pollDurationPreset, setPollDurationPreset] = useState<PollDurationPresetKey>('3d');
  const [pollCustomEndDate, setPollCustomEndDate] = useState('');
  const [votingPostId, setVotingPostId] = useState<string | null>(null);
  const [isUploadingFeedImages, setIsUploadingFeedImages] = useState(false);
  const [isSubmittingFeedPost, setIsSubmittingFeedPost] = useState(false);
  const [postValidationError, setPostValidationError] = useState<string | null>(null);
  const [actionMenuPostId, setActionMenuPostId] = useState<string | null>(null);
  const [actionLoadingGroup, setActionLoadingGroup] = useState<string | null>(null);

  // Discover Unjoined Groups State & Optimistic Join Set
  const [publicGroups, setPublicGroups] = useState<UnjoinedGroupItem[]>([]);
  const [optimisticJoinedGroupNames, setOptimisticJoinedGroupNames] = useState<Set<string>>(new Set());

  // Group Details Modal State
  const [selectedGroupForModal, setSelectedGroupForModal] = useState<UnjoinedGroupItem | null>(null);
  const [groupBannerDropdownOpen, setGroupBannerDropdownOpen] = useState(false);

  // Group Report Modal State
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [reportingGroupName, setReportingGroupName] = useState<string | null>(null);
  const [reportReason, setReportReason] = useState('Spam or Scam Content');

  // Post & Comment Report Modal State
  const [isReportPostModalOpen, setIsReportPostModalOpen] = useState(false);
  const [reportingPost, setReportingPost] = useState<MarketFeedPost | null>(null);
  const [reportingComment, setReportingComment] = useState<MarketFeedComment | null>(null);
  const [postReportReason, setPostReportReason] = useState<string>(MARKET_FEED_REPORT_REASONS[0]);
  const [postReportDetails, setPostReportDetails] = useState('');
  const [isSubmittingPostReport, setIsSubmittingPostReport] = useState(false);

  // Group Delete Modal State (Explicit Confirmation Warning Modal)
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [deletingGroup, setDeletingGroup] = useState<UnjoinedGroupItem | null>(null);

  // In-Group Post Composer State
  const [inGroupPostTitle, setInGroupPostTitle] = useState('');
  const [inGroupPostContent, setInGroupPostContent] = useState('');
  const [isSubmittingInGroupPost, setIsSubmittingInGroupPost] = useState(false);

  // Refs for infinite scroll & impression tracking
  const loadMoreSentinelRef = useRef<HTMLDivElement>(null);
  const impressionQueueRef = useRef<Set<string>>(new Set());
  const impressionSentRef = useRef<Set<string>>(new Set());

  // Sync followedIdSet & live profile counts when authenticated user changes
  const refreshMyConnections = useCallback(async () => {
    if (!user?.id) {
      setFollowedIdSet(new Set());
      setMyProfileStats({ followersCount: 0, followingCount: 0 });
      return;
    }
    const nextIds = new Set<string>();
    if (Array.isArray(user.following_sellers)) {
      for (const s of user.following_sellers as any[]) {
        const entryId = typeof s === 'string' ? s : String(s?.id || s?.seller_id || '');
        if (entryId) nextIds.add(entryId);
      }
    }
    const profileRes = await marketFeedApi.fetchProfileConnections(user.id);
    if (profileRes.success) {
      for (const item of profileRes.following) {
        if (item.id) nextIds.add(item.id);
      }
      setMyProfileStats({
        followersCount: profileRes.stats?.followersCount ?? profileRes.followers.length,
        followingCount: profileRes.stats?.followingCount ?? Math.max(profileRes.following.length, nextIds.size),
      });
    } else {
      setMyProfileStats((prev) => ({ ...prev, followingCount: nextIds.size }));
    }
    setFollowedIdSet(nextIds);
  }, [user?.id, user?.following_sellers]);

  useEffect(() => {
    refreshMyConnections();
  }, [refreshMyConnections]);

  // Real DB-driven Profile Summary Metrics & Market Trends
  const [viewersCount, setViewersCount] = useState(0);
  const [postImpressions, setPostImpressions] = useState(0);
  const [realSavedItemsCount, setRealSavedItemsCount] = useState(0);
  const [realJoinedGroupsCount, setRealJoinedGroupsCount] = useState(0);
  const [topPerformingPost, setTopPerformingPost] = useState<{
    id: string;
    title: string;
    preview: string;
    likesCount: number;
    commentsCount: number;
    sharesCount: number;
    viewsCount: number;
  } | null>(null);
  const [trendingTopics, setTrendingTopics] = useState<
    Array<{ tag: string; label: string; postsCount: number }>
  >([]);

  const refreshSidebarSummary = useCallback(async () => {
    if (!user?.id) {
      setMyProfileStats({ followersCount: 0, followingCount: 0 });
      setViewersCount(0);
      setPostImpressions(0);
      setRealSavedItemsCount(0);
      setRealJoinedGroupsCount(0);
      setTopPerformingPost(null);
      return;
    }
    const summary = await marketFeedApi.fetchSidebarSummary(user.id);
    if (!summary) return;
    setMyProfileStats({
      followersCount: Number(summary.followersCount || 0),
      followingCount: Number(summary.followingCount || 0),
    });
    setViewersCount(Number(summary.profileViewsCount || 0));
    setPostImpressions(Number(summary.postImpressionsCount || 0));
    setRealSavedItemsCount(Number(summary.savedItemsCount || 0));
    setRealJoinedGroupsCount(Number(summary.joinedGroupsCount || 0));
    setTopPerformingPost(summary.topPost || null);
  }, [user?.id]);

  const refreshMarketTrends = useCallback(async () => {
    const trends = await marketFeedApi.fetchMarketTrends(6);
    if (Array.isArray(trends)) {
      setTrendingTopics(trends);
    }
  }, []);

  useEffect(() => {
    refreshSidebarSummary();
    refreshMarketTrends();
  }, [refreshSidebarSummary, refreshMarketTrends]);

  // Fetch Personalized Discover Products & Unjoined Discover Groups
  const fetchDiscoveryStrips = useCallback(async () => {
    const [productsRes, discoverGroupsRes] = await Promise.all([
      marketFeedApi.fetchDiscoverProducts(12),
      marketFeedApi.fetchDiscoverGroups(),
    ]);
    if (Array.isArray(productsRes) && productsRes.length > 0) {
      setDiscoverProducts(productsRes);
    }
    if (Array.isArray(discoverGroupsRes) && discoverGroupsRes.length > 0) {
      setPublicGroups(discoverGroupsRes);
      return;
    }
    try {
      const res = await fetch('/api/groups/public');
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.groups)) {
          setPublicGroups(data.groups);
        }
      }
    } catch {
      // Ignore network hiccups
    }
  }, []);

  const fetchPublicGroups = useCallback(async () => {
    await fetchDiscoveryStrips();
  }, [fetchDiscoveryStrips]);

  useEffect(() => {
    fetchDiscoveryStrips();
    const interval = setInterval(fetchDiscoveryStrips, 12000);
    return () => clearInterval(interval);
  }, [fetchDiscoveryStrips]);

  // Compute Unjoined Groups (Filtering out groups user is already a member of or optimistically joined)
  const unjoinedGroups = useMemo(() => {
    const joinedNames = new Set((user?.joined_groups || []).map((g) => g.name.trim().toLowerCase()));
    return publicGroups.filter(
      (g) =>
        !joinedNames.has(g.name.trim().toLowerCase()) &&
        !optimisticJoinedGroupNames.has(g.name.trim().toLowerCase())
    );
  }, [publicGroups, user?.joined_groups, optimisticJoinedGroupNames]);

  const formatPostTimeAgo = useCallback((isoDate?: string): string => {
    if (!isoDate) return 'Just now';
    const ts = new Date(isoDate).getTime();
    if (!Number.isFinite(ts)) return 'Just now';
    const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
    if (diffSec < 60) return 'Just now';
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHr = Math.floor(diffMin / 60);
    if (diffHr < 24) return `${diffHr}h ago`;
    return new Date(ts).toLocaleDateString();
  }, []);

  const mapBackendPostToFeedPost = useCallback(
    (p: any, currentUserId?: string): MarketFeedPost => {
      const gallery: string[] = Array.isArray(p.image_urls)
        ? p.image_urls.filter((u: any) => typeof u === 'string' && u.trim())
        : p.image_url
        ? [p.image_url]
        : [];
      const resolvedAuthorId = p.author_id || currentUserId;
      const cleanGroup =
        typeof p.group === 'string' && p.group.trim() && p.group.trim() !== 'General Discussion'
          ? p.group.trim()
          : undefined;
      const rawContent = String(p.content || '');
      const serverComments: MarketFeedComment[] = Array.isArray(p.comments)
        ? p.comments.map((c: any) => ({
            id: String(c.id),
            userId: c.user_id || undefined,
            authorPhone: c.author_phone || undefined,
            authorEmail: c.author_email || undefined,
            status: c.status || 'published',
            author: {
              id: c.user_id || undefined,
              name: c.author_name || 'Member',
              role: c.author_role || 'Community Member',
              avatar: c.author_avatar || '',
              sellerLevel: c.author_seller_level || undefined,
              sellerLevelLabel: c.author_seller_level_label || undefined,
              sellerBadgeUrl: c.author_seller_badge_url || undefined,
            },
            content: c.content || '',
            timeAgo: formatPostTimeAgo(c.created_at),
          }))
        : [];
      const mappedPoll: MarketFeedPoll | undefined =
        p.poll &&
        typeof p.poll === 'object' &&
        typeof p.poll.question === 'string' &&
        Array.isArray(p.poll.options)
          ? {
              question: String(p.poll.question),
              options: p.poll.options.map((opt: any) => ({
                id: String(opt.id),
                text: String(opt.text),
                votesCount: Number(opt.votesCount) || 0,
                percentage: Number(opt.percentage) || 0,
              })),
              totalVotes: Number(p.poll.totalVotes) || 0,
              userSelectedOptionId: p.poll.userSelectedOptionId
                ? String(p.poll.userSelectedOptionId)
                : null,
              allowMultiple: false,
              durationLabel: p.poll.durationLabel || undefined,
              startsAt: p.poll.startsAt || undefined,
              endsAt: p.poll.endsAt || undefined,
              closedAt: p.poll.closedAt || undefined,
              isClosed: Boolean(p.poll.isClosed),
            }
          : undefined;
      return {
        id: String(p.id),
        authorId: resolvedAuthorId,
        author: {
          id: resolvedAuthorId,
          name: p.author_name || 'Community Member',
          role:
            p.author_role === 'seller'
              ? 'Seller'
              : p.author_role === 'admin'
              ? 'Super Admin'
              : 'Community Member',
          avatar: p.author_avatar || '',
          sellerLevel: p.author_seller_level || undefined,
          sellerLevelLabel: p.author_seller_level_label || undefined,
          sellerBadgeUrl: p.author_seller_badge_url || undefined,
        },
        title: p.article_title ? String(p.article_title).trim() : '',
        preview: rawContent.slice(0, 150) + (rawContent.length > 150 ? '...' : ''),
        content: rawContent,
        contentType: p.content_type || undefined,
        repliesCount: Math.max(Number(p.comments_count || 0), serverComments.length),
        likesCount: Number(p.likes_count || 0),
        sharesCount: Number(p.shares_count || 0),
        savesCount: Number(p.saves_count || 0),
        viewsCount: Number(p.views_count || 0),
        isLiked: Boolean(p.is_liked),
        isSaved: Boolean(p.is_saved),
        isFollowing: Boolean(p.is_following || (resolvedAuthorId && followedIdSet.has(resolvedAuthorId))),
        isRecycled: Boolean(p.is_recycled),
        linkedProductId: p.linked_product_id || undefined,
        productSegment: p.product_segment || undefined,
        timeAgo: formatPostTimeAgo(p.created_at),
        tag: p.tag || cleanGroup || 'Community Feed',
        group: cleanGroup,
        groupId: p.group_id || undefined,
        mediaUrl: gallery[0] || p.image_url,
        mediaUrls: gallery.length > 0 ? gallery : undefined,
        videoUrl: p.video_url || undefined,
        mediaType: (p.media_type || (p.video_url ? 'video' : 'image')) as any,
        poll: mappedPoll,
        sourceType:
          p.source_type ||
          (currentUserId && resolvedAuthorId === currentUserId
            ? 'own'
            : p.author_role === 'seller'
            ? 'seller'
            : 'community'),
        status: 'published',
        isPinned: Boolean(p.is_pinned),
        createdAt: p.created_at || new Date().toISOString(),
        comments: serverComments,
      };
    },
    [formatPostTimeAgo, followedIdSet]
  );

  const mergeHydratedPosts = useCallback(
    (
      incomingPosts: MarketFeedPost[],
      prevPosts: MarketFeedPost[],
      moderationState?: PublicFeedModerationState | null,
      append = false
    ): MarketFeedPost[] => {
      const prevMap = new Map<string, MarketFeedPost>(prevPosts.map((item) => [item.id, item]));
      const hiddenCommentSet = new Set(moderationState?.hiddenCommentIds || []);
      const commentsByPost = moderationState?.commentsByPost || {};

      const mapPersistedComment = (c: any): MarketFeedComment => ({
        id: String(c.id),
        userId: c.user_id || undefined,
        authorPhone: c.author_phone || undefined,
        authorEmail: c.author_email || undefined,
        status: c.status || 'published',
        author: {
          id: c.user_id || undefined,
          name: c.author_name || 'Member',
          role: c.author_role || 'Community Member',
          avatar: c.author_avatar || '',
          sellerLevel: c.author_seller_level || undefined,
          sellerLevelLabel: c.author_seller_level_label || undefined,
          sellerBadgeUrl: c.author_seller_badge_url || undefined,
        },
        content: c.content || '',
        timeAgo: formatPostTimeAgo(c.created_at),
      });

      const hydratedIncoming = incomingPosts.map((rp) => {
        const existing = prevMap.get(rp.id);
        const persistedComments = (commentsByPost[rp.id] || [])
          .map(mapPersistedComment)
          .filter((c) => !hiddenCommentSet.has(c.id));
        const finalComments =
          persistedComments.length > 0
            ? persistedComments
            : (rp.comments || []).filter((c) => !hiddenCommentSet.has(c.id));
        return {
          ...rp,
          poll: rp.poll !== undefined ? rp.poll : existing?.poll,
          isLiked: rp.isLiked !== undefined ? rp.isLiked : existing?.isLiked,
          isSaved: rp.isSaved !== undefined ? rp.isSaved : existing?.isSaved,
          isFollowing: Boolean(
            rp.isFollowing || (rp.authorId && followedIdSet.has(rp.authorId))
          ),
          comments: finalComments,
          repliesCount: Math.max(rp.repliesCount || 0, finalComments.length),
        };
      });

      if (!append) {
        return hydratedIncoming;
      }

      const seenIds = new Set(prevPosts.map((p) => p.id));
      const next = [...prevPosts];
      for (const item of hydratedIncoming) {
        if (!seenIds.has(item.id)) {
          seenIds.add(item.id);
          next.push(item);
        }
      }
      return next;
    },
    [formatPostTimeAgo, followedIdSet]
  );

  // Primary Smart Personalized Ranked Feed loader (with /api/posts compatibility fallback for test mocks)
  const fetchRealPosts = useCallback(
    async (options?: { cursor?: string | null; append?: boolean; silent?: boolean }) => {
      const append = Boolean(options?.append && options?.cursor);
      if (append) setIsLoadingMore(true);
      else if (!options?.silent) setIsLoadingFeed(true);

      try {
        const ranked = await marketFeedApi.fetchRankedFeed({
          filter: activeFilter,
          tag: selectedTag,
          search: searchFilter,
          cursor: append ? options?.cursor : null,
          limit: 10,
          userId: user?.id || null,
        });

        if (ranked) {
          const modState: PublicFeedModerationState | null = ranked.moderationState || null;
          if (modState) {
            setHiddenPostIds(Array.isArray(modState.hiddenPostIds) ? modState.hiddenPostIds : []);
            setHiddenCommentIds(Array.isArray(modState.hiddenCommentIds) ? modState.hiddenCommentIds : []);
          }
          if (ranked.filterCounts) {
            setServerFilterCounts(ranked.filterCounts);
          }
          if (ranked.carouselConfig) {
            setCarouselConfig(ranked.carouselConfig);
          }
          setNextCursor(ranked.nextCursor || null);
          setHasMorePosts(Boolean(ranked.hasMore && ranked.nextCursor));

          const mappedPosts: MarketFeedPost[] = ranked.posts
            .filter((p: any) => String(p?.status || 'published').toLowerCase() !== 'unpublished')
            .map((p: any) => mapBackendPostToFeedPost(p, user?.id));

          setPosts((prev) => mergeHydratedPosts(mappedPosts, prev, modState, append));
          return;
        }

        // Compatibility fallback if a unit test only mocks /api/posts
        if (!append) {
          const res = await fetch('/api/posts', {
            cache: 'no-store',
            credentials: 'include',
          });
          if (res.ok) {
            const data = await res.json();
            if (data.success && Array.isArray(data.posts)) {
              const modState: PublicFeedModerationState | null = data.moderationState || null;
              if (modState) {
                setHiddenPostIds(Array.isArray(modState.hiddenPostIds) ? modState.hiddenPostIds : []);
                setHiddenCommentIds(Array.isArray(modState.hiddenCommentIds) ? modState.hiddenCommentIds : []);
              }
              const mappedPosts: MarketFeedPost[] = data.posts
                .filter((p: any) => String(p?.status || 'published').toLowerCase() !== 'unpublished')
                .map((p: any) => mapBackendPostToFeedPost(p, user?.id));
              if (mappedPosts.length > 0) {
                setPosts((prev) => mergeHydratedPosts(mappedPosts, prev, modState, false));
              }
              setNextCursor(null);
              setHasMorePosts(false);
            }
          }
        }
      } catch (err) {
        console.error('Error fetching market feed posts:', err);
      } finally {
        setIsLoadingFeed(false);
        setIsLoadingMore(false);
      }
    },
    [activeFilter, selectedTag, searchFilter, user?.id, mapBackendPostToFeedPost, mergeHydratedPosts]
  );

  useEffect(() => {
    fetchRealPosts({ silent: posts.length > 0 });
  }, [activeFilter, selectedTag, searchFilter, user?.id]);

  useEffect(() => {
    const onFeedUpdated = () => {
      fetchRealPosts({ silent: true });
      refreshSidebarSummary();
      refreshMarketTrends();
    };
    const interval = setInterval(() => {
      fetchRealPosts({ silent: true });
      refreshSidebarSummary();
      refreshMarketTrends();
    }, 20000);
    window.addEventListener('armarket_feed_updated', onFeedUpdated);
    window.addEventListener('armarket_user_updated', onFeedUpdated);
    return () => {
      clearInterval(interval);
      window.removeEventListener('armarket_feed_updated', onFeedUpdated);
      window.removeEventListener('armarket_user_updated', onFeedUpdated);
    };
  }, [fetchRealPosts, refreshSidebarSummary, refreshMarketTrends]);

  // Infinite Scroll Sentinel Observer
  const handleLoadMorePosts = useCallback(() => {
    if (!hasMorePosts || !nextCursor || isLoadingMore || isLoadingFeed) return;
    fetchRealPosts({ cursor: nextCursor, append: true });
  }, [hasMorePosts, nextCursor, isLoadingMore, isLoadingFeed, fetchRealPosts]);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const el = loadMoreSentinelRef.current;
    if (!el || !hasMorePosts || !nextCursor) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          handleLoadMorePosts();
        }
      },
      { rootMargin: '320px' }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMorePosts, nextCursor, handleLoadMorePosts]);

  // Batch Feed Impression Tracker
  useEffect(() => {
    if (!user?.id || posts.length === 0) return;
    const unsentIds = posts
      .map((p) => p.id)
      .filter((id) => !impressionSentRef.current.has(id) && !impressionQueueRef.current.has(id));
    if (unsentIds.length === 0) return;
    unsentIds.forEach((id) => impressionQueueRef.current.add(id));

    const timer = window.setTimeout(() => {
      const batch = Array.from(impressionQueueRef.current).slice(0, 20);
      impressionQueueRef.current.clear();
      batch.forEach((id) => impressionSentRef.current.add(id));
      if (batch.length > 0) {
        marketFeedApi
          .trackSignals({ impressions: batch, userId: user.id })
          .then(() => {
            refreshSidebarSummary();
          });
      }
    }, 900);

    return () => window.clearTimeout(timer);
  }, [posts, user?.id, refreshSidebarSummary]);

  // Analytics Modal
  const [isAnalyticsModalOpen, setIsAnalyticsModalOpen] = useState(false);

  // Toast Notification
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage(null);
    }, 3500);
  };

  const doesPostMatchSelectedTag = useCallback((post: MarketFeedPost, activeTag: string | null) => {
    if (!activeTag) return true;
    const trimmed = activeTag.trim();
    if (!trimmed) return true;
    if (trimmed.startsWith('#')) {
      const targetLower = trimmed.toLowerCase();
      if ((post.tag || '').trim().toLowerCase() === targetLower) return true;
      const combined = `${post.title || ''} ${post.content || ''} ${post.tag || ''}`;
      const matches = combined.match(/#([A-Za-z0-9_\u0980-\u09FF]+)/g) || [];
      return matches.some((m) => m.toLowerCase() === targetLower);
    }
    return (post.tag || '').trim() === trimmed;
  }, []);

  // Auto-Hide & Auto-Unhide Logic for Feed Posts:
  // If a seller is SUSPENDED or LOCKED by Admin, their posts are automatically filtered out (hidden) from public feed.
  // When UNSUSPENDED/UNLOCKED/APPROVED, their posts automatically restore (unhide) in real time.
  const filteredPosts = useMemo(() => {
    const hiddenPostSet = new Set(hiddenPostIds);
    return posts.filter((post) => {
      if (hiddenPostSet.has(post.id)) return false;

      // 1. Check Seller Status Restriction (Auto-Hide on Suspend/Lock)
      const authorId = post.authorId || post.author.id;
      const authorNameLower = post.author.name?.toLowerCase();

      const sellerInfo = authorId && sellerStatusMap[authorId]
        ? sellerStatusMap[authorId]
        : authorNameLower && sellerStatusMap[authorNameLower]
        ? sellerStatusMap[authorNameLower]
        : null;

      if (sellerInfo) {
        // If seller is locked OR suspended -> Auto-hide post from general public feed!
        if (sellerInfo.is_locked || sellerInfo.status === 'suspended') {
          // If current logged-in user is this seller and viewing "My Posts" tab, show with locked indicator
          if (user && (user.id === authorId || user.name?.toLowerCase() === authorNameLower) && activeFilter === 'own') {
            return true;
          }
          return false; // Auto-hidden for all other users & general feed
        }
      }

      // 2. Filter by Tab
      if (activeFilter === 'sellers' && post.sourceType !== 'seller') return false;
      if (activeFilter === 'community' && post.sourceType !== 'community') return false;
      if (activeFilter === 'own' && post.sourceType !== 'own') return false;
      if (activeFilter === 'saved' && !post.isSaved) return false;

      // 3. Filter by Tag / Hashtag
      if (selectedTag && !doesPostMatchSelectedTag(post, selectedTag)) return false;

      // 4. Filter by Search Query
      if (searchFilter.trim()) {
        const q = searchFilter.toLowerCase();
        const matchTitle = post.title.toLowerCase().includes(q);
        const matchContent = (post.content || post.preview).toLowerCase().includes(q);
        const matchAuthor = post.author.name.toLowerCase().includes(q);
        const matchTag = post.tag.toLowerCase().includes(q);
        if (!matchTitle && !matchContent && !matchAuthor && !matchTag) return false;
      }

      return true;
    });
  }, [posts, hiddenPostIds, activeFilter, selectedTag, searchFilter, sellerStatusMap, user, doesPostMatchSelectedTag]);

  const tabCounts = useMemo(() => {
    const counts: Record<FeedFilterType, number> = {
      all: 0,
      sellers: 0,
      community: 0,
      own: 0,
      saved: 0,
    };
    const q = searchFilter.trim().toLowerCase();
    const hiddenPostSet = new Set(hiddenPostIds);

    for (const post of posts) {
      if (hiddenPostSet.has(post.id)) continue;
      const authorId = post.authorId || post.author.id;
      const authorNameLower = post.author.name?.toLowerCase();
      const sellerInfo =
        authorId && sellerStatusMap[authorId]
          ? sellerStatusMap[authorId]
          : authorNameLower && sellerStatusMap[authorNameLower]
          ? sellerStatusMap[authorNameLower]
          : null;

      const isRestrictedSellerPost = Boolean(
        sellerInfo && (sellerInfo.is_locked || sellerInfo.status === 'suspended')
      );
      const isCurrentUsersOwnPost = Boolean(
        user && (user.id === authorId || user.name?.toLowerCase() === authorNameLower)
      );

      if (selectedTag && !doesPostMatchSelectedTag(post, selectedTag)) continue;

      if (q) {
        const matchTitle = post.title.toLowerCase().includes(q);
        const matchContent = (post.content || post.preview).toLowerCase().includes(q);
        const matchAuthor = post.author.name.toLowerCase().includes(q);
        const matchTag = post.tag.toLowerCase().includes(q);
        if (!matchTitle && !matchContent && !matchAuthor && !matchTag) continue;
      }

      if (isRestrictedSellerPost) {
        if (isCurrentUsersOwnPost && post.sourceType === 'own') {
          counts.own += 1;
        }
        continue;
      }

      counts.all += 1;
      if (post.sourceType === 'seller') counts.sellers += 1;
      if (post.sourceType === 'community') counts.community += 1;
      if (post.sourceType === 'own') counts.own += 1;
      if (post.isSaved) counts.saved += 1;
    }

    return counts;
  }, [posts, hiddenPostIds, selectedTag, searchFilter, sellerStatusMap, user, doesPostMatchSelectedTag]);

  const effectiveTabCounts = serverFilterCounts || tabCounts;

  const feedFilterTabs: {
    key: FeedFilterType;
    label: string;
    count: number;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { key: 'all', label: 'All Posts', count: effectiveTabCounts.all, icon: LayoutGrid },
    { key: 'sellers', label: 'Followed Sellers', count: effectiveTabCounts.sellers, icon: Store },
    { key: 'community', label: 'Community Leads', count: effectiveTabCounts.community, icon: Users },
    { key: 'own', label: 'My Posts', count: effectiveTabCounts.own, icon: UserCheck },
    { key: 'saved', label: 'Saved', count: effectiveTabCounts.saved, icon: Bookmark },
  ];

  const promptGuestLogin = (message = 'Please login to like or comment on posts.') => {
    showToast(message);
    setIsGuestLoginPromptOpen(true);
  };

  // Action Handlers (Real Backend Persistence)
  const handleToggleLike = async (postId: string) => {
    if (!user) {
      promptGuestLogin('Please login to like or comment on posts.');
      return;
    }

    setPosts((prev) =>
      prev.map((p) => {
        if (p.id === postId) {
          const isLiked = !p.isLiked;
          return {
            ...p,
            isLiked,
            likesCount: isLiked ? p.likesCount + 1 : Math.max(0, p.likesCount - 1),
          };
        }
        return p;
      })
    );

    const res = await marketFeedApi.toggleLike(postId, user.id);
    if (res.success) {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId
            ? {
                ...p,
                isLiked: Boolean(res.liked),
                likesCount: typeof res.likesCount === 'number' ? res.likesCount : p.likesCount,
              }
            : p
        )
      );
    }
  };

  // 4-Way Mutual-Free Follow Handler (Seller↔Seller, Seller→Customer, Customer→Seller, Customer→Customer)
  const handleToggleFollowAuthor = async (targetUserId: string, authorName: string) => {
    if (!user) {
      promptGuestLogin('Please login to follow accounts.');
      return;
    }
    if (!targetUserId || targetUserId === user.id) return;

    const currentlyFollowing = followedIdSet.has(targetUserId);
    const nextSet = new Set(followedIdSet);
    if (currentlyFollowing) nextSet.delete(targetUserId);
    else nextSet.add(targetUserId);
    setFollowedIdSet(nextSet);

    setPosts((prev) =>
      prev.map((p) =>
        (p.authorId || p.author?.id) === targetUserId
          ? { ...p, isFollowing: !currentlyFollowing }
          : p
      )
    );

    const res = currentlyFollowing
      ? await marketFeedApi.unfollowUser(targetUserId, user.id)
      : await marketFeedApi.followUser(targetUserId, user.id);

    if (!res.success) {
      setFollowedIdSet(followedIdSet);
      setPosts((prev) =>
        prev.map((p) =>
          (p.authorId || p.author?.id) === targetUserId
            ? { ...p, isFollowing: currentlyFollowing }
            : p
        )
      );
      showToast(res.error || 'Failed to update follow status.');
      return;
    }

    showToast(
      currentlyFollowing
        ? `Unfollowed ${authorName}`
        : `You are now following ${authorName}`
    );
    if (refreshUser) await refreshUser();
    refreshMyConnections();
    refreshSidebarSummary();
  };

  const handleToggleSave = async (postId: string) => {
    if (!user) {
      promptGuestLogin('Please login to save posts.');
      return;
    }

    let nextSaved = false;
    setPosts((prev) =>
      prev.map((p) => {
        if (p.id === postId) {
          nextSaved = !p.isSaved;
          return { ...p, isSaved: nextSaved };
        }
        return p;
      })
    );
    setRealSavedItemsCount((prev) => Math.max(0, prev + (nextSaved ? 1 : -1)));
    showToast(nextSaved ? 'Post saved to your bookmarks' : 'Post removed from saved items');

    const res = await marketFeedApi.toggleSave(postId, user.id);
    if (res.success && typeof res.saved === 'boolean') {
      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, isSaved: res.saved } : p))
      );
    }
    refreshSidebarSummary();
  };

  const handleSharePost = async (post: MarketFeedPost) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(window.location.origin + `/market-feed#post-${post.id}`);
    }
    showToast('Post link copied to clipboard!');
    if (!user) return;
    setPosts((prev) =>
      prev.map((p) =>
        p.id === post.id ? { ...p, sharesCount: (p.sharesCount || 0) + 1 } : p
      )
    );
    const res = await marketFeedApi.recordShare(post.id, user.id);
    if (res.success && typeof res.sharesCount === 'number') {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === post.id ? { ...p, sharesCount: res.sharesCount } : p
        )
      );
    }
  };

  const handleHidePost = async (postId: string) => {
    setActionMenuPostId(null);
    if (!user) {
      promptGuestLogin('Please login to hide posts.');
      return;
    }
    setHiddenPostIds((prev) => [...prev, postId]);
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    showToast('Post hidden from your Market Feed.');
    await marketFeedApi.hidePost(postId, user.id);
  };

  const handleToggleComments = (postId: string) => {
    setOpenComments((prev) => ({
      ...prev,
      [postId]: !prev[postId],
    }));
  };

  const handleCommentActionClick = (postId: string) => {
    if (!user) {
      promptGuestLogin('Please login to like or comment on posts.');
      return;
    }
    handleToggleComments(postId);
  };

  const handleAddComment = async (postId: string) => {
    if (!user) {
      promptGuestLogin('Please login to like or comment on posts.');
      return;
    }

    if (isFeedRestricted) {
      showToast(postRestrictionMessage || 'Your account is restricted from creating Market Feed posts and comments.');
      return;
    }

    const text = commentInputs[postId]?.trim();
    if (!text || isSubmittingCommentPostId === postId) return;

    const validation = validateFeedPostText(text);
    if (!validation.valid) {
      const errMsg = validation.error || POST_RESTRICTION_ERROR;
      setCommentValidationErrors((prev) => ({
        ...prev,
        [postId]: errMsg,
      }));
      showToast(errMsg);
      return;
    }

    setCommentValidationErrors((prev) => {
      if (!prev[postId]) return prev;
      const next = { ...prev };
      delete next[postId];
      return next;
    });

    setIsSubmittingCommentPostId(postId);
    try {
      const res = await marketFeedReportApi.createComment(postId, text, user.id);
      if (!res.success || !res.comment) {
        const errMsg = res.error || 'Failed to post comment.';
        setCommentValidationErrors((prev) => ({
          ...prev,
          [postId]: errMsg,
        }));
        showToast(errMsg);
        return;
      }

      const saved = res.comment;
      const newComment: MarketFeedComment = {
        id: saved.id,
        userId: saved.user_id || user.id,
        authorPhone: saved.author_phone || user.phone,
        authorEmail: saved.author_email || user.email,
        status: 'published',
        author: {
          id: user.id,
          name: saved.author_name || profileName,
          role: saved.author_role || profileTitle,
          avatar: saved.author_avatar || profileAvatar,
        },
        content: saved.content,
        timeAgo: 'Just now',
      };

      setPosts((prev) =>
        prev.map((p) => {
          if (p.id === postId) {
            const existingComments = p.comments || [];
            return {
              ...p,
              repliesCount: p.repliesCount + 1,
              comments: [...existingComments, newComment],
            };
          }
          return p;
        })
      );

      setCommentInputs((prev) => ({
        ...prev,
        [postId]: '',
      }));

      showToast('Comment posted successfully!');
    } finally {
      setIsSubmittingCommentPostId(null);
    }
  };

  const handlePollVote = async (postId: string, optionId: string) => {
    if (!user) {
      promptGuestLogin('Please login to vote on polls.');
      return;
    }

    if (isFeedRestricted) {
      showToast(postRestrictionMessage || 'Your account is restricted from Market Feed interactions.');
      return;
    }

    const targetPost = posts.find((p) => p.id === postId);
    if (!targetPost?.poll || votingPostId === postId) return;

    const currentPoll = targetPost.poll;
    if (currentPoll.userSelectedOptionId === optionId) {
      return;
    }

    const prevOptionId = currentPoll.userSelectedOptionId;
    const isSwitching = Boolean(prevOptionId);
    const nextTotal = isSwitching ? currentPoll.totalVotes : currentPoll.totalVotes + 1;

    const optimisticOptions = currentPoll.options.map((opt) => {
      let nextCount = opt.votesCount;
      if (opt.id === prevOptionId) {
        nextCount = Math.max(0, nextCount - 1);
      }
      if (opt.id === optionId) {
        nextCount += 1;
      }
      const nextPercentage = nextTotal > 0 ? Math.round((nextCount / nextTotal) * 100) : 0;
      return {
        ...opt,
        votesCount: nextCount,
        percentage: nextPercentage,
      };
    });

    const optimisticPoll: MarketFeedPoll = {
      ...currentPoll,
      totalVotes: nextTotal,
      userSelectedOptionId: optionId,
      options: optimisticOptions,
      allowMultiple: false,
    };

    setVotingPostId(postId);
    setPosts((prev) =>
      prev.map((p) => (p.id === postId ? { ...p, poll: optimisticPoll } : p))
    );

    try {
      const res = await marketFeedReportApi.voteOnPoll(postId, optionId, user.id);
      if (!res.success || !res.poll) {
        setPosts((prev) =>
          prev.map((p) => (p.id === postId ? { ...p, poll: currentPoll } : p))
        );
        showToast(res.error || 'Failed to submit poll vote.');
        return;
      }

      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, poll: res.poll } : p))
      );
    } finally {
      setVotingPostId(null);
    }
  };

  const handleDeleteComment = async (postId: string, commentId: string) => {
    setActionMenuCommentId(null);
    if (!user) return;
    const res = await marketFeedReportApi.deleteComment(postId, commentId, user.id);
    if (res.success) {
      setPosts((prev) =>
        prev.map((p) => {
          if (p.id !== postId) return p;
          const nextComments = (p.comments || []).filter((c) => c.id !== commentId);
          return {
            ...p,
            comments: nextComments,
            repliesCount: Math.max(0, p.repliesCount - 1),
          };
        })
      );
      showToast('Comment deleted.');
    } else {
      showToast(res.error || 'Failed to delete comment.');
    }
  };

  const handleOpenCreateModal = (mode: 'text' | 'poll' = 'text') => {
    if (!user) {
      promptGuestLogin('Please login to create a post.');
      return;
    }
    if (isPostingRestricted) {
      showToast(postRestrictionMessage || 'Your account must be Approved by Super Admin to create posts.');
      return;
    }
    setEditingPostId(null);
    setComposerMode(mode === 'poll' ? 'poll' : 'text');
    setNewContent('');
    setNewImageUrls([]);
    setPollQuestion('');
    setPollOptions(['', '']);
    setPollDurationPreset('3d');
    setPollCustomEndDate('');
    setPostValidationError(null);
    setIsCreateModalOpen(true);
  };

  const handleOpenEditModal = (post: MarketFeedPost) => {
    if (!user) {
      promptGuestLogin('Please login to edit posts.');
      return;
    }
    setEditingPostId(post.id);
    setComposerMode(post.poll ? 'poll' : 'text');
    setNewContent(post.content || '');
    setNewImageUrls(post.mediaUrls || (post.mediaUrl ? [post.mediaUrl] : []));
    setPollQuestion(post.poll?.question || '');
    setPollOptions(
      post.poll?.options?.length ? post.poll.options.map((opt) => opt.text) : ['', '']
    );
    setPollDurationPreset('3d');
    setPollCustomEndDate('');
    setPostValidationError(null);
    setIsCreateModalOpen(true);
    setActionMenuPostId(null);
  };

  const handleDeletePost = async (postId: string) => {
    setActionMenuPostId(null);
    if (!window.confirm('Are you sure you want to delete this post?')) return;

    // Instant optimistic UI purge
    setPosts((prev) => prev.filter((p) => p.id !== postId));
    showToast('Post deleted successfully.');

    try {
      await secureFetch(`/api/posts/${postId}`, {
        method: 'DELETE',
        headers: user?.id ? { 'x-user-id': user.id } : undefined,
      });
    } catch {
      try {
        await secureFetch(`/api/user/posts/${postId}`, {
          method: 'DELETE',
          headers: user?.id ? { 'x-user-id': user.id } : undefined,
        });
      } catch {}
    }
    refreshSidebarSummary();
    refreshMarketTrends();
  };

  const handleOpenReportPostModal = (post: MarketFeedPost) => {
    if (!user) {
      promptGuestLogin('Please login to report posts.');
      setActionMenuPostId(null);
      return;
    }
    setReportingPost(post);
    setReportingComment(null);
    setPostReportReason(MARKET_FEED_REPORT_REASONS[0]);
    setPostReportDetails('');
    setIsReportPostModalOpen(true);
    setActionMenuPostId(null);
  };

  const handleOpenReportCommentModal = (post: MarketFeedPost, comment: MarketFeedComment) => {
    setActionMenuCommentId(null);
    if (!user) {
      promptGuestLogin('Please login to report comments.');
      return;
    }
    setReportingPost(post);
    setReportingComment(comment);
    setPostReportReason(MARKET_FEED_REPORT_REASONS[0]);
    setPostReportDetails('');
    setIsReportPostModalOpen(true);
  };

  const handleSubmitPostReport = async () => {
    if (!reportingPost) return;
    if (!user) {
      promptGuestLogin('Please login to submit a report.');
      setIsReportPostModalOpen(false);
      return;
    }

    setIsSubmittingPostReport(true);
    try {
      const isComment = Boolean(reportingComment);
      const res = await marketFeedReportApi.submitReport(
        {
          report_type: isComment ? 'comment' : 'post',
          post_id: reportingPost.id,
          comment_id: reportingComment ? reportingComment.id : null,
          reason: postReportReason,
          details: postReportDetails.trim(),
          reported_user_id: isComment
            ? reportingComment!.userId || reportingComment!.author?.id
            : reportingPost.authorId || reportingPost.author?.id,
          reported_name: isComment
            ? reportingComment!.author?.name
            : reportingPost.author?.name,
          reported_phone: isComment ? reportingComment!.authorPhone : undefined,
          reported_email: isComment ? reportingComment!.authorEmail : undefined,
          content_title: isComment ? '' : reportingPost.title || '',
          content_snapshot: isComment
            ? reportingComment!.content
            : reportingPost.content || reportingPost.preview || '',
          content_media: isComment
            ? []
            : reportingPost.mediaUrls || (reportingPost.mediaUrl ? [reportingPost.mediaUrl] : []),
        },
        user.id
      );

      if (res.success) {
        showToast(res.message || 'Report submitted successfully. Admin will review this shortly.');
        setIsReportPostModalOpen(false);
        setReportingPost(null);
        setReportingComment(null);
      } else {
        showToast(res.error || 'Failed to submit report. Please try again.');
      }
    } finally {
      setIsSubmittingPostReport(false);
    }
  };

  const handleFeedImagesSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    e.target.value = '';
    if (!selectedFiles.length) return;

    setPostValidationError(null);

    const remainingSlots = 8 - newImageUrls.length;
    if (remainingSlots <= 0) {
      const msg = 'You can attach up to 8 images per post.';
      setPostValidationError(msg);
      showToast(msg);
      return;
    }

    const blockedMediaRegex = /\.(mp4|mov|avi|mkv|webm|wmv|flv|m4v|3gp|mp3|wav|ogg|m4a|pdf|zip|rar|7z|exe|sh|js|html?|css|txt|csv|json)$/i;
    const validFiles: File[] = [];

    for (const file of selectedFiles.slice(0, remainingSlots)) {
      const mime = (file.type || '').toLowerCase();
      const name = (file.name || '').toLowerCase();
      const isNonImageMime = mime.startsWith('video/') || mime.startsWith('audio/') || (mime !== '' && !mime.startsWith('image/') && mime !== 'application/octet-stream');
      if (isNonImageMime || blockedMediaRegex.test(name)) {
        const msg = 'Only image files are allowed. Videos and other files are not permitted.';
        setPostValidationError(msg);
        showToast(msg);
        return;
      }
      const filenameCheck = validateFeedPostText(file.name);
      if (!filenameCheck.valid) {
        setPostValidationError(POST_RESTRICTION_ERROR);
        showToast(POST_RESTRICTION_ERROR);
        return;
      }
      validFiles.push(file);
    }

    if (!validFiles.length) return;

    setIsUploadingFeedImages(true);
    try {
      const formData = new FormData();
      for (const file of validFiles) {
        formData.append('files', file);
      }
      const res = await fetch('/api/upload/feed-assets', {
        method: 'POST',
        body: formData,
        credentials: 'include',
      });
      const data = await res.json();
      if (!res.ok || !data.success || !Array.isArray(data.urls)) {
        const errMsg = data?.error || 'Failed to upload selected images.';
        setPostValidationError(errMsg);
        showToast(errMsg);
        return;
      }
      setNewImageUrls((prev) => [...prev, ...data.urls].slice(0, 8));
    } catch {
      const errMsg = 'Network error uploading images. Please try again.';
      setPostValidationError(errMsg);
      showToast(errMsg);
    } finally {
      setIsUploadingFeedImages(false);
    }
  };

  const handleRemoveUploadedImage = (idxToRemove: number) => {
    setNewImageUrls((prev) => prev.filter((_, idx) => idx !== idxToRemove));
  };

  const handleAddPollOption = () => {
    if (pollOptions.length >= 6) return;
    setPollOptions((prev) => [...prev, '']);
    if (postValidationError) setPostValidationError(null);
  };

  const handleRemovePollOption = (indexToRemove: number) => {
    if (pollOptions.length <= 2) return;
    setPollOptions((prev) => prev.filter((_, idx) => idx !== indexToRemove));
    if (postValidationError) setPostValidationError(null);
  };

  const handlePollOptionChange = (index: number, value: string) => {
    setPollOptions((prev) => prev.map((opt, idx) => (idx === index ? value : opt)));
    if (postValidationError) setPostValidationError(null);
  };

  const handleCreatePostSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (isSellerRestricted) {
      showToast(postRestrictionMessage || 'Your account must be Approved by Super Admin to create posts.');
      return;
    }

    const trimmedContent = newContent.trim();
    if (trimmedContent) {
      // Strict client-side check: block phone numbers & 3rd-party external links
      const validation = validateFeedPostText(trimmedContent);
      if (!validation.valid) {
        const errMsg = validation.error || POST_RESTRICTION_ERROR;
        setPostValidationError(errMsg);
        showToast(errMsg);
        return;
      }
    }

    let validatedPollPayload:
      | {
          question: string;
          options: Array<{ id: string; text: string }>;
          durationPreset?: PollDurationPresetKey;
          customEndDate?: string;
        }
      | undefined;
    if (composerMode === 'poll') {
      const pollValidation = validateFeedPollInput({
        question: pollQuestion,
        options: pollOptions,
        durationPreset: pollDurationPreset,
        customEndDate: pollDurationPreset === 'custom' ? pollCustomEndDate : undefined,
      });
      if (!pollValidation.valid) {
        const errMsg = pollValidation.error || 'Please complete your poll question and at least 2 options.';
        setPostValidationError(errMsg);
        showToast(errMsg);
        return;
      }
      validatedPollPayload = {
        question: pollValidation.question,
        options: pollValidation.options,
        durationPreset: pollDurationPreset,
        customEndDate: pollDurationPreset === 'custom' ? pollCustomEndDate : undefined,
      };
    } else if (!trimmedContent && newImageUrls.length === 0) {
      const msg = 'Please enter some text or upload at least one image.';
      setPostValidationError(msg);
      showToast(msg);
      return;
    }

    setPostValidationError(null);

    if (user) {
      setIsSubmittingFeedPost(true);
      try {
        const endpoint = editingPostId ? `/api/user/posts/${editingPostId}` : '/api/user/posts';
        const method = editingPostId ? 'PUT' : 'POST';
        const imageList = composerMode === 'text' ? newImageUrls : [];
        const res = await secureFetch(endpoint, {
          method,
          headers: {
            'x-user-id': user.id,
          },
          body: JSON.stringify({
            tag: 'Community Feed',
            content: trimmedContent,
            image_urls: imageList.length > 0 ? imageList : undefined,
            image_url: imageList[0] || undefined,
            poll: validatedPollPayload ?? (editingPostId ? null : undefined),
            status: 'published',
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.success) {
          const errMsg = data?.error || POST_RESTRICTION_ERROR;
          setPostValidationError(errMsg);
          showToast(errMsg);
          return;
        }

        if (data.post) {
          const immediatePost = mapBackendPostToFeedPost(
            {
              ...data.post,
              author_id: data.post.author_id || user.id,
              author_name: data.post.author_name || user.name || profileName,
              author_avatar: data.post.author_avatar || user.avatar || profileAvatar,
              author_role: data.post.author_role || user.role,
              status: 'published',
              created_at: data.post.created_at || new Date().toISOString(),
            },
            user.id
          );
          setPosts((prev) => {
            if (editingPostId) {
              return prev.map((p) => (p.id === editingPostId ? { ...p, ...immediatePost } : p));
            }
            const existing = prev.filter((item) => item.id !== immediatePost.id);
            return [immediatePost, ...existing];
          });
        }

        if (!editingPostId) {
          if (activeFilter !== 'all' && activeFilter !== 'own') {
            setActiveFilter('all');
          }
          if (selectedTag && selectedTag !== 'Community Feed') {
            setSelectedTag(null);
          }
          if (searchFilter.trim()) {
            setSearchFilter('');
          }
        }

        setIsCreateModalOpen(false);
        setEditingPostId(null);
        setComposerMode('text');
        setNewContent('');
        setNewImageUrls([]);
        setPollQuestion('');
        setPollOptions(['', '']);
        setPollDurationPreset('3d');
        setPollCustomEndDate('');
        setPostValidationError(null);
        await Promise.all([
          fetchRealPosts({ silent: true }),
          refreshSidebarSummary(),
          refreshMarketTrends(),
        ]);
        showToast(
          editingPostId
            ? 'Post updated successfully!'
            : validatedPollPayload
            ? 'Your poll has been published to the Market Feed!'
            : 'Your post has been published to the Market Feed!'
        );
        return;
      } catch {
        const errMsg = 'Network error saving post. Please try again.';
        setPostValidationError(errMsg);
        showToast(errMsg);
        return;
      } finally {
        setIsSubmittingFeedPost(false);
      }
    }

    const createdPost: MarketFeedPost = {
      id: `post-user-${Date.now()}`,
      authorId: 'usr_guest_preview',
      author: {
        id: 'usr_guest_preview',
        name: profileName,
        role: profileTitle,
        company: 'AR Market BD',
        location: profileLocation,
        avatar: profileAvatar,
      },
      title: '',
      preview: trimmedContent.slice(0, 180) + (trimmedContent.length > 180 ? '...' : ''),
      content: trimmedContent,
      repliesCount: 0,
      likesCount: 0,
      timeAgo: 'Just now',
      tag: 'Community Feed',
      mediaUrl: composerMode === 'text' ? newImageUrls[0] || undefined : undefined,
      mediaUrls: composerMode === 'text' && newImageUrls.length > 0 ? [...newImageUrls] : undefined,
      mediaType: 'image',
      poll: validatedPollPayload
        ? {
            question: validatedPollPayload.question,
            options: validatedPollPayload.options.map((opt) => ({
              id: opt.id,
              text: opt.text,
              votesCount: 0,
              percentage: 0,
            })),
            totalVotes: 0,
            userSelectedOptionId: null,
            allowMultiple: false,
          }
        : undefined,
      isLiked: false,
      isFollowing: false,
      isSaved: false,
      sourceType: 'own',
      status: 'published',
      isPinned: false,
      comments: [],
    };

    setPosts([createdPost, ...posts]);
    setIsCreateModalOpen(false);
    setComposerMode('text');
    setNewContent('');
    setNewImageUrls([]);
    setPollQuestion('');
    setPollOptions(['', '']);
    setPostValidationError(null);
    showToast('Your post has been published to the Market Feed!');
  };

  const handleToggleGroupJoin = async (groupName: string) => {
    if (!user) {
      showToast('Please sign in to join groups.');
      return;
    }
    
    setActionLoadingGroup(groupName);
    const currentlyJoined = user.joined_groups?.some(g => g.name.toLowerCase() === groupName.toLowerCase());

    try {
      if (currentlyJoined) {
        const targetObj = user.joined_groups?.find(g => g.name.toLowerCase() === groupName.toLowerCase());
        const leaveId = targetObj?.id || groupName;
        await secureFetch(`/api/user/groups/${encodeURIComponent(leaveId)}`, { method: 'DELETE' });
        setOptimisticJoinedGroupNames((prev) => {
          const next = new Set(prev);
          next.delete(groupName.trim().toLowerCase());
          return next;
        });
        if (refreshUser) await refreshUser();
        fetchPublicGroups();
        refreshSidebarSummary();
        showToast(`Left group "${groupName}".`);
      } else {
        setOptimisticJoinedGroupNames((prev) => new Set([...prev, groupName.trim().toLowerCase()]));
        await secureFetch('/api/user/groups', {
          method: 'POST',
          body: JSON.stringify({
            name: groupName,
            description: 'Joined from Market Feed',
            members: 10,
            isNewGroup: false,
          }),
        });
        if (refreshUser) await refreshUser();
        fetchPublicGroups();
        refreshSidebarSummary();
        showToast(`🎉 Joined "${groupName}" successfully!`);
      }
    } catch (err) {
      showToast('Error updating group membership.');
    } finally {
      setActionLoadingGroup(null);
      setActionMenuPostId(null);
    }
  };

  const handleJoinFromCarousel = async (groupName: string) => {
    // 1. Instant optimistic UI removal from carousel
    setOptimisticJoinedGroupNames((prev) => new Set([...prev, groupName.trim().toLowerCase()]));
    showToast(`🎉 Joined "${groupName}" successfully!`);

    try {
      if (!user) {
        showToast('Please sign in to join groups permanently.');
        return;
      }
      setActionLoadingGroup(groupName);
      await secureFetch('/api/user/groups', {
        method: 'POST',
        body: JSON.stringify({
          name: groupName,
          description: 'Joined from Market Feed Discover Carousel',
          members: 10,
          isNewGroup: false,
        }),
      });
      if (refreshUser) await refreshUser();
      fetchPublicGroups();
      refreshSidebarSummary();
    } catch {
      // Revert if network error
      setOptimisticJoinedGroupNames((prev) => {
        const next = new Set(prev);
        next.delete(groupName.trim().toLowerCase());
        return next;
      });
      showToast('Error joining group. Please try again.');
    } finally {
      setActionLoadingGroup(null);
    }
  };

  const handleConfirmDeleteGroup = async () => {
    if (!deletingGroup) return;
    try {
      const groupId = deletingGroup.id || deletingGroup.name;
      await secureFetch(`/api/user/groups/${encodeURIComponent(groupId)}?permanent=true`, {
        method: 'DELETE',
      });
      showToast(`Group "${deletingGroup.name}" has been permanently deleted.`);
      setIsDeleteModalOpen(false);
      setSelectedGroupForModal(null);
      setDeletingGroup(null);
      if (refreshUser) await refreshUser();
      fetchPublicGroups();
      refreshSidebarSummary();
      refreshMarketTrends();
    } catch {
      showToast('Error deleting group.');
    }
  };

  const handleSubmitReport = () => {
    showToast(`⚠️ Report submitted for "${reportingGroupName}". Ticket #${Date.now().toString().slice(-6)} created for Admin review.`);
    setIsReportModalOpen(false);
    setReportingGroupName(null);
  };

  const handleInGroupPostSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedGroupForModal || !inGroupPostContent.trim()) return;

    if (isSellerRestricted) {
      showToast(postRestrictionMessage || 'Posting restricted until merchant approval.');
      return;
    }

    const cleanGroupContent = inGroupPostContent.trim();
    const cleanGroupTitle = inGroupPostTitle.trim();
    const contentCheck = validateFeedPostText(cleanGroupContent);
    const titleCheck = cleanGroupTitle ? validateFeedPostText(cleanGroupTitle) : { valid: true };
    if (!contentCheck.valid || !titleCheck.valid) {
      showToast(POST_RESTRICTION_ERROR);
      return;
    }

    setIsSubmittingInGroupPost(true);
    try {
      const res = await secureFetch('/api/user/posts', {
        method: 'POST',
        headers: user?.id ? { 'x-user-id': user.id } : undefined,
        body: JSON.stringify({
          group: selectedGroupForModal.name,
          tag: selectedGroupForModal.name,
          content: cleanGroupContent,
          article_title: cleanGroupTitle || undefined,
          status: 'published',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        if (data.post) {
          const immediateGroupPost = mapBackendPostToFeedPost(
            {
              ...data.post,
              author_id: data.post.author_id || user?.id,
              author_name: data.post.author_name || user?.name || profileName,
              author_avatar: data.post.author_avatar || user?.avatar || profileAvatar,
              author_role: data.post.author_role || user?.role,
              status: 'published',
              created_at: data.post.created_at || new Date().toISOString(),
            },
            user?.id
          );
          setPosts((prev) => {
            const existing = prev.filter((item) => item.id !== immediateGroupPost.id);
            return [immediateGroupPost, ...existing];
          });
        }
        showToast(`Published post to "${selectedGroupForModal.name}"!`);
        setInGroupPostContent('');
        setInGroupPostTitle('');
        await Promise.all([
          fetchRealPosts({ silent: true }),
          refreshSidebarSummary(),
          refreshMarketTrends(),
        ]);
      } else {
        showToast(data?.error || 'Failed to publish post in group.');
      }
    } catch {
      showToast('Network error publishing post.');
    } finally {
      setIsSubmittingInGroupPost(false);
    }
  };

  const handleReportGroup = (groupName: string) => {
    setReportingGroupName(groupName);
    setIsReportModalOpen(true);
    setActionMenuPostId(null);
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

  return (
    <div className="bg-[#F3F5F7] text-slate-800 lg:h-[calc(100vh-80px)] lg:overflow-hidden flex flex-col py-3 sm:py-4">
      {/* Toast Banner */}
      {toastMessage && (
        <div className="fixed bottom-6 right-6 z-[60] flex items-center gap-2.5 rounded-xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-xl animate-in slide-in-from-bottom duration-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
          {!user && onOpenAuth && (
            <button
              type="button"
              onClick={() => {
                setToastMessage(null);
                setIsGuestLoginPromptOpen(false);
                onOpenAuth();
              }}
              className="ml-1 px-2.5 py-1 rounded-lg bg-[#008080] hover:bg-[#006666] text-white text-[11px] font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Login
            </button>
          )}
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="ml-1 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Top Header / Breadcrumb & Search Bar */}
      <div className="max-w-[1440px] mx-auto w-full px-4 sm:px-6 lg:px-8 mb-3 shrink-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span>Home</span>
            <span>/</span>
            <span className="text-[#008080] font-bold">Market Feed</span>
            <span>/</span>
            <span className="text-slate-400">Social Hub</span>
          </div>

          {/* Quick Search in Feed + Isolated Market Feed Notification Bell */}
          <div className="flex items-center gap-2 w-full sm:w-auto">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const q = searchFilter.trim();
                if (q) {
                  if (onNavigatePage) {
                    onNavigatePage('market-feed-search', `/market-feed/search?q=${encodeURIComponent(q)}`);
                  } else {
                    window.location.href = `/market-feed/search?q=${encodeURIComponent(q)}`;
                  }
                }
              }}
              className="relative flex-1 sm:w-72"
            >
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    const q = searchFilter.trim();
                    if (q) {
                      if (onNavigatePage) {
                        onNavigatePage('market-feed-search', `/market-feed/search?q=${encodeURIComponent(q)}`);
                      } else {
                        window.location.href = `/market-feed/search?q=${encodeURIComponent(q)}`;
                      }
                    }
                  }
                }}
                placeholder="Search posts, topics, vendors..."
                className="w-full pl-8 pr-16 py-1.5 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]/30 shadow-2xs"
              />
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {searchFilter && (
                  <button
                    type="button"
                    onClick={() => setSearchFilter('')}
                    className="text-slate-400 hover:text-slate-600 cursor-pointer p-0.5"
                  >
                    <X className="w-3 h-3" />
                  </button>
                )}
                <button
                  type="submit"
                  className="text-[10px] font-bold text-white bg-[#008080] hover:bg-[#006666] px-2 py-0.5 rounded-lg transition-colors cursor-pointer"
                >
                  Go
                </button>
              </div>
            </form>

            <MarketFeedNotificationBell
              userId={user?.id || null}
              onOpenAuth={onOpenAuth}
              onSelectNotification={async (notif: FeedNotificationItem) => {
                if (notif.targetType === 'profile' || notif.eventType === 'follow') {
                  const targetUid = notif.targetId || notif.actorId;
                  if (targetUid) {
                    setConnectionsModalTarget({ userId: targetUid, tab: 'followers' });
                  }
                  return;
                }
                if (notif.targetType === 'group') {
                  const matched = publicGroups.find(
                    (g) => g.id === notif.targetId || g.name.toLowerCase() === String(notif.targetId || '').toLowerCase()
                  );
                  if (matched) {
                    setSelectedGroupForModal(matched);
                    setGroupBannerDropdownOpen(false);
                    return;
                  }
                }
                const targetPostId = notif.postId || (notif.targetType === 'post' ? notif.targetId : null);
                if (targetPostId) {
                  setActiveFilter('all');
                  setSelectedTag(null);
                  setSearchFilter('');
                  setHighlightedPostId(targetPostId);
                  setOpenComments((prev) => ({ ...prev, [targetPostId]: true }));
                  window.setTimeout(() => {
                    const el = document.getElementById(targetPostId);
                    el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }, 180);
                  window.setTimeout(() => {
                    setHighlightedPostId((curr) => (curr === targetPostId ? null : curr));
                  }, 4000);
                }
              }}
            />
          </div>
        </div>
      </div>

      {/* Main 3-Column Independent Scroll Container */}
      <div className="max-w-[1440px] mx-auto w-full px-4 sm:px-6 lg:px-8 flex-1 min-h-0">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 h-auto lg:h-full items-start">
          {/* =========================================================================
              COLUMN 1 (LEFT SIDEBAR): Profile Widget & Navigation (Hidden on Mobile/Tablet, Visible on Desktop lg:)
             ========================================================================= */}
          <aside className="hidden lg:block lg:col-span-4 xl:col-span-3 lg:h-full lg:overflow-y-auto custom-scrollbar space-y-4 lg:pr-1.5 pb-6">
            {/* 1. Main Profile Card */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs overflow-hidden">
              {/* Cover Banner */}
              <div className="h-20 sm:h-22 w-full relative bg-gradient-to-r from-[#008080] to-[#005a5a] overflow-hidden">
                <OptimizedImage
                  src={profileCover}
                  alt="Cover Banner"
                  sizes="360px"
                  className="w-full h-full object-cover opacity-60"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
              </div>

              {/* Profile Avatar & Info */}
              <div className="px-4 pb-4 pt-0 text-center relative">
                {/* Overlapping Avatar */}
                <div
                  onClick={() => {
                    if (user?.id) handleSelectProfile(user.id);
                  }}
                  className="relative -mt-10 mb-2 inline-block cursor-pointer hover:opacity-95"
                >
                  <div className="w-18 h-18 sm:w-20 sm:h-20 rounded-full border-3 border-white bg-white shadow-md overflow-hidden mx-auto">
                    <OptimizedImage
                      src={profileAvatar}
                      alt={profileName}
                      sizes="80px"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div
                    className={`absolute bottom-1 right-1 w-4 h-4 rounded-full border-2 border-white shadow-xs ${
                      isSellerRestricted ? 'bg-amber-500' : 'bg-emerald-500'
                    }`}
                    title={isSellerRestricted ? 'Posting Restricted' : 'Verified Online'}
                  />
                </div>

                {/* Name & Title */}
                <div className="flex items-center justify-center gap-1.5">
                  <h2
                    onClick={() => {
                      if (user?.id) handleSelectProfile(user.id);
                    }}
                    className="text-base font-bold text-slate-900 leading-tight hover:text-[#008080] transition-colors cursor-pointer"
                  >
                    {profileName}
                  </h2>
                  {isSeller && user?.id && (
                    <SellerLevelBadge sellerId={user.id} size="sm" />
                  )}
                </div>

                <p className="text-xs text-slate-600 mt-1 line-clamp-2 leading-relaxed font-medium">
                  {profileTitle}
                </p>

                <div className="flex items-center justify-center gap-1 text-[11px] text-slate-400 mt-1.5">
                  <MapPin className="w-3 h-3 text-[#008080]" />
                  <span>{profileLocation}</span>
                </div>

                {/* Seller Account Status Badge in Profile Widget */}
                {isSeller && (
                  <div className="mt-3 pt-2 border-t border-slate-100 flex items-center justify-center">
                    {isSellerApproved && !isSellerLocked ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full">
                        <Check className="w-3 h-3" />
                        <span>Merchant Approved</span>
                      </span>
                    ) : isSellerLocked ? (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-rose-700 bg-rose-50 border border-rose-200 px-2 py-0.5 rounded-full">
                        <Lock className="w-3 h-3" />
                        <span>Account Locked</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
                        <AlertTriangle className="w-3 h-3" />
                        <span className="uppercase">{sellerStatus}</span> · Approval Needed
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Divider */}
              <div className="border-t border-slate-100" />

              {/* Live 4-Way Follow Stats (Clickable to inspect Followers & Following lists) */}
              {user && (
                <>
                  <div className="grid grid-cols-2 divide-x divide-slate-100 py-2.5 text-center">
                    <button
                      type="button"
                      onClick={() => setConnectionsModalTarget({ userId: user.id, tab: 'followers' })}
                      className="px-2 py-1 hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <span className="block text-sm font-extrabold text-slate-900 tabular-nums">
                        {myProfileStats.followersCount}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500">Followers</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConnectionsModalTarget({ userId: user.id, tab: 'following' })}
                      className="px-2 py-1 hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      <span className="block text-sm font-extrabold text-slate-900 tabular-nums">
                        {myProfileStats.followingCount}
                      </span>
                      <span className="text-[11px] font-medium text-slate-500">Following</span>
                    </button>
                  </div>
                  <div className="border-t border-slate-100" />
                </>
              )}

              {/* 2. Analytics Section */}
              <div className="px-4 py-3 text-xs space-y-2.5">
                <button
                  type="button"
                  onClick={() => setIsAnalyticsModalOpen(true)}
                  className="w-full flex items-center justify-between group cursor-pointer text-left"
                >
                  <span className="text-slate-500 group-hover:text-slate-900 transition-colors">
                    Profile viewers
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-[#008080] tabular-nums">
                      {viewersCount.toLocaleString()}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setIsAnalyticsModalOpen(true)}
                  className="w-full flex items-center justify-between group cursor-pointer text-left"
                >
                  <span className="text-slate-500 group-hover:text-slate-900 transition-colors">
                    Post impressions
                  </span>
                  <div className="flex items-center gap-1.5">
                    <span className="font-bold text-[#008080] tabular-nums">
                      {postImpressions.toLocaleString()}
                    </span>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setIsAnalyticsModalOpen(true)}
                  className="w-full pt-1 flex items-center justify-between text-[11px] font-semibold text-slate-600 hover:text-[#008080] transition-colors border-t border-slate-50 cursor-pointer"
                >
                  <span className="flex items-center gap-1">
                    <BarChart2 className="w-3 h-3 text-[#008080]" />
                    <span>View Detailed Analytics</span>
                  </span>
                  <ChevronRight className="w-3 h-3" />
                </button>
              </div>

              {/* Divider */}
              <div className="border-t border-slate-100" />

              {/* 3. Quick Navigation List */}
              <div className="px-2 py-2 text-xs space-y-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setActiveFilter('saved');
                    showToast('Showing your saved trade posts');
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl transition-colors cursor-pointer ${
                    activeFilter === 'saved'
                      ? 'bg-[#008080]/10 text-[#008080] font-bold'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Bookmark className={`w-3.5 h-3.5 ${activeFilter === 'saved' ? 'text-[#008080]' : 'text-slate-400'}`} />
                    <span>Saved Items</span>
                  </div>
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-slate-100 text-slate-600 tabular-nums">
                    {user ? realSavedItemsCount : 0}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setActiveFilter('community');
                    showToast('Filtered to Community & Group channels');
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-xl transition-colors cursor-pointer ${
                    activeFilter === 'community'
                      ? 'bg-[#008080]/10 text-[#008080] font-bold'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5">
                    <Users className={`w-3.5 h-3.5 ${activeFilter === 'community' ? 'text-[#008080]' : 'text-slate-400'}`} />
                    <span>Joined Channels & Groups</span>
                  </div>
                  <span className="text-[10px] font-bold px-1.5 py-0.2 rounded-full bg-teal-50 text-[#008080] tabular-nums">
                    {user ? realJoinedGroupsCount : 0}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => showToast('Subscribed to "Trade Pulse BD" Weekly Newsletter!')}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <Newspaper className="w-3.5 h-3.5 text-slate-400" />
                    <span>Newsletters</span>
                  </div>
                  <span className="text-[10px] text-[#008080] font-medium">Trade Pulse</span>
                </button>

                <button
                  type="button"
                  onClick={() => showToast('Next Event: Q4 Global Importers Summit · Oct 15, Dhaka')}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-2.5">
                    <Calendar className="w-3.5 h-3.5 text-slate-400" />
                    <span>Events & Expos</span>
                  </div>
                  <span className="text-[10px] font-bold text-amber-600 bg-amber-50 px-1.5 py-0.2 rounded">
                    Oct 15
                  </span>
                </button>
              </div>
            </div>

            {/* 4. Trending Topics Widget (Left Card 2) */}
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4">
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold text-slate-900 flex items-center gap-1.5 uppercase tracking-wider">
                  <TrendingUp className="w-3.5 h-3.5 text-[#008080]" />
                  <span>Market Trends</span>
                </h3>
                {selectedTag && (
                  <button
                    onClick={() => setSelectedTag(null)}
                    className="text-[11px] text-[#008080] hover:underline cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {trendingTopics.length === 0 ? (
                  <div className="py-2 px-1.5 text-xs text-slate-400 flex items-center justify-between">
                    <span>No trending topics yet</span>
                    <span className="text-[10px] tabular-nums">0 posts</span>
                  </div>
                ) : (
                  trendingTopics.map((topic) => {
                    const isActive = selectedTag === topic.tag;
                    return (
                      <button
                        key={topic.tag}
                        type="button"
                        onClick={() => {
                          setSelectedTag(isActive ? null : topic.tag);
                          showToast(
                            isActive
                              ? 'Removed topic filter'
                              : `Filtered feed by ${topic.label}`
                          );
                        }}
                        className={`w-full flex items-center justify-between text-left p-1.5 rounded-lg transition-colors cursor-pointer ${
                          isActive ? 'bg-teal-50 font-bold text-[#008080]' : 'hover:bg-slate-50'
                        }`}
                      >
                        <div>
                          <span className={`text-xs block ${isActive ? 'text-[#008080]' : 'text-slate-800'}`}>
                            {topic.label}
                          </span>
                          <span className="text-[10px] text-slate-400 tabular-nums">
                            {topic.postsCount.toLocaleString()} {topic.postsCount === 1 ? 'post' : 'posts'}
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-slate-400">›</span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </aside>

          {/* =========================================================================
              COLUMN 2 (CENTRAL FEED): Creator Box & Dynamic Unified Stream (Independent Scroll)
             ========================================================================= */}
          <main className="lg:col-span-8 xl:col-span-6 h-auto lg:h-full lg:overflow-y-auto custom-scrollbar space-y-4 pr-0 lg:pr-1.5 pb-8">
            {/* 1. Post Creator Box (Visible only when user is logged in) */}
            {user && (
              <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 sm:p-5">
                {/* Status / Feed Restriction Warning Alert Box */}
                {isPostingRestricted && (
                  <div className="mb-3.5 p-3.5 bg-amber-50 border border-amber-200 rounded-xl flex items-start gap-3 text-xs text-amber-900">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div className="flex-1">
                      <p className="font-bold text-amber-950">
                        {user?.is_banned
                          ? 'Account Banned'
                          : user?.is_suspended
                          ? 'Market Feed Suspended — Posts & Comments Disabled'
                          : user?.feed_restricted
                          ? 'Market Feed Posting & Commenting Restricted'
                          : isSellerLocked
                          ? 'Seller Account Locked'
                          : 'Merchant Approval Required'}
                      </p>
                      <p className="text-[11px] text-amber-800 mt-0.5 leading-relaxed">
                        {postRestrictionMessage}
                      </p>
                      {!user?.feed_restricted && !user?.is_suspended && !user?.is_banned && (
                        <div className="flex items-center gap-2 mt-1.5 text-[10px] text-amber-700">
                          <span>Status: <strong className="uppercase font-extrabold">{sellerStatus}</strong></span>
                          <span>·</span>
                          <span>Posts &amp; media publishing will unlock once KYC is verified by Super Admin.</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-2.5 sm:gap-3">
                  <OptimizedImage
                    src={profileAvatar}
                    alt={profileName}
                    sizes="44px"
                    className="w-10 h-10 sm:w-11 sm:h-11 rounded-full object-cover border border-slate-200 shrink-0"
                  />
                  <button
                    type="button"
                    disabled={isPostingRestricted}
                    onClick={() => handleOpenCreateModal('text')}
                    className={`flex-1 min-w-0 text-left px-4 py-2.5 text-xs sm:text-sm rounded-full border transition-all shadow-2xs truncate ${
                      isPostingRestricted
                        ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-75'
                        : 'text-slate-400 bg-slate-50 hover:bg-slate-100/80 border-slate-200/80 cursor-pointer hover:border-[#008080]/40'
                    }`}
                    title={isPostingRestricted ? postRestrictionMessage : 'Create a post'}
                  >
                    {isPostingRestricted
                      ? postRestrictionMessage || 'Post creation disabled...'
                      : 'Start a post, share bulk inquiry, or review a seller...'}
                  </button>
                  <button
                    type="button"
                    disabled={isPostingRestricted}
                    onClick={() => handleOpenCreateModal('poll')}
                    className={`inline-flex items-center justify-center gap-1.5 px-3.5 sm:px-4 py-2.5 rounded-full border text-xs sm:text-sm font-semibold transition-all whitespace-nowrap shrink-0 ${
                      isPostingRestricted
                        ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-75'
                        : 'bg-teal-50/70 text-[#008080] border-[#008080]/25 hover:bg-[#008080] hover:text-white hover:border-[#008080] cursor-pointer shadow-2xs'
                    }`}
                    title={isPostingRestricted ? postRestrictionMessage : 'Create a poll'}
                  >
                    <BarChart3 className="w-4 h-4 shrink-0" />
                    <span>Poll</span>
                  </button>
                </div>
              </div>
            )}

            {/* 2. Mobile & Tablet Horizontal Feed Filter Bar (Moved to Right Sidebar on Desktop xl+) */}
            <div className="xl:hidden flex items-center gap-2 border-b border-slate-200/80 pb-2 px-1 overflow-x-auto no-scrollbar">
              {feedFilterTabs.map((tab) => {
                const isActive = activeFilter === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveFilter(tab.key)}
                    className={`text-xs font-semibold pb-1.5 px-1.5 transition-colors cursor-pointer border-b-2 whitespace-nowrap shrink-0 flex items-center gap-1.5 ${
                      isActive
                        ? 'border-[#008080] text-[#008080]'
                        : 'border-transparent text-slate-500 hover:text-slate-800'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="tabular-nums text-[11px] opacity-80">({tab.count})</span>
                  </button>
                );
              })}
            </div>

            {/* 3. Loading Skeleton or Empty State if no matches */}
            {isLoadingFeed && filteredPosts.length === 0 ? (
              <div className="space-y-4">
                {[1, 2].map((sk) => (
                  <div key={sk} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 animate-pulse">
                    <div className="flex items-center gap-3">
                      <div className="w-11 h-11 rounded-full bg-slate-200" />
                      <div className="space-y-1.5 flex-1">
                        <div className="h-3.5 w-36 bg-slate-200 rounded" />
                        <div className="h-2.5 w-24 bg-slate-100 rounded" />
                      </div>
                    </div>
                    <div className="h-3 w-full bg-slate-100 rounded" />
                    <div className="h-3 w-4/5 bg-slate-100 rounded" />
                  </div>
                ))}
              </div>
            ) : filteredPosts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-teal-50 text-[#008080] flex items-center justify-center mx-auto">
                  <Search className="w-6 h-6 text-[#008080]" />
                </div>
                <h4 className="text-sm font-bold text-slate-800">No active posts found in this stream</h4>
                <p className="text-xs text-slate-500 max-w-sm mx-auto leading-relaxed">
                  Posts from suspended or locked sellers are automatically hidden from the marketplace. Try resetting your filters to view active community trade updates.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setActiveFilter('all');
                    setSelectedTag(null);
                    setSearchFilter('');
                  }}
                  className="px-4 py-2 bg-[#008080] text-white text-xs font-bold rounded-xl hover:bg-[#006666] transition-colors cursor-pointer"
                >
                  Reset All Filters
                </button>
              </div>
            ) : null}

            {/* 4. Unified Smart Personalized Feed Stream */}
            <div className="space-y-4">
              {filteredPosts.map((post, idx) => {
                const isCommentsOpen = openComments[post.id];
                const commentsList = post.comments || [];
                const isContentExpanded = expandedContent[post.id];
                const fullText = post.content || post.preview;
                const shouldTruncate = fullText.length > 240;
                const isHighlighted = highlightedPostId === post.id;

                return (
                  <React.Fragment key={post.id}>
                    <article
                      id={post.id}
                      className={`bg-white rounded-2xl border shadow-2xs overflow-visible transition-all duration-200 ${
                        isHighlighted
                          ? 'border-[#008080] ring-2 ring-[#008080]/30'
                          : 'border-slate-200/90 hover:border-slate-300'
                      }`}
                    >
                      {/* Post Header Row (Dynamic Facebook Style: Group Combo vs Clean Profile Post) */}
                      {(() => {
                        const groupName =
                          post.group && post.group.trim() && post.group.trim() !== 'General Discussion'
                            ? post.group.trim()
                            : null;
                        const openPostGroupModal = () => {
                          if (!groupName) return;
                          const matched = publicGroups.find(
                            (g) => g.name.toLowerCase() === groupName.toLowerCase()
                          ) || {
                            id: groupName,
                            name: groupName,
                            description: 'Community trade discussion group on AR Market BD.',
                            members: 1240,
                            image_url: getGroupAvatar(groupName),
                          };
                          setSelectedGroupForModal(matched);
                          setGroupBannerDropdownOpen(false);
                        };

                        return (
                          <div className="p-4 sm:p-5 pb-3 flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              {groupName ? (
                                <div
                                  onClick={openPostGroupModal}
                                  className="w-11 h-11 rounded-xl bg-teal-100 text-[#008080] flex items-center justify-center font-black text-sm border border-teal-100 shadow-2xs overflow-hidden shrink-0 cursor-pointer hover:opacity-90"
                                >
                                  {getGroupAvatar(groupName) ? (
                                    <OptimizedImage
                                      src={getGroupAvatar(groupName)}
                                      alt={groupName}
                                      sizes="44px"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    groupName.substring(0, 2).toUpperCase()
                                  )}
                                </div>
                              ) : (
                                <div
                                  data-testid="post-author-avatar"
                                  onClick={() => {
                                    const targetUid = post.authorId || post.author.id;
                                    if (targetUid) handleSelectProfile(targetUid);
                                  }}
                                  className="w-11 h-11 rounded-full bg-teal-100 text-[#008080] flex items-center justify-center font-bold text-sm border border-slate-200 shadow-2xs overflow-hidden shrink-0 cursor-pointer hover:opacity-90"
                                >
                                  {post.author.avatar ? (
                                    <OptimizedImage
                                      src={post.author.avatar}
                                      alt={post.author.name}
                                      sizes="44px"
                                      referrerPolicy="no-referrer"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    post.author.name.substring(0, 2).toUpperCase()
                                  )}
                                </div>
                              )}

                              <div className="min-w-0">
                                {groupName ? (
                                  <>
                                    <div className="flex items-center gap-2">
                                      <span
                                        onClick={openPostGroupModal}
                                        className="text-sm font-black text-slate-900 hover:text-[#008080] cursor-pointer transition-colors truncate"
                                      >
                                        {groupName}
                                      </span>

                                      {!(user?.joined_groups?.some((g) => g.name.toLowerCase() === groupName.toLowerCase())) &&
                                        !optimisticJoinedGroupNames.has(groupName.toLowerCase()) && (
                                          <button
                                            type="button"
                                            disabled={actionLoadingGroup === groupName}
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleJoinFromCarousel(groupName);
                                            }}
                                            className="text-[10px] font-bold text-[#008080] hover:text-white hover:bg-[#008080] bg-teal-50/50 border border-teal-100 px-2.5 py-0.5 rounded transition-all cursor-pointer disabled:opacity-50"
                                          >
                                            {actionLoadingGroup === groupName ? '...' : '+ Join'}
                                          </button>
                                        )}
                                    </div>

                                    <div className="flex items-center gap-2 text-[11px] text-slate-500 mt-0.5 flex-wrap">
                                      <div
                                        onClick={() => {
                                          const targetUid = post.authorId || post.author.id;
                                          if (targetUid) handleSelectProfile(targetUid);
                                        }}
                                        className="w-4 h-4 rounded-full overflow-hidden bg-slate-200 border border-slate-100 shrink-0 cursor-pointer hover:opacity-90"
                                      >
                                        {post.author.avatar ? (
                                          <OptimizedImage
                                            src={post.author.avatar}
                                            alt={post.author.name}
                                            sizes="24px"
                                            referrerPolicy="no-referrer"
                                            className="w-full h-full object-cover"
                                          />
                                        ) : (
                                          <span className="w-full h-full flex items-center justify-center text-[8px] font-bold text-slate-600">
                                            {post.author.name.substring(0, 2).toUpperCase()}
                                          </span>
                                        )}
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          const targetUid = post.authorId || post.author.id;
                                          if (targetUid) handleSelectProfile(targetUid);
                                        }}
                                        className="font-semibold text-slate-700 hover:text-[#008080] cursor-pointer inline-flex items-center gap-1"
                                      >
                                        <span>{post.author.name}</span>
                                        <SellerLevelBadge
                                          sellerId={post.authorId || post.author.id}
                                          level={post.author.sellerLevel}
                                          label={post.author.sellerLevelLabel}
                                          badgeUrl={post.author.sellerBadgeUrl}
                                          size="xs"
                                        />
                                      </button>
                                      {(() => {
                                        const targetUid = post.authorId || post.author.id;
                                        const isSelf = Boolean(user?.id && targetUid === user.id);
                                        const isFollowed = Boolean(
                                          targetUid && (followedIdSet.has(targetUid) || post.isFollowing)
                                        );
                                        if (!targetUid || isSelf) return null;
                                        return (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleToggleFollowAuthor(targetUid, post.author.name);
                                            }}
                                            className={`text-[10px] font-bold px-2 py-0.5 rounded-full border transition-colors cursor-pointer ${
                                              isFollowed
                                                ? 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-rose-50 hover:text-rose-600'
                                                : 'bg-teal-50 text-[#008080] border-teal-200 hover:bg-[#008080] hover:text-white'
                                            }`}
                                          >
                                            {isFollowed ? 'Following' : '+ Follow'}
                                          </button>
                                        );
                                      })()}
                                      <span aria-hidden="true">·</span>
                                      <span>{post.timeAgo}</span>
                                      <span aria-hidden="true">·</span>
                                      <Globe className="w-3 h-3 text-slate-400" aria-label="Public" />
                                      {post.isPinned && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="inline-flex items-center gap-1 font-bold text-[#008080]">
                                            <Pin className="w-2.5 h-2.5" />
                                            Pinned
                                          </span>
                                        </>
                                      )}
                                    </div>
                                  </>
                                ) : (
                                  <>
                                    <div className="flex items-center gap-1.5 flex-wrap">
                                      <button
                                        type="button"
                                        data-testid="post-author-name-btn"
                                        onClick={() => {
                                          const targetUid = post.authorId || post.author.id;
                                          if (targetUid) handleSelectProfile(targetUid);
                                        }}
                                        className="text-sm font-bold text-slate-900 hover:text-[#008080] transition-colors truncate cursor-pointer text-left"
                                      >
                                        {post.author.name}
                                      </button>
                                      <SellerLevelBadge
                                        sellerId={post.authorId || post.author.id}
                                        level={post.author.sellerLevel}
                                        label={post.author.sellerLevelLabel}
                                        badgeUrl={post.author.sellerBadgeUrl}
                                        size="xs"
                                      />
                                      {(() => {
                                        const targetUid = post.authorId || post.author.id;
                                        const isSelf = Boolean(user?.id && targetUid === user.id);
                                        const isFollowed = Boolean(
                                          targetUid && (followedIdSet.has(targetUid) || post.isFollowing)
                                        );
                                        if (!targetUid || isSelf) return null;
                                        return (
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              e.stopPropagation();
                                              handleToggleFollowAuthor(targetUid, post.author.name);
                                            }}
                                            className={`ml-1 text-[11px] font-bold px-2.5 py-0.5 rounded-full border transition-colors cursor-pointer ${
                                              isFollowed
                                                ? 'bg-slate-100 text-slate-600 border-slate-200 hover:bg-rose-50 hover:text-rose-600'
                                                : 'bg-teal-50 text-[#008080] border-teal-200 hover:bg-[#008080] hover:text-white'
                                            }`}
                                          >
                                            {isFollowed ? 'Following' : '+ Follow'}
                                          </button>
                                        );
                                      })()}
                                    </div>

                                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5">
                                      <span>{post.timeAgo}</span>
                                      <span aria-hidden="true">·</span>
                                      <Globe className="w-3 h-3 text-slate-400" aria-label="Public" />
                                      {post.isPinned && (
                                        <>
                                          <span aria-hidden="true">·</span>
                                          <span className="inline-flex items-center gap-1 font-bold text-[#008080]">
                                            <Pin className="w-2.5 h-2.5" />
                                            Pinned
                                          </span>
                                        </>
                                      )}
                                    </div>
                                  </>
                                )}
                              </div>
                            </div>

                      {/* Header Actions: 3-Dot Menu */}
                      <div className="relative">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActionMenuPostId(actionMenuPostId === post.id ? null : post.id);
                          }}
                          className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                            actionMenuPostId === post.id ? 'bg-slate-100 text-slate-900' : 'text-slate-400 hover:text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          <MoreHorizontal className="w-5 h-5" />
                        </button>

                        {actionMenuPostId === post.id && (
                          <div className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-xl border border-slate-100 z-50 overflow-hidden animate-in fade-in zoom-in duration-100">
                            {post.group && user?.joined_groups?.some(g => g.name === post.group) && (
                              <button
                                type="button"
                                onClick={() => handleToggleGroupJoin(post.group!)}
                                className="w-full text-left px-4 py-2.5 text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-2 transition-colors cursor-pointer border-b border-slate-50"
                              >
                                <UserMinus className="w-4 h-4" />
                                <span>Leave Group</span>
                              </button>
                            )}

                            {(() => {
                              const authorId = post.authorId || post.author?.id;
                              const authorName = post.author?.name;
                              const isAuthor = Boolean(
                                user &&
                                ((authorId && user.id === authorId) || (authorName && user.name === authorName))
                              );

                              if (isAuthor) {
                                return (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenEditModal(post)}
                                      className="w-full text-left px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-2 transition-colors cursor-pointer border-b border-slate-50"
                                    >
                                      <Pencil className="w-4 h-4 text-[#008080]" />
                                      <span>Edit Post</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeletePost(post.id)}
                                      className="w-full text-left px-4 py-2.5 text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-2 transition-colors cursor-pointer"
                                    >
                                      <Trash2 className="w-4 h-4 text-rose-600" />
                                      <span>Delete Post</span>
                                    </button>
                                  </>
                                );
                              }

                              return (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      handleToggleSave(post.id);
                                      setActionMenuPostId(null);
                                    }}
                                    className="w-full text-left px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-2 transition-colors cursor-pointer border-b border-slate-50"
                                  >
                                    <Bookmark className={`w-4 h-4 ${post.isSaved ? 'text-[#008080] fill-[#008080]' : 'text-slate-400'}`} />
                                    <span>{post.isSaved ? 'Unsave Post' : 'Save Post'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleHidePost(post.id)}
                                    className="w-full text-left px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-2 transition-colors cursor-pointer border-b border-slate-50"
                                  >
                                    <EyeOff className="w-4 h-4 text-slate-400" />
                                    <span>Hide Post</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleOpenReportPostModal(post)}
                                    className="w-full text-left px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-2 transition-colors cursor-pointer"
                                  >
                                    <Flag className="w-4 h-4 text-rose-500" />
                                    <span>Report Post</span>
                                  </button>
                                  {post.group && (
                                    <button
                                      type="button"
                                      onClick={() => handleReportGroup(post.group!)}
                                      className="w-full text-left px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-2 transition-colors cursor-pointer border-t border-slate-50"
                                    >
                                      <Flag className="w-4 h-4 text-slate-400" />
                                      <span>Report Group</span>
                                    </button>
                                  )}
                                </>
                              );
                            })()}
                          </div>
                        )}
                      </div>
                          </div>
                        );
                      })()}

                    {/* Post Content */}
                    {(post.title || fullText) && (
                      <div className="px-4 sm:px-5 pb-3 space-y-2">
                        {/* Topic Title (only rendered when present) */}
                        {post.title && (
                          <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                            {post.title}
                          </h3>
                        )}

                        {/* Text Body */}
                        {fullText && (
                          <div className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                            {shouldTruncate && !isContentExpanded
                              ? renderTextWithMentions(`${fullText.slice(0, 240)}... `, handleSelectProfile)
                              : renderTextWithMentions(fullText, handleSelectProfile)}

                            {shouldTruncate && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedContent((prev) => ({
                                    ...prev,
                                    [post.id]: !isContentExpanded,
                                  }))
                                }
                                className="font-bold text-[#008080] hover:underline cursor-pointer ml-1 inline-block"
                              >
                                {isContentExpanded ? 'show less' : '...see more'}
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Facebook-Style Interactive Poll Card with Countdown & Expiry Lock */}
                    {post.poll && (() => {
                      const pollStatus = formatPollTimeRemaining(post.poll.endsAt, post.poll.isClosed);
                      const isPollClosed = Boolean(pollStatus.closed || post.poll.isClosed);
                      return (
                        <div className="mx-4 sm:mx-5 mb-3.5 p-3.5 sm:p-4 rounded-2xl border border-slate-200/90 bg-slate-50/75 space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#008080]">
                                  <BarChart3 className="w-3.5 h-3.5 shrink-0" />
                                  <span>Community Poll</span>
                                </span>
                                {(post.poll.endsAt || post.poll.isClosed) && (
                                  <span
                                    className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                                      isPollClosed
                                        ? 'bg-slate-200/80 text-slate-700 border-slate-300'
                                        : 'bg-teal-50 text-[#008080] border-teal-200'
                                    }`}
                                  >
                                    <Clock className="w-3 h-3" />
                                    <span>{pollStatus.label}</span>
                                  </span>
                                )}
                              </div>
                              <h4 className="text-sm sm:text-[15px] font-bold text-slate-900 leading-snug">
                                {post.poll.question}
                              </h4>
                            </div>
                            <span className="text-[11px] font-semibold text-slate-500 tabular-nums whitespace-nowrap shrink-0 mt-0.5">
                              {post.poll.totalVotes}{' '}
                              {post.poll.totalVotes === 1 ? 'vote' : 'votes'}
                            </span>
                          </div>

                          <div className="space-y-2" role="radiogroup" aria-label={post.poll.question}>
                            {post.poll.options.map((opt) => {
                              const isSelected = post.poll?.userSelectedOptionId === opt.id;
                              const isVoting = votingPostId === post.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  role="radio"
                                  aria-checked={isSelected}
                                  disabled={isVoting || isPollClosed}
                                  onClick={() => handlePollVote(post.id, opt.id)}
                                  className={`relative w-full text-left rounded-xl border px-3.5 py-2.5 overflow-hidden transition-all disabled:opacity-80 ${
                                    isPollClosed ? 'cursor-not-allowed' : 'cursor-pointer'
                                  } ${
                                    isSelected
                                      ? 'border-[#008080] bg-white shadow-2xs ring-1 ring-[#008080]/20'
                                      : isPollClosed
                                      ? 'border-slate-200 bg-white'
                                      : 'border-slate-200 bg-white hover:border-[#008080]/50 hover:bg-teal-50/20'
                                  }`}
                                >
                                  <div
                                    className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                                      isSelected ? 'bg-[#008080]/15' : 'bg-slate-200/55'
                                    }`}
                                    style={{ width: `${Math.max(0, Math.min(100, opt.percentage))}%` }}
                                    aria-hidden="true"
                                  />
                                  <div className="relative z-10 flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      {isSelected ? (
                                        <CheckCircle2 className="w-4 h-4 text-[#008080] shrink-0" />
                                      ) : (
                                        <span className="w-4 h-4 rounded-full border-2 border-slate-300 shrink-0" />
                                      )}
                                      <span
                                        className={`text-xs sm:text-sm truncate ${
                                          isSelected
                                            ? 'font-bold text-slate-900'
                                            : 'font-medium text-slate-700'
                                        }`}
                                      >
                                        {opt.text}
                                      </span>
                                    </div>
                                    <div className="flex items-center gap-2 shrink-0 tabular-nums">
                                      <span className="text-[11px] text-slate-500">
                                        ({opt.votesCount})
                                      </span>
                                      <span
                                        className={`text-xs font-bold min-w-[2.5rem] text-right ${
                                          isSelected ? 'text-[#008080]' : 'text-slate-700'
                                        }`}
                                      >
                                        {opt.percentage}%
                                      </span>
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>

                          {isPollClosed ? (
                            <p className="text-[11px] text-slate-500 font-medium">
                              This poll has ended. Final results are locked.
                            </p>
                          ) : post.poll.userSelectedOptionId ? (
                            <p className="text-[11px] text-slate-500">
                              Your vote is recorded. Click another choice anytime to change your vote.
                            </p>
                          ) : null}
                        </div>
                      );
                    })()}

                    {/* Attached Media (Video or Single/Multiple Images) */}
                    {post.videoUrl ? (
                      <div className="relative bg-slate-950 overflow-hidden max-h-[460px] border-y border-slate-100">
                        <video
                          controls
                          preload="metadata"
                          playsInline
                          src={post.videoUrl}
                          className="w-full max-h-[460px] bg-black"
                        />
                      </div>
                    ) : post.mediaUrls && post.mediaUrls.length > 1 ? (
                      <div className="grid grid-cols-2 gap-1 bg-slate-100 border-y border-slate-100">
                        {post.mediaUrls.slice(0, 4).map((imgSrc, imgIdx) => {
                          const extraCount = post.mediaUrls!.length - 4;
                          return (
                            <button
                              key={imgIdx}
                              type="button"
                              onClick={() =>
                                setLightboxState({
                                  images: post.mediaUrls!,
                                  initialIndex: imgIdx,
                                  caption: post.title || post.author.name,
                                })
                              }
                              aria-label={`View post photo ${imgIdx + 1} in full view`}
                              className={`relative overflow-hidden bg-slate-900 cursor-zoom-in text-left block w-full ${
                                post.mediaUrls!.length === 3 && imgIdx === 0
                                  ? 'col-span-2 max-h-72'
                                  : 'h-56'
                              }`}
                            >
                              <OptimizedImage
                                src={imgSrc}
                                alt={`Post photo ${imgIdx + 1}`}
                                sizes="(max-width: 1024px) 50vw, 350px"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover hover:scale-[1.01] transition-transform duration-300"
                              />
                              {imgIdx === 3 && extraCount > 0 && (
                                <div className="absolute inset-0 bg-slate-950/60 flex items-center justify-center text-white text-lg font-extrabold tabular-nums">
                                  +{extraCount}
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    ) : post.mediaUrl ? (
                      post.mediaType === 'video' ? (
                        <div className="relative bg-slate-950 overflow-hidden max-h-[460px] border-y border-slate-100">
                          <OptimizedImage
                            src={post.mediaUrl}
                            alt={post.title || 'Post photo'}
                            sizes="(max-width: 1024px) 100vw, 700px"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover max-h-[460px] hover:scale-[1.01] transition-transform duration-300"
                          />
                          <div className="absolute inset-0 bg-black/30 flex items-center justify-center">
                            <div className="w-14 h-14 rounded-full bg-white/90 text-[#008080] flex items-center justify-center shadow-lg hover:scale-110 transition-transform cursor-pointer">
                              <Play className="w-6 h-6 fill-current ml-1" />
                            </div>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxState({
                              images: [post.mediaUrl!],
                              initialIndex: 0,
                              caption: post.title || post.author.name,
                            })
                          }
                          aria-label="View post photo in full view"
                          className="block w-full relative bg-slate-950 overflow-hidden max-h-[460px] border-y border-slate-100 cursor-zoom-in"
                        >
                          <OptimizedImage
                            src={post.mediaUrl}
                            alt={post.title || 'Post photo'}
                            sizes="(max-width: 1024px) 100vw, 700px"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover max-h-[460px] hover:scale-[1.01] transition-transform duration-300"
                          />
                        </button>
                      )
                    ) : null}

                    {/* Reaction Metrics Line */}
                    <div className="px-4 sm:px-5 py-2.5 flex items-center justify-between text-xs text-slate-500 border-b border-slate-100">
                      <div className="flex items-center gap-1.5">
                        <div className="flex -space-x-1 items-center">
                          <span className="w-4 h-4 rounded-full bg-[#008080] text-white flex items-center justify-center text-[9px] font-bold">
                            👍
                          </span>
                          <span className="w-4 h-4 rounded-full bg-rose-500 text-white flex items-center justify-center text-[9px] font-bold">
                            ❤️
                          </span>
                        </div>
                        <span className="tabular-nums font-medium text-slate-700">
                          {post.likesCount}
                        </span>
                      </div>

                      <div className="flex items-center gap-3 text-slate-400">
                        <button
                          type="button"
                          onClick={() => handleToggleComments(post.id)}
                          className="hover:text-slate-700 hover:underline cursor-pointer"
                        >
                          <span className="tabular-nums font-medium text-slate-600">
                            {post.repliesCount}
                          </span>{' '}
                          comments
                        </button>
                        <span>·</span>
                        <span className="tabular-nums">
                          {post.sharesCount ?? 0} {(post.sharesCount ?? 0) === 1 ? 'share' : 'shares'}
                        </span>
                      </div>
                    </div>

                    {/* Action Buttons Row */}
                    <div className="px-2 sm:px-4 py-1 flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => handleToggleLike(post.id)}
                        className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                          post.isLiked
                            ? 'text-[#008080] bg-teal-50/60 font-bold'
                            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                        }`}
                      >
                        <ThumbsUp className={`w-4 h-4 ${post.isLiked ? 'fill-current text-[#008080]' : ''}`} />
                        <span>Like</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCommentActionClick(post.id)}
                        className={`flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold transition-colors cursor-pointer ${
                          isCommentsOpen
                            ? 'text-[#008080] bg-teal-50/60 font-bold'
                            : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                        }`}
                      >
                        <MessageSquare className="w-4 h-4" />
                        <span>Comment</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSharePost(post)}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
                      >
                        <Share2 className="w-4 h-4" />
                        <span>Share</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          showToast('Trade message opened with author');
                        }}
                        className="flex-1 flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
                      >
                        <Send className="w-4 h-4" />
                        <span>Send</span>
                      </button>
                    </div>

                    {/* Expandable Comments Section */}
                    {isCommentsOpen && (
                      <div className="border-t border-slate-100 bg-slate-50/70 p-4 sm:p-5 space-y-4 rounded-b-2xl animate-in fade-in duration-200">
                        {/* New Comment Input (Logged-in users only) */}
                        {user ? (
                          isFeedRestricted ? (
                            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900 flex items-center gap-2">
                              <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                              <span>
                                {postRestrictionMessage ||
                                  'Your account is restricted from creating Market Feed posts and comments.'}
                              </span>
                            </div>
                          ) : (
                            <div className="flex items-start gap-3">
                              <OptimizedImage
                                src={profileAvatar}
                                alt={profileName}
                                sizes="32px"
                                className="w-8 h-8 rounded-full object-cover border border-slate-200 shrink-0 mt-0.5"
                              />
                              <div className="flex-1 space-y-2">
                                <MentionInput
                                  isSingleLine={true}
                                  dropdownPosition="above"
                                  value={commentInputs[post.id] || ''}
                                  onChange={(val) => {
                                    setCommentInputs({
                                      ...commentInputs,
                                      [post.id]: val,
                                    });
                                    if (commentValidationErrors[post.id]) {
                                      setCommentValidationErrors((prev) => {
                                        const next = { ...prev };
                                        delete next[post.id];
                                        return next;
                                      });
                                    }
                                  }}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      handleAddComment(post.id);
                                    }
                                  }}
                                  placeholder="Add a comment or ask for pricing..."
                                  className="w-full px-3.5 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]/30 shadow-2xs"
                                />
                                {commentValidationErrors[post.id] && (
                                  <div
                                    role="alert"
                                    className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[11px] font-semibold flex items-start gap-2"
                                  >
                                    <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0 mt-0.5" />
                                    <span>{commentValidationErrors[post.id]}</span>
                                  </div>
                                )}
                                <div className="flex justify-end">
                                  <button
                                    type="button"
                                    onClick={() => handleAddComment(post.id)}
                                    disabled={
                                      !commentInputs[post.id]?.trim() ||
                                      isSubmittingCommentPostId === post.id
                                    }
                                    className="px-3 py-1 bg-[#008080] hover:bg-[#006666] disabled:opacity-40 text-white font-bold text-xs rounded-lg transition-colors cursor-pointer shadow-2xs"
                                  >
                                    {isSubmittingCommentPostId === post.id
                                      ? 'Posting...'
                                      : 'Comment'}
                                  </button>
                                </div>
                              </div>
                            </div>
                          )
                        ) : (
                          <div className="flex items-center justify-between gap-3 p-3 bg-white border border-slate-200 rounded-xl text-xs text-slate-600">
                            <span>Please login to like or comment on posts.</span>
                            {onOpenAuth && (
                              <button
                                type="button"
                                onClick={onOpenAuth}
                                className="px-3 py-1.5 bg-[#008080] hover:bg-[#006666] text-white font-bold text-xs rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                              >
                                Login
                              </button>
                            )}
                          </div>
                        )}

                        {/* Existing Comments List */}
                        {commentsList.filter((c) => !hiddenCommentIds.includes(c.id)).length > 0 && (
                          <div className="space-y-3 pt-2">
                            {commentsList
                              .filter((c) => !hiddenCommentIds.includes(c.id))
                              .map((comm) => {
                                const isOwnComment = Boolean(
                                  user &&
                                    (comm.userId === user.id || comm.author?.id === user.id) &&
                                    !comm.id.startsWith('c-')
                                );
                                const isCommMenuOpen = actionMenuCommentId === comm.id;

                                return (
                                  <div key={comm.id} className="flex items-start gap-2.5">
                                    <div
                                      onClick={() => {
                                        const uid = comm.userId || comm.author?.id;
                                        if (uid) handleSelectProfile(uid);
                                      }}
                                      className="cursor-pointer hover:opacity-90 shrink-0 mt-0.5"
                                    >
                                      <OptimizedImage
                                        src={
                                          comm.author.avatar ||
                                          'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=200&h=200&q=80'
                                        }
                                        alt={comm.author.name}
                                        sizes="28px"
                                        className="w-7 h-7 rounded-full object-cover border border-slate-200"
                                      />
                                    </div>
                                    <div className="flex-1 bg-white p-3 rounded-2xl border border-slate-200/80 shadow-2xs text-xs relative">
                                      <div className="flex items-center justify-between mb-1 gap-2">
                                        <strong className="text-slate-900 font-bold inline-flex items-center gap-1">
                                          <button
                                            type="button"
                                            onClick={() => {
                                              const uid = comm.userId || comm.author?.id;
                                              if (uid) handleSelectProfile(uid);
                                            }}
                                            className="hover:text-[#008080] transition-colors cursor-pointer text-left font-bold"
                                          >
                                            {comm.author.name}
                                          </button>
                                          <SellerLevelBadge
                                            sellerId={comm.userId || comm.author.id}
                                            level={comm.author.sellerLevel}
                                            label={comm.author.sellerLevelLabel}
                                            badgeUrl={comm.author.sellerBadgeUrl}
                                            size="xs"
                                          />
                                        </strong>
                                        <div className="flex items-center gap-1.5 shrink-0 relative">
                                          <span className="text-[10px] text-slate-400">
                                            {comm.timeAgo}
                                          </span>
                                          <button
                                            type="button"
                                            aria-label={`Comment actions for ${comm.author.name}`}
                                            onClick={() =>
                                              setActionMenuCommentId(
                                                isCommMenuOpen ? null : comm.id
                                              )
                                            }
                                            className="p-1 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-md transition-colors cursor-pointer"
                                          >
                                            <MoreVertical className="w-3.5 h-3.5" />
                                          </button>

                                          {isCommMenuOpen && (
                                            <div className="absolute right-0 top-6 z-30 w-40 bg-white rounded-xl border border-slate-200 shadow-lg py-1 overflow-hidden">
                                              <button
                                                type="button"
                                                onClick={() =>
                                                  handleOpenReportCommentModal(post, comm)
                                                }
                                                className="w-full text-left px-3 py-2 text-[11px] font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-2 transition-colors cursor-pointer"
                                              >
                                                <Flag className="w-3.5 h-3.5 text-rose-500" />
                                                <span>Report Comment</span>
                                              </button>
                                              {isOwnComment && (
                                                <button
                                                  type="button"
                                                  onClick={() =>
                                                    handleDeleteComment(post.id, comm.id)
                                                  }
                                                  className="w-full text-left px-3 py-2 text-[11px] font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-2 transition-colors cursor-pointer border-t border-slate-100"
                                                >
                                                  <Trash2 className="w-3.5 h-3.5" />
                                                  <span>Delete Comment</span>
                                                </button>
                                              )}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                      <p className="text-[11px] text-slate-500 mb-1">
                                        {comm.author.role}
                                      </p>
                                      <div className="text-slate-800 leading-relaxed">
                                        {renderTextWithMentions(comm.content, handleSelectProfile)}
                                      </div>
                                    </div>
                                  </div>
                                );
                              })}
                          </div>
                        )}
                      </div>
                    )}
                  </article>

                    {/* Horizontal Product Discovery Strip (every 5-7 posts, default 6) */}
                    {(() => {
                      const productInterval = Math.max(5, Math.min(7, carouselConfig.productIntervalMax || 6));
                      const showProductStrip =
                        discoverProducts.length > 0 &&
                        (filteredPosts.length >= productInterval
                          ? (idx + 1) % productInterval === 0
                          : idx === Math.min(2, filteredPosts.length - 1));
                      if (!showProductStrip) return null;
                      return (
                        <HorizontalProductDiscovery
                          products={discoverProducts}
                          onSelectProduct={(prod) => {
                            if (user?.id) {
                              marketFeedApi.trackSignals({
                                signalType: 'category',
                                signalKey: prod.category,
                                weight: 1.5,
                                userId: user.id,
                              });
                            }
                            if (onSelectProduct) {
                              onSelectProduct({
                                ...(prod as any),
                                rating: 5,
                                reviewsCount: 0,
                                description: prod.title,
                              });
                            } else {
                              window.location.href = `/product/${prod.id}`;
                            }
                          }}
                          onSeeAllProducts={() => {
                            window.location.href = '/products';
                          }}
                        />
                      );
                    })()}

                    {/* Discover Groups Carousel (every 10-15 posts, default 12; unjoined active groups only) */}
                    {(() => {
                      const groupInterval = Math.max(10, Math.min(15, carouselConfig.groupIntervalMin || 12));
                      const shortFallbackIdx = Math.min(4, filteredPosts.length - 1);
                      const showGroupStrip =
                        unjoinedGroups.length > 0 &&
                        (filteredPosts.length >= groupInterval
                          ? (idx + 1) % groupInterval === 0
                          : filteredPosts.length >= 2 && idx === shortFallbackIdx);
                      if (!showGroupStrip) return null;
                      return (
                        <DiscoverGroupsCarousel
                          groups={unjoinedGroups}
                          onJoinGroup={handleJoinFromCarousel}
                          onViewGroup={(group) => {
                            setSelectedGroupForModal(group);
                            setGroupBannerDropdownOpen(false);
                          }}
                          loadingGroupName={actionLoadingGroup}
                          onSeeAllGroups={() => setIsAllGroupsModalOpen(true)}
                        />
                      );
                    })()}
                  </React.Fragment>
                );
              })}

              {/* Fallback when feed has < 2 posts */}
              {filteredPosts.length < 2 && unjoinedGroups.length > 0 && (
                <DiscoverGroupsCarousel
                  groups={unjoinedGroups}
                  onJoinGroup={handleJoinFromCarousel}
                  onViewGroup={(group) => {
                    setSelectedGroupForModal(group);
                    setGroupBannerDropdownOpen(false);
                  }}
                  loadingGroupName={actionLoadingGroup}
                  onSeeAllGroups={() => setIsAllGroupsModalOpen(true)}
                />
              )}

              {/* Cursor Infinite Scroll Sentinel + Load More Fallback */}
              <div ref={loadMoreSentinelRef} className="pt-2 flex flex-col items-center justify-center gap-2">
                {hasMorePosts && (
                  <button
                    type="button"
                    disabled={isLoadingMore}
                    onClick={handleLoadMorePosts}
                    className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-white border border-slate-200 hover:border-[#008080] text-xs font-bold text-[#008080] shadow-2xs transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {isLoadingMore ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Loading more posts...</span>
                      </>
                    ) : (
                      <span>Load More Posts</span>
                    )}
                  </button>
                )}
              </div>
            </div>
          </main>

          {/* =========================================================================
              COLUMN 3 (RIGHT SIDEBAR): Vertical Feed Filter Panel (Desktop xl+)
             ========================================================================= */}
          <aside className="hidden xl:block xl:col-span-3 xl:h-full xl:overflow-y-auto custom-scrollbar space-y-4 xl:pl-1 pb-6">
            <div className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4">
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-7 h-7 rounded-lg bg-teal-50 text-[#008080] flex items-center justify-center">
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <h3 className="text-xs font-bold text-slate-900 tracking-tight">
                      Feed Filters
                    </h3>
                    <p className="text-[11px] text-slate-400">
                      Switch stream view
                    </p>
                  </div>
                </div>

                {(activeFilter !== 'all' || selectedTag || searchFilter.trim()) && (
                  <button
                    type="button"
                    onClick={() => {
                      setActiveFilter('all');
                      setSelectedTag(null);
                      setSearchFilter('');
                    }}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#008080] hover:text-[#006666] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    title="Reset all filters"
                  >
                    <RotateCcw className="w-3 h-3" />
                    <span>Reset</span>
                  </button>
                )}
              </div>

              <nav aria-label="Market feed filters" className="space-y-1">
                {feedFilterTabs.map((tab) => {
                  const Icon = tab.icon;
                  const isActive = activeFilter === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => setActiveFilter(tab.key)}
                      className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[#008080]/10 text-[#008080] font-bold'
                          : 'text-slate-700 font-medium hover:bg-slate-50 hover:text-slate-900'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon
                          className={`w-4 h-4 shrink-0 ${
                            isActive ? 'text-[#008080]' : 'text-slate-400'
                          }`}
                        />
                        <span className="truncate whitespace-nowrap">{tab.label}</span>
                      </span>
                      <span
                        className={`tabular-nums text-[11px] font-bold px-2 py-0.5 rounded-md shrink-0 ${
                          isActive
                            ? 'bg-[#008080] text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {tab.count}
                      </span>
                    </button>
                  );
                })}
              </nav>

              {(selectedTag || searchFilter.trim()) && (
                <div className="mt-3 pt-3 border-t border-slate-100 space-y-1.5 text-[11px] text-slate-500">
                  {selectedTag && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate">
                        Topic: <strong className="text-slate-800">{selectedTag}</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => setSelectedTag(null)}
                        className="text-[#008080] font-semibold hover:underline cursor-pointer shrink-0"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                  {searchFilter.trim() && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate">
                        Search: <strong className="text-slate-800">"{searchFilter.trim()}"</strong>
                      </span>
                      <button
                        type="button"
                        onClick={() => setSearchFilter('')}
                        className="text-[#008080] font-semibold hover:underline cursor-pointer shrink-0"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Featured Products Auto-Slider (Top slot below Feed Filters when available) */}
            <SidebarProductSlider
              title="Featured Products"
              subtitle="Verified highlights"
              variant="featured"
              products={featuredProducts}
              onSelectProduct={handleSliderProductClick}
              intervalMs={1800}
            />

            {/* Trending Products Auto-Slider (Sits below Featured, or moves to top slot if Featured is empty) */}
            <SidebarProductSlider
              title="Trending Products"
              subtitle="Hot demand picks"
              variant="trending"
              products={trendingProducts}
              onSelectProduct={handleSliderProductClick}
              intervalMs={1800}
            />
          </aside>
        </div>
      </div>

      {/* =========================================================================
          CREATE POST / POLL MODAL
         ========================================================================= */}
      {isCreateModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 overflow-y-auto">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
            onClick={() => setIsCreateModalOpen(false)}
          />

          <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden z-10 p-6 animate-in zoom-in-95 duration-200 my-auto max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <OptimizedImage
                  src={profileAvatar}
                  alt={profileName}
                  sizes="40px"
                  className="w-10 h-10 rounded-full object-cover border border-slate-200"
                />
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{profileName}</h3>
                  <div className="flex items-center gap-1 text-[11px] text-slate-500">
                    <Globe className="w-3 h-3 text-slate-400" />
                    <span>Post to Verified Public Traders</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setIsCreateModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Post vs Poll Mode Tabs */}
            <div className="grid grid-cols-2 gap-2 pt-3">
              <button
                type="button"
                onClick={() => {
                  setComposerMode('text');
                  setPostValidationError(null);
                }}
                className={`py-2 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                  composerMode === 'text'
                    ? 'bg-[#008080] text-white border-[#008080] shadow-xs'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>Standard Post</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setComposerMode('poll');
                  setPostValidationError(null);
                }}
                className={`py-2 px-3 rounded-xl text-xs font-bold border transition-colors cursor-pointer flex items-center justify-center gap-1.5 ${
                  composerMode === 'poll'
                    ? 'bg-[#008080] text-white border-[#008080] shadow-xs'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" />
                <span>Create Poll</span>
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleCreatePostSubmit} className="space-y-4 pt-4">
              {/* Top: Clean Text Area */}
              <div>
                <MentionInput
                  rows={composerMode === 'poll' ? 2 : 5}
                  value={newContent}
                  onChange={(val) => {
                    setNewContent(val);
                    if (postValidationError) setPostValidationError(null);
                  }}
                  placeholder={
                    composerMode === 'poll'
                      ? 'Add optional context about this poll...'
                      : 'What do you want to talk about? Share trade updates or sourcing requests...'
                  }
                  className="w-full text-sm text-slate-800 placeholder-slate-400 border border-slate-200 rounded-xl p-3.5 focus:outline-none focus:border-[#008080] focus:ring-2 focus:ring-[#008080]/15 resize-y bg-white"
                />
              </div>

              {/* Validation Error Banner (Phone Numbers & External 3rd-Party Links Blocked) */}
              {postValidationError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{postValidationError}</span>
                </div>
              )}

              {composerMode === 'poll' ? (
                <div className="space-y-3 p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="market-feed-poll-question"
                      className="block text-xs font-bold text-slate-800"
                    >
                      Poll Question
                    </label>
                    <input
                      id="market-feed-poll-question"
                      type="text"
                      maxLength={280}
                      value={pollQuestion}
                      onChange={(e) => {
                        setPollQuestion(e.target.value);
                        if (postValidationError) setPostValidationError(null);
                      }}
                      placeholder="Ask a question for the community..."
                      className="w-full px-3.5 py-2.5 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] focus:ring-2 focus:ring-[#008080]/15"
                    />
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-700">
                        Choices ({pollOptions.length}/6)
                      </span>
                      <span className="text-[11px] text-slate-400">Single choice vote</span>
                    </div>

                    {pollOptions.map((optValue, idx) => (
                      <div key={idx} className="flex items-center gap-2">
                        <input
                          type="text"
                          maxLength={120}
                          value={optValue}
                          onChange={(e) => handlePollOptionChange(idx, e.target.value)}
                          placeholder={`Option ${idx + 1}`}
                          aria-label={`Poll option ${idx + 1}`}
                          className="flex-1 px-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] focus:ring-2 focus:ring-[#008080]/15"
                        />
                        {pollOptions.length > 2 && (
                          <button
                            type="button"
                            onClick={() => handleRemovePollOption(idx)}
                            aria-label={`Remove option ${idx + 1}`}
                            className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-xl border border-slate-200 bg-white transition-colors cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    ))}

                    {pollOptions.length < 6 && (
                      <button
                        type="button"
                        onClick={handleAddPollOption}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-[#008080] hover:text-[#006666] px-2.5 py-1.5 rounded-lg hover:bg-teal-50 transition-colors cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Option</span>
                      </button>
                    )}
                  </div>

                  {/* Poll Duration Selector (Presets + Custom End Date) */}
                  <div className="pt-2 border-t border-slate-200/80 space-y-2">
                    <label className="block text-xs font-bold text-slate-700">
                      Poll Duration
                    </label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {POLL_DURATION_PRESETS.map((preset) => {
                        const active = pollDurationPreset === preset.key;
                        return (
                          <button
                            key={preset.key}
                            type="button"
                            onClick={() => {
                              setPollDurationPreset(preset.key);
                              if (postValidationError) setPostValidationError(null);
                            }}
                            className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-colors cursor-pointer ${
                              active
                                ? 'bg-[#008080] text-white border-[#008080]'
                                : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>

                    {pollDurationPreset === 'custom' && (
                      <div className="pt-1">
                        <label
                          htmlFor="poll-custom-end-date"
                          className="block text-[11px] font-semibold text-slate-600 mb-1"
                        >
                          Custom End Date &amp; Time
                        </label>
                        <input
                          id="poll-custom-end-date"
                          type="datetime-local"
                          value={pollCustomEndDate}
                          onChange={(e) => {
                            setPollCustomEndDate(e.target.value);
                            if (postValidationError) setPostValidationError(null);
                          }}
                          className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                        />
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                /* Bottom: Multiple Images Upload (Images Only - Zero Video/Other Media) */
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-700 flex items-center gap-1.5">
                      <ImageIcon className="w-4 h-4 text-[#008080]" />
                      <span>Upload Photos ({newImageUrls.length}/8)</span>
                    </span>
                    <span className="text-[11px] text-slate-400">
                      All image formats · Auto AVIF/WebP
                    </span>
                  </div>

                  <label
                    className={`flex items-center justify-center gap-2 w-full py-3 px-4 rounded-xl border border-dashed transition-colors text-xs font-semibold ${
                      newImageUrls.length >= 8 || isUploadingFeedImages
                        ? 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
                        : 'border-teal-300 bg-teal-50/40 hover:bg-teal-50 text-[#008080] cursor-pointer'
                    }`}
                  >
                    <Upload className="w-4 h-4" />
                    <span>
                      {isUploadingFeedImages
                        ? 'Uploading images...'
                        : newImageUrls.length >= 8
                        ? 'Maximum 8 images reached'
                        : 'Select Multiple Images'}
                    </span>
                    <input
                      type="file"
                      multiple
                      accept="image/*"
                      disabled={newImageUrls.length >= 8 || isUploadingFeedImages}
                      onChange={handleFeedImagesSelect}
                      className="hidden"
                    />
                  </label>

                  {newImageUrls.length > 0 && (
                    <div className="grid grid-cols-4 gap-2 pt-1">
                      {newImageUrls.map((url, idx) => (
                        <div
                          key={`${url}-${idx}`}
                          className="relative group h-20 rounded-xl overflow-hidden border border-slate-200 bg-slate-100"
                        >
                          <OptimizedImage
                            src={url}
                            alt={`Selected upload ${idx + 1}`}
                            sizes="120px"
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveUploadedImage(idx)}
                            aria-label={`Remove image ${idx + 1}`}
                            className="absolute top-1 right-1 w-5 h-5 rounded-full bg-slate-900/75 hover:bg-rose-600 text-white flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Submit Row */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <div className="flex items-center gap-2 text-xs text-slate-500">
                  <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
                  <span>Verified Escrow Post</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSellerRestricted || isUploadingFeedImages || isSubmittingFeedPost}
                    className="px-5 py-2 text-xs font-bold text-white bg-[#008080] hover:bg-[#006666] disabled:opacity-40 disabled:cursor-not-allowed rounded-xl shadow-md shadow-[#008080]/20 transition-all cursor-pointer"
                  >
                    {isSubmittingFeedPost
                      ? 'Posting...'
                      : composerMode === 'poll'
                      ? editingPostId
                        ? 'Update Poll'
                        : 'Publish Poll'
                      : editingPostId
                      ? 'Update Post'
                      : 'Post to Feed'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* =========================================================================
          ANALYTICS MODAL (Profile & Post Engagement Metrics)
         ========================================================================= */}
      {isAnalyticsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
            onClick={() => setIsAnalyticsModalOpen(false)}
          />

          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden z-10 p-6 animate-in zoom-in-95 duration-200">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-teal-50 text-[#008080] flex items-center justify-center">
                  <BarChart2 className="w-4 h-4 text-[#008080]" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Trade Analytics</h3>
                  <p className="text-[11px] text-slate-400">Past 7 Days Performance</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsAnalyticsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="py-4 space-y-4">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 bg-slate-50 border border-slate-150 rounded-xl">
                  <span className="text-slate-500 block">Profile Viewers</span>
                  <span className="text-xl font-black text-slate-900 block mt-1 tabular-nums">
                    {viewersCount.toLocaleString()}
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium block mt-0.5">
                    Recorded profile visits
                  </span>
                </div>

                <div className="p-3.5 bg-slate-50 border border-slate-150 rounded-xl">
                  <span className="text-slate-500 block">Post Impressions</span>
                  <span className="text-xl font-black text-[#008080] block mt-1 tabular-nums">
                    {postImpressions.toLocaleString()}
                  </span>
                  <span className="text-[10px] text-slate-400 font-medium block mt-0.5">
                    Total views across your posts
                  </span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-teal-100 bg-teal-50/50 text-xs text-slate-700 space-y-1.5">
                <strong className="text-[#008080] font-bold block">Top Performing Post</strong>
                {topPerformingPost ? (
                  <>
                    <p className="text-[11px] text-slate-600 line-clamp-2">
                      {topPerformingPost.title || topPerformingPost.preview || 'Published post'}
                    </p>
                    <span className="text-[10px] text-slate-500 font-medium block tabular-nums">
                      {topPerformingPost.likesCount.toLocaleString()} likes · {topPerformingPost.commentsCount.toLocaleString()} comments · {topPerformingPost.sharesCount.toLocaleString()} shares
                    </span>
                  </>
                ) : (
                  <p className="text-[11px] text-slate-500">
                    No published posts yet. Create a post to see real engagement metrics.
                  </p>
                )}
              </div>
            </div>

            <div className="pt-2 text-right">
              <button
                type="button"
                onClick={() => setIsAnalyticsModalOpen(false)}
                className="px-4 py-1.5 bg-[#008080] text-white text-xs font-bold rounded-lg hover:bg-[#006666] transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          GROUP DETAILS MODAL (Facebook-Style Banner, Overflow-Safe 3-Dot Menu, Posts Stream)
         ========================================================================= */}
      {selectedGroupForModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 overflow-y-auto">
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs transition-opacity"
            onClick={() => {
              setSelectedGroupForModal(null);
              setGroupBannerDropdownOpen(false);
            }}
          />

          <div className="relative w-full max-w-2xl bg-white rounded-3xl shadow-2xl overflow-visible z-10 animate-in zoom-in-95 duration-200 my-auto border border-slate-100 flex flex-col max-h-[90vh]">
            {/* 1. Cover Photo & Banner with overflow-visible to prevent 3-dot dropdown clipping */}
            <div className="relative h-36 sm:h-44 w-full bg-gradient-to-r from-[#008080] via-[#006666] to-slate-900 rounded-t-3xl overflow-visible shrink-0">
              {selectedGroupForModal.image_url && (
                <OptimizedImage
                  src={selectedGroupForModal.image_url}
                  alt="Group Cover"
                  sizes="(max-width: 768px) 100vw, 672px"
                  className="w-full h-full object-cover opacity-40 rounded-t-3xl"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent rounded-t-3xl" />

              {/* Top Right: Close Button */}
              <button
                type="button"
                onClick={() => {
                  setSelectedGroupForModal(null);
                  setGroupBannerDropdownOpen(false);
                }}
                className="absolute top-3 right-3 p-2 rounded-full bg-black/40 text-white hover:bg-black/60 transition-colors z-20 cursor-pointer backdrop-blur-xs"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>

              {/* Group Header Info Overlap */}
              <div className="absolute -bottom-7 left-5 right-5 flex items-end justify-between gap-3 z-30">
                <div className="flex items-end gap-3 min-w-0">
                  <div className="w-16 h-16 sm:w-18 sm:h-18 rounded-2xl bg-white p-1 border-2 border-white shadow-lg shrink-0 overflow-hidden">
                    <div className="w-full h-full rounded-xl bg-teal-100 text-[#008080] flex items-center justify-center font-black text-xl overflow-hidden">
                      {selectedGroupForModal.image_url ? (
                        <OptimizedImage
                          src={selectedGroupForModal.image_url}
                          alt={selectedGroupForModal.name}
                          sizes="72px"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        selectedGroupForModal.name.substring(0, 2).toUpperCase()
                      )}
                    </div>
                  </div>

                  <div className="mb-1 text-white drop-shadow-sm min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h2 className="text-base sm:text-lg font-black text-white truncate">
                        {selectedGroupForModal.name}
                      </h2>
                      <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                    </div>
                    <p className="text-[11px] text-teal-100 font-medium flex items-center gap-2">
                      <span className="flex items-center gap-1">
                        <Globe className="w-3 h-3 text-teal-200" />
                        <span>Public Group</span>
                      </span>
                      <span>·</span>
                      <span className="flex items-center gap-1">
                        <Users className="w-3 h-3 text-teal-200" />
                        <span>{selectedGroupForModal.members || 1} members</span>
                      </span>
                    </p>
                  </div>
                </div>

                {/* Group Action Buttons: Join/Joined & 3-Dot Dropdown Menu */}
                <div className="mb-1 flex items-center gap-2 relative shrink-0">
                  {/* Join / Joined State */}
                  {user?.joined_groups?.some((g) => g.name.toLowerCase() === selectedGroupForModal.name.toLowerCase()) ||
                  optimisticJoinedGroupNames.has(selectedGroupForModal.name.toLowerCase()) ? (
                    <span className="px-3 py-1.5 bg-emerald-600/90 text-white text-xs font-bold rounded-xl shadow-xs flex items-center gap-1.5 backdrop-blur-xs">
                      <Check className="w-3.5 h-3.5" />
                      <span>Joined</span>
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={actionLoadingGroup === selectedGroupForModal.name}
                      onClick={() => handleJoinFromCarousel(selectedGroupForModal.name)}
                      className="px-4 py-1.5 bg-[#008080] hover:bg-[#006666] active:scale-95 text-white text-xs font-bold rounded-xl shadow-md transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>{actionLoadingGroup === selectedGroupForModal.name ? 'Joining...' : '+ Join Group'}</span>
                    </button>
                  )}

                  {/* 3-Dot Action Menu Button */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setGroupBannerDropdownOpen(!groupBannerDropdownOpen)}
                      className="p-2 rounded-xl bg-white/95 hover:bg-white text-slate-700 shadow-md transition-colors cursor-pointer border border-slate-200"
                      aria-label="Group Options"
                    >
                      <MoreHorizontal className="w-4 h-4 text-slate-700" />
                    </button>

                    {/* Dropdown Menu: High z-index (9999), absolute positioning, never clipped */}
                    {groupBannerDropdownOpen && (
                      <div
                        className="absolute right-0 top-full mt-2 w-48 bg-white rounded-xl shadow-2xl border border-slate-200 py-1.5 animate-in fade-in zoom-in-95 duration-100"
                        style={{ zIndex: 9999 }}
                      >
                        {/* Option 1: Leave Group - ONLY when current user is already a member */}
                        {(user?.joined_groups?.some((g) => g.name.toLowerCase() === selectedGroupForModal.name.toLowerCase()) ||
                          optimisticJoinedGroupNames.has(selectedGroupForModal.name.toLowerCase())) && (
                          <button
                            type="button"
                            onClick={() => {
                              setGroupBannerDropdownOpen(false);
                              handleToggleGroupJoin(selectedGroupForModal.name);
                              setOptimisticJoinedGroupNames((prev) => {
                                const next = new Set(prev);
                                next.delete(selectedGroupForModal.name.toLowerCase());
                                return next;
                              });
                            }}
                            className="w-full text-left px-3.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-2 transition-colors cursor-pointer"
                          >
                            <UserMinus className="w-4 h-4 text-rose-500" />
                            <span>Leave Group</span>
                          </button>
                        )}

                        {/* Option 2: Report Group - Visible for all users */}
                        <button
                          type="button"
                          onClick={() => {
                            setGroupBannerDropdownOpen(false);
                            setReportingGroupName(selectedGroupForModal.name);
                            setIsReportModalOpen(true);
                          }}
                          className="w-full text-left px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-2 transition-colors cursor-pointer"
                        >
                          <Flag className="w-4 h-4 text-slate-400" />
                          <span>Report Group</span>
                        </button>

                        {/* Option 3: Delete Group - Visible ONLY to Group Creator or Admin */}
                        {(user?.role === 'admin' ||
                          (user && selectedGroupForModal.created_by && String(selectedGroupForModal.created_by) === String(user.id)) ||
                          (user && user.joined_groups?.some((g: any) => g.name.toLowerCase() === selectedGroupForModal.name.toLowerCase() && (g.isCreator || g.created_by === user.id)))) && (
                          <button
                            type="button"
                            onClick={() => {
                              setGroupBannerDropdownOpen(false);
                              setDeletingGroup(selectedGroupForModal);
                              setIsDeleteModalOpen(true);
                            }}
                            className="w-full text-left px-3.5 py-2 text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-2 transition-colors cursor-pointer border-t border-slate-100"
                          >
                            <Trash2 className="w-4 h-4 text-rose-500" />
                            <span>Delete Group</span>
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* 2. Group Details Body (Scrollable) */}
            <div className="pt-10 px-5 sm:px-6 pb-6 overflow-y-auto space-y-4">
              {/* Description & About */}
              <div className="p-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl text-xs space-y-1">
                <span className="font-bold text-slate-800 flex items-center gap-1.5">
                  <Info className="w-3.5 h-3.5 text-[#008080]" />
                  <span>About this Community</span>
                </span>
                <p className="text-slate-600 leading-relaxed">
                  {selectedGroupForModal.description ||
                    'Official discussion channel for wholesale orders, factory quotes, product authentication, and trade networking.'}
                </p>
              </div>

              {/* In-Group Post Composer (Logged-in users only) */}
              {user && (
                <div className="p-4 bg-white border border-slate-200 rounded-2xl shadow-2xs space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-800">
                    <Send className="w-3.5 h-3.5 text-[#008080]" />
                    <span>Post in {selectedGroupForModal.name}</span>
                  </div>

                  <form onSubmit={handleInGroupPostSubmit} className="space-y-2.5">
                    <input
                      type="text"
                      value={inGroupPostTitle}
                      onChange={(e) => setInGroupPostTitle(e.target.value)}
                      placeholder="Headline / Topic (optional)"
                      className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                    />
                    <textarea
                      rows={2}
                      required
                      value={inGroupPostContent}
                      onChange={(e) => setInGroupPostContent(e.target.value)}
                      placeholder={`Share an update or sourcing inquiry with ${selectedGroupForModal.name}...`}
                      className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                    />
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={isSubmittingInGroupPost || !inGroupPostContent.trim()}
                        className="px-4 py-1.5 bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer disabled:opacity-40"
                      >
                        {isSubmittingInGroupPost ? 'Publishing...' : 'Publish to Group'}
                      </button>
                    </div>
                  </form>
                </div>
              )}

              {/* Group Posts Stream */}
              <div>
                <h4 className="text-xs font-bold text-slate-900 uppercase tracking-wider mb-2.5 flex items-center gap-1.5">
                  <MessageSquare className="w-3.5 h-3.5 text-[#008080]" />
                  <span>Community Posts ({posts.filter((p) => p.group?.toLowerCase() === selectedGroupForModal.name.toLowerCase() || p.tag?.toLowerCase() === selectedGroupForModal.name.toLowerCase()).length})</span>
                </h4>

                {posts.filter(
                  (p) =>
                    p.group?.toLowerCase() === selectedGroupForModal.name.toLowerCase() ||
                    p.tag?.toLowerCase() === selectedGroupForModal.name.toLowerCase()
                ).length === 0 ? (
                  <div className="p-6 text-center bg-slate-50 rounded-2xl border border-dashed border-slate-200 space-y-1.5">
                    <Users className="w-8 h-8 text-slate-300 mx-auto" />
                    <p className="text-xs font-bold text-slate-700">No posts in this group yet</p>
                    <p className="text-[11px] text-slate-400">Be the first to post a discussion topic or trade lead!</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {posts
                      .filter(
                        (p) =>
                          p.group?.toLowerCase() === selectedGroupForModal.name.toLowerCase() ||
                          p.tag?.toLowerCase() === selectedGroupForModal.name.toLowerCase()
                      )
                      .map((grpPost) => (
                        <div
                          key={grpPost.id}
                          className="p-3.5 bg-slate-50/70 border border-slate-200/90 rounded-2xl space-y-1.5 hover:border-slate-300 transition-colors"
                        >
                          <div className="flex items-center gap-2">
                            <OptimizedImage
                              src={grpPost.author.avatar || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?auto=format&fit=crop&w=50&h=50&q=80'}
                              alt={grpPost.author.name}
                              sizes="24px"
                              className="w-5 h-5 rounded-full object-cover border border-slate-200"
                            />
                            <span className="text-xs font-bold text-slate-800">{grpPost.author.name}</span>
                            <span className="text-[10px] text-slate-400">· {grpPost.timeAgo}</span>
                          </div>
                          <p className="text-xs font-semibold text-slate-900">{grpPost.title}</p>
                          <p className="text-xs text-slate-600 leading-relaxed">{grpPost.content || grpPost.preview}</p>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          INTERACTIVE REPORT GROUP MODAL WITH REASON CATEGORIES
         ========================================================================= */}
      {isReportModalOpen && reportingGroupName && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
            onClick={() => setIsReportModalOpen(false)}
          />
          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden z-10 p-6 animate-in zoom-in-95 duration-200 border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
                  <Flag className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Report Community Group</h3>
                  <p className="text-[11px] text-slate-500 truncate max-w-xs">{reportingGroupName}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsReportModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="py-4 space-y-3">
              <label className="block text-xs font-bold text-slate-700">
                Why are you reporting this group?
              </label>
              <div className="space-y-2">
                {[
                  'Spam or Scam Content',
                  'Counterfeit or Illegal Products',
                  'Harassment or Hate Speech',
                  'Impersonation or False Identity',
                  'Other Violation of Community Guidelines',
                ].map((cat) => (
                  <label
                    key={cat}
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer text-xs transition-colors ${
                      reportReason === cat
                        ? 'bg-teal-50 border-[#008080] text-teal-950 font-semibold'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name="reportReason"
                      checked={reportReason === cat}
                      onChange={() => setReportReason(cat)}
                      className="accent-[#008080]"
                    />
                    <span>{cat}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setIsReportModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleSubmitReport}
                className="px-5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                Submit Report
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          INTERACTIVE REPORT POST / COMMENT MODAL (REAL-TIME DB + SSE)
         ========================================================================= */}
      {isReportPostModalOpen && reportingPost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
            onClick={() => {
              if (!isSubmittingPostReport) {
                setIsReportPostModalOpen(false);
                setReportingPost(null);
                setReportingComment(null);
              }
            }}
          />
          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden z-10 p-6 animate-in zoom-in-95 duration-200 border border-slate-100">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-rose-50 text-rose-600 flex items-center justify-center">
                  <Flag className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {reportingComment ? 'Report Comment' : 'Report Post'}
                  </h3>
                  <p className="text-[11px] text-slate-500 truncate max-w-xs">
                    By {reportingComment ? reportingComment.author.name : reportingPost.author.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setIsReportPostModalOpen(false);
                  setReportingPost(null);
                  setReportingComment(null);
                }}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                aria-label="Close report modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="py-4 space-y-3">
              <label className="block text-xs font-bold text-slate-700">
                Why are you reporting this {reportingComment ? 'comment' : 'post'}?
              </label>
              <div className="space-y-2">
                {MARKET_FEED_REPORT_REASONS.map((cat) => (
                  <label
                    key={cat}
                    className={`flex items-center gap-2.5 p-2.5 rounded-xl border cursor-pointer text-xs transition-colors ${
                      postReportReason === cat
                        ? 'bg-teal-50 border-[#008080] text-teal-950 font-semibold'
                        : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                    }`}
                  >
                    <input
                      type="radio"
                      name="postReportReason"
                      checked={postReportReason === cat}
                      onChange={() => setPostReportReason(cat)}
                      className="accent-[#008080]"
                    />
                    <span>{cat}</span>
                  </label>
                ))}
              </div>

              <div className="pt-1">
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Additional details (optional)
                </label>
                <textarea
                  rows={2}
                  value={postReportDetails}
                  onChange={(e) => setPostReportDetails(e.target.value)}
                  placeholder="Share context to help our moderation team review faster..."
                  className="w-full p-2.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                />
              </div>
            </div>

            <div className="pt-3 flex items-center justify-end gap-2 border-t border-slate-100">
              <button
                type="button"
                disabled={isSubmittingPostReport}
                onClick={() => {
                  setIsReportPostModalOpen(false);
                  setReportingPost(null);
                  setReportingComment(null);
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isSubmittingPostReport}
                onClick={handleSubmitPostReport}
                className="px-5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 rounded-xl shadow-xs transition-colors cursor-pointer"
              >
                {isSubmittingPostReport ? 'Submitting...' : 'Submit Report'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          EXPLICIT CONFIRMATION WARNING MODAL FOR GROUP DELETION
         ========================================================================= */}
      {isDeleteModalOpen && deletingGroup && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
            onClick={() => {
              setIsDeleteModalOpen(false);
              setDeletingGroup(null);
            }}
          />
          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden z-10 p-6 animate-in zoom-in-95 duration-200 border border-rose-200">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                <AlertOctagon className="w-5 h-5 text-rose-600" />
              </div>
              <div>
                <h3 className="text-sm font-black text-slate-900">Permanently Delete Group?</h3>
                <p className="text-[11px] text-rose-600 font-semibold">Irreversible action</p>
              </div>
            </div>

            <div className="py-2 text-xs text-slate-600 space-y-2">
              <p>
                Are you sure you want to delete <strong className="text-slate-900">"{deletingGroup.name}"</strong>?
              </p>
              <p className="bg-rose-50 text-rose-900 p-3 rounded-xl border border-rose-200 leading-relaxed font-medium">
                All group discussions, member links, and activity logs will be permanently purged from the marketplace. General members will no longer be able to access this community.
              </p>
            </div>

            <div className="pt-4 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setIsDeleteModalOpen(false);
                  setDeletingGroup(null);
                }}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDeleteGroup}
                className="px-5 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 active:scale-95 rounded-xl shadow-md transition-all cursor-pointer flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Yes, Delete Group</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          GUEST LOGIN PROMPT MODAL (Shown when unauthenticated visitor likes/comments)
         ========================================================================= */}
      {isGuestLoginPromptOpen && !user && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
            onClick={() => setIsGuestLoginPromptOpen(false)}
          />
          <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl overflow-hidden z-10 p-6 animate-in zoom-in-95 duration-200 border border-slate-200">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-teal-50 text-[#008080] flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5 text-[#008080]" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Login Required</h3>
                  <p className="text-[11px] text-slate-500">Market Feed Interaction</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsGuestLoginPromptOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="mt-4 text-xs text-slate-600 leading-relaxed">
              Please login to like or comment on posts.
            </p>

            <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsGuestLoginPromptOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  setIsGuestLoginPromptOpen(false);
                  setToastMessage(null);
                  onOpenAuth?.();
                }}
                className="px-5 py-2 text-xs font-bold text-white bg-[#008080] hover:bg-[#006666] rounded-xl shadow-md shadow-[#008080]/20 transition-colors cursor-pointer"
              >
                Login
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          SEE ALL UNJOINED PUBLIC GROUPS MODAL
         ========================================================================= */}
      {isAllGroupsModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setIsAllGroupsModalOpen(false)}
          />
          <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-slate-200 z-10 overflow-hidden flex flex-col max-h-[82vh]">
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-extrabold text-slate-900">
                  Discover Unjoined Groups
                </h3>
                <p className="text-[11px] text-slate-500">
                  Active trade communities you haven&apos;t joined yet
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsAllGroupsModalOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                aria-label="Close all groups modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto custom-scrollbar divide-y divide-slate-100 p-3 space-y-1">
              {unjoinedGroups.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500">
                  You have joined all currently available groups!
                </div>
              ) : (
                unjoinedGroups.map((grp) => (
                  <div
                    key={grp.id || grp.name}
                    className="flex items-center justify-between gap-3 p-3 rounded-xl hover:bg-slate-50 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setIsAllGroupsModalOpen(false);
                        setSelectedGroupForModal(grp);
                        setGroupBannerDropdownOpen(false);
                      }}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <div className="w-10 h-10 rounded-xl bg-teal-100 text-[#008080] flex items-center justify-center font-bold text-xs shrink-0 overflow-hidden">
                        {grp.image_url ? (
                          <OptimizedImage
                            src={grp.image_url}
                            alt={grp.name}
                            sizes="40px"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          grp.name.substring(0, 2).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <h4 className="text-xs font-bold text-slate-900 truncate">{grp.name}</h4>
                        <p className="text-[11px] text-slate-500 truncate">
                          {grp.members || 1} Members · {grp.description || 'Trade discussion group'}
                        </p>
                      </div>
                    </button>
                    <button
                      type="button"
                      disabled={actionLoadingGroup === grp.name}
                      onClick={() => handleJoinFromCarousel(grp.name)}
                      className="px-3 py-1.5 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-[11px] font-bold shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      {actionLoadingGroup === grp.name ? 'Joining...' : '+ Join'}
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          4-WAY FOLLOWERS / FOLLOWING CONNECTIONS MODAL
         ========================================================================= */}
      <FollowConnectionsModal
        isOpen={Boolean(connectionsModalTarget)}
        targetUserId={connectionsModalTarget?.userId || null}
        initialTab={connectionsModalTarget?.tab || 'followers'}
        currentUserId={user?.id || null}
        followedIdSet={followedIdSet}
        onClose={() => setConnectionsModalTarget(null)}
        onToggleFollow={handleToggleFollowAuthor}
      />

      {lightboxState && (
        <PostImageLightbox
          images={lightboxState.images}
          initialIndex={lightboxState.initialIndex}
          caption={lightboxState.caption}
          onClose={() => setLightboxState(null)}
        />
      )}
    </div>
  );
};

export const GroupPage = MarketFeedPage;
