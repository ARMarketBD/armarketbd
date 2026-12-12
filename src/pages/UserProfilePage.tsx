import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ArrowLeft,
  BadgeCheck,
  MapPin,
  Store,
  FileText,
  Users,
  UserPlus,
  UserCheck,
  Settings,
  ThumbsUp,
  MessageSquare,
  Share2,
  Send,
  Globe,
  Trash2,
  X,
  LayoutDashboard,
  Image as ImageIcon,
  Upload,
  AlertTriangle,
  ShieldCheck,
  MoreHorizontal,
  Pencil,
  Flag,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Product } from '../types/marketplace';
import { resolveProductAttributes } from '../utils/productAttributes';
import { OptimizedImage } from '../components/OptimizedImage';
import { ProductCard } from '../components/ProductCard';
import { secureFetch } from '../services/authApi';
import {
  marketFeedReportApi,
  MARKET_FEED_REPORT_REASONS,
} from '../services/marketFeedReportService';
import {
  validateFeedPostText,
  POST_RESTRICTION_ERROR,
} from '../utils/feedPostValidation';
import { SellerLevelBadge } from '../components/SellerLevelBadge';
import { renderTextWithMentions, MentionInput } from '../utils/mentions';
import { PostImageLightbox } from '../components/PostImageLightbox';
import { getGuestSessionId } from '../services/marketFeedApi';

interface ProfileSummary {
  id: string;
  name: string;
  store_name: string;
  store_description: string;
  bio: string;
  avatar: string;
  cover_photo: string;
  address: string;
  role: 'buyer' | 'seller' | 'admin' | string;
  business_type: string;
  seller_status: string;
  is_verified?: boolean;
  seller_level?: 'unqualified' | 'bronze' | 'silver' | 'gold';
  seller_level_label?: string;
  seller_badge_url?: string | null;
  is_locked: boolean;
  shop_id: string;
  customer_id: string;
  created_at: string;
}

interface ConnectionItem {
  id: string;
  name: string;
  store_name: string;
  avatar: string;
  role: string;
  business_type: string;
  is_verified?: boolean;
  seller_level?: 'unqualified' | 'bronze' | 'silver' | 'gold';
  seller_level_label?: string;
  seller_badge_url?: string | null;
  shop_id: string;
  customer_id: string;
  followed_at?: string;
}

interface ProfileCommentItem {
  id: string;
  user_id?: string;
  author_name: string;
  author_role?: string;
  author_avatar?: string;
  author_seller_level?: 'unqualified' | 'bronze' | 'silver' | 'gold';
  author_seller_level_label?: string;
  author_seller_badge_url?: string | null;
  content: string;
  created_at?: string;
}

interface ProfilePostItem {
  id: string;
  author_id?: string;
  author_name: string;
  author_avatar?: string;
  author_role?: string;
  article_title?: string;
  content: string;
  group?: string;
  tag?: string;
  image_url?: string;
  image_urls?: string[];
  created_at?: string;
  comments?: ProfileCommentItem[];
}

export interface UserProfilePageProps {
  profileId?: string;
  onNavigatePage: (pageId: string, urlPath?: string) => void;
  onSelectProduct: (product: Product) => void;
  onToggleWishlist: (product: Product) => void;
  wishlistIds: string[];
  onOpenAuth: (mode?: 'signin' | 'register') => void;
  onShowToast: (msg: string) => void;
}

function formatPostTimeAgo(isoDate?: string): string {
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
}

export const UserProfilePage: React.FC<UserProfilePageProps> = ({
  profileId,
  onNavigatePage,
  onSelectProduct,
  onToggleWishlist,
  wishlistIds,
  onOpenAuth,
  onShowToast,
}) => {
  const { user, refreshUser } = useAuth();

  const effectiveIdentifier = useMemo(() => {
    const clean = String(profileId || '').trim();
    if (clean && clean.toLowerCase() !== 'me') return clean;
    return user?.id || '';
  }, [profileId, user?.id]);

  const [loading, setLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [profile, setProfile] = useState<ProfileSummary | null>(null);
  const [followers, setFollowers] = useState<ConnectionItem[]>([]);
  const [following, setFollowing] = useState<ConnectionItem[]>([]);
  const [isFollowingByViewer, setIsFollowingByViewer] = useState<boolean>(false);
  const [isOwnProfile, setIsOwnProfile] = useState<boolean>(false);
  const [posts, setPosts] = useState<ProfilePostItem[]>([]);
  const [rawProducts, setRawProducts] = useState<any[]>([]);

  const [activeTab, setActiveTab] = useState<'post' | 'store'>('post');
  const [connectionModalTab, setConnectionModalTab] = useState<'followers' | 'following' | null>(null);
  const [isFollowLoading, setIsFollowLoading] = useState<boolean>(false);

  // Post interactions state
  const [likedPostIds, setLikedPostIds] = useState<Record<string, boolean>>({});
  const [expandedPosts, setExpandedPosts] = useState<Record<string, boolean>>({});
  const [openCommentsPostId, setOpenCommentsPostId] = useState<Record<string, boolean>>({});
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [submittingCommentPostId, setSubmittingCommentPostId] = useState<string | null>(null);
  const [lightboxState, setLightboxState] = useState<{
    images: string[];
    initialIndex: number;
    caption?: string;
  } | null>(null);

  // Market Feed post composer & post action menu state
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [actionMenuPostId, setActionMenuPostId] = useState<string | null>(null);
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);
  const [isDeletingPost, setIsDeletingPost] = useState<boolean>(false);
  const [reportingPost, setReportingPost] = useState<ProfilePostItem | null>(null);
  const [postReportReason, setPostReportReason] = useState<string>(MARKET_FEED_REPORT_REASONS[0]);
  const [postReportDetails, setPostReportDetails] = useState<string>('');
  const [isSubmittingPostReport, setIsSubmittingPostReport] = useState<boolean>(false);
  const [showArticleTitleField, setShowArticleTitleField] = useState<boolean>(false);
  const [newArticleTitle, setNewArticleTitle] = useState<string>('');
  const [newContent, setNewContent] = useState<string>('');
  const [newImageUrls, setNewImageUrls] = useState<string[]>([]);
  const [isUploadingFeedImages, setIsUploadingFeedImages] = useState<boolean>(false);
  const [isSubmittingPost, setIsSubmittingPost] = useState<boolean>(false);
  const [postValidationError, setPostValidationError] = useState<string | null>(null);

  useEffect(() => {
    if (!actionMenuPostId) return;
    const handleDismiss = () => setActionMenuPostId(null);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActionMenuPostId(null);
    };
    window.addEventListener('click', handleDismiss);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('click', handleDismiss);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [actionMenuPostId]);

  const isSeller = user?.role === 'seller';
  const isSellerLocked = Boolean(user?.is_locked);
  const sellerStatus = (user?.seller_status || 'pending').toLowerCase();
  const isSellerApproved = sellerStatus === 'approved';
  const isFeedRestricted = Boolean(user?.feed_restricted || user?.is_banned || user?.is_suspended);
  const isSellerRestricted = isSeller && (!isSellerApproved || isSellerLocked);
  const isPostingRestricted = isSellerRestricted || isFeedRestricted;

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

  const fetchProfileData = useCallback(async () => {
    if (!effectiveIdentifier) {
      setLoading(false);
      setErrorMsg('Please sign in to view your profile.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);

    try {
      const headers: Record<string, string> = {
        Accept: 'application/json',
        'x-guest-session-id': getGuestSessionId(),
      };
      if (user?.id) {
        headers['x-user-id'] = user.id;
      }

      const res = await fetch(`/api/profile/${encodeURIComponent(effectiveIdentifier)}`, {
        cache: 'no-store',
        credentials: 'include',
        headers,
      });

      const data = await res.json();
      if (!res.ok || !data.success || !data.profile) {
        setProfile(null);
        setErrorMsg(data.error || 'Profile could not be found.');
        return;
      }

      setProfile(data.profile);
      if (data.profile.role !== 'seller') {
        setActiveTab('post');
      }
      setFollowers(Array.isArray(data.followers) ? data.followers : []);
      setFollowing(Array.isArray(data.following) ? data.following : []);
      setIsFollowingByViewer(Boolean(data.isFollowingByViewer));
      setIsOwnProfile(Boolean(data.isOwnProfile || (user?.id && user.id === data.profile.id)));
      setPosts(Array.isArray(data.posts) ? data.posts : []);
      setRawProducts(Array.isArray(data.products) ? data.products : []);
    } catch {
      setProfile(null);
      setErrorMsg('Unable to load profile at this moment. Please try again.');
    } finally {
      setLoading(false);
    }
  }, [effectiveIdentifier, user?.id]);

  useEffect(() => {
    fetchProfileData();
  }, [fetchProfileData]);

  // Listen for profile saves so updates reflect immediately
  useEffect(() => {
    const onUserUpdated = () => {
      fetchProfileData();
    };
    window.addEventListener('armarket_user_updated', onUserUpdated);
    return () => window.removeEventListener('armarket_user_updated', onUserUpdated);
  }, [fetchProfileData]);

  // Map raw DB products to frontend Product format
  const mappedProducts = useMemo<Product[]>(() => {
    const displaySellerName = profile?.store_name || profile?.name || 'Verified Merchant';
    return rawProducts.map((p: any) => {
      let segment: 'retail' | 'wholesale' | 'import' = 'retail';
      const vType = String(p.vendor_type || '').toLowerCase();
      if (vType.includes('wholesal')) segment = 'wholesale';
      else if (vType.includes('import')) segment = 'import';

      const numericStock = Math.max(0, Number(p.stock ?? 0));
      const normalizedStatus = p.status || (numericStock > 0 ? 'active' : 'out_of_stock');

      const uploadedGallery: string[] = [];
      const pushImg = (val: unknown) => {
        if (typeof val === 'string') {
          const trimmed = val.trim();
          if (trimmed && !uploadedGallery.includes(trimmed)) {
            uploadedGallery.push(trimmed);
          }
        }
      };
      pushImg(p.image_url);
      if (Array.isArray(p.images)) p.images.forEach(pushImg);
      if (Array.isArray(p.gallery_images)) p.gallery_images.forEach(pushImg);
      if (Array.isArray(p.image_urls)) p.image_urls.forEach(pushImg);

      return {
        id: p.id,
        title: p.title,
        segment,
        category: p.category || 'General',
        price: Number(p.price) || 0,
        originalPrice: p.old_price ? Number(p.old_price) : undefined,
        rating: 5.0,
        reviewsCount: 0,
        image: uploadedGallery[0] || '',
        images: uploadedGallery,
        seller: {
          id: p.seller_id || profile?.id,
          name: p.seller_name || displaySellerName,
          badge:
            p.badge ||
            (segment === 'wholesale'
              ? 'Verified Wholesaler'
              : segment === 'import'
              ? 'Certified Importer'
              : 'Verified Retailer'),
          verified: false,
          level: p.seller_level || profile?.seller_level,
          levelLabel: p.seller_level_label || profile?.seller_level_label,
          badgeUrl: p.seller_badge_url || profile?.seller_badge_url,
        },
        moq: p.moq ? Number(p.moq) : segment === 'wholesale' ? 10 : 1,
        originCountry: p.country_source || undefined,
        shippingTime:
          segment === 'import' ? '4-7 Business Days (Air Express)' : '1-3 Days (Standard)',
        inStock:
          numericStock > 0 &&
          normalizedStatus !== 'out_of_stock' &&
          normalizedStatus !== 'draft' &&
          normalizedStatus !== 'archived',
        stock: numericStock,
        status: normalizedStatus,
        isTrending: Boolean(p.is_trending),
        isBestProduct: true,
        isFeatured: Boolean(p.is_featured),
        specialOfferId: p.special_offer_id || undefined,
        description: p.description || '',
        weight_kg: p.weight_kg ? Number(p.weight_kg) : undefined,
        bd_import_cost: p.import_cost_bdt ? Number(p.import_cost_bdt) : undefined,
        ...resolveProductAttributes(p),
      };
    });
  }, [rawProducts, profile]);

  const displayName = useMemo(() => {
    if (!profile) return '';
    return profile.role === 'seller' ? profile.store_name || profile.name : profile.name;
  }, [profile]);

  const roleLabel = useMemo(() => {
    if (!profile) return '';
    if (profile.role === 'seller') {
      const bType = profile.business_type || 'Retailer';
      if (profile.seller_level && profile.seller_level !== 'unqualified' && profile.seller_level_label) {
        return `${profile.seller_level_label} · ${bType}`;
      }
      return bType;
    }
    if (profile.role === 'admin') return 'Platform Administrator';
    return 'Marketplace Member';
  }, [profile]);

  const bioText = useMemo(() => {
    if (!profile) return '';
    return (profile.store_description || profile.bio || '').trim();
  }, [profile]);

  const handleNavigateBackToDashboard = () => {
    if (!user) {
      onNavigatePage('home', '/');
      return;
    }
    if (user.role === 'admin') {
      onNavigatePage('admin', '/admin');
    } else if (user.role === 'seller') {
      const catKey = (user.business_type || 'Retailer').toLowerCase();
      onNavigatePage(`seller-${catKey}-dashboard`, `/seller/${catKey}/dashboard`);
    } else {
      onNavigatePage('customer-dashboard', '/customer-dashboard');
    }
  };

  const handleNavigateToProfileSettings = () => {
    if (!user) return;
    if (user.role === 'seller') {
      const catKey = (user.business_type || 'Retailer').toLowerCase();
      onNavigatePage(`seller-${catKey}-dashboard`, `/seller/${catKey}/dashboard?tab=profile`);
    } else if (user.role === 'buyer') {
      onNavigatePage('customer-dashboard', '/customer-dashboard?tab=settings');
    } else {
      onNavigatePage('admin', '/admin');
    }
  };

  const handleToggleFollow = async () => {
    if (!profile) return;
    if (!user) {
      onShowToast('Please sign in to follow this profile.');
      onOpenAuth('signin');
      return;
    }
    if (isFollowLoading) return;

    setIsFollowLoading(true);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'x-user-id': user.id,
      };
      if (isFollowingByViewer) {
        const res = await secureFetch(`/api/user/following/${encodeURIComponent(profile.id)}`, {
          method: 'DELETE',
          headers,
        });
        if (res.ok) {
          setIsFollowingByViewer(false);
          setFollowers((prev) => prev.filter((f) => f.id !== user.id));
          onShowToast(`Unfollowed ${displayName}`);
          refreshUser?.().catch(() => {});
        } else {
          onShowToast('Could not unfollow right now.');
        }
      } else {
        const res = await secureFetch('/api/user/following', {
          method: 'POST',
          headers,
          body: JSON.stringify({ sellerId: profile.id }),
        });
        if (res.ok) {
          setIsFollowingByViewer(true);
          setFollowers((prev) => {
            if (prev.some((f) => f.id === user.id)) return prev;
            return [
              {
                id: user.id,
                name: user.role === 'seller' ? user.store_name || user.name : user.name,
                store_name: user.store_name || '',
                avatar: user.avatar || '',
                role: user.role,
                business_type: user.business_type || '',
                is_verified: Boolean(user.is_verified),
                shop_id: user.shop_id || '',
                customer_id: user.customer_id || '',
              },
              ...prev,
            ];
          });
          onShowToast(`You are now following ${displayName}`);
          refreshUser?.().catch(() => {});
        } else {
          const err = await res.json().catch(() => null);
          onShowToast(err?.error || 'Could not follow this profile.');
        }
      }
    } catch {
      onShowToast('Network error updating follow status.');
    } finally {
      setIsFollowLoading(false);
    }
  };

  const handleUnfollowFromModal = async (targetId: string, targetName: string) => {
    if (!user) return;
    try {
      const res = await secureFetch(`/api/user/following/${encodeURIComponent(targetId)}`, {
        method: 'DELETE',
        headers: { 'x-user-id': user.id },
      });
      if (res.ok) {
        setFollowing((prev) => prev.filter((item) => item.id !== targetId));
        onShowToast(`Unfollowed ${targetName}`);
        refreshUser?.().catch(() => {});
      }
    } catch {
      onShowToast('Failed to unfollow account.');
    }
  };

  const handleToggleLikePost = (postId: string) => {
    if (!user) {
      onShowToast('Please login to like posts.');
      onOpenAuth('signin');
      return;
    }
    setLikedPostIds((prev) => ({
      ...prev,
      [postId]: !prev[postId],
    }));
  };

  const handleAddComment = async (postId: string) => {
    if (!user) {
      onShowToast('Please login to comment on posts.');
      onOpenAuth('signin');
      return;
    }
    const text = (commentInputs[postId] || '').trim();
    if (!text || submittingCommentPostId === postId) return;

    setSubmittingCommentPostId(postId);
    try {
      const res = await marketFeedReportApi.createComment(postId, text, user.id);
      if (!res.success || !res.comment) {
        onShowToast(res.error || 'Failed to add comment.');
        return;
      }
      const saved = res.comment;
      setPosts((prev) =>
        prev.map((p) => {
          if (p.id !== postId) return p;
          const existing = Array.isArray(p.comments) ? p.comments : [];
          return {
            ...p,
            comments: [
              ...existing,
              {
                id: String(saved.id),
                user_id: saved.user_id || user.id,
                author_name: saved.author_name || user.store_name || user.name,
                author_role: saved.author_role || user.role,
                author_avatar: saved.author_avatar || user.avatar || '',
                content: saved.content,
                created_at: saved.created_at || new Date().toISOString(),
              },
            ],
          };
        })
      );
      setCommentInputs((prev) => ({ ...prev, [postId]: '' }));
      onShowToast('Comment posted!');
    } finally {
      setSubmittingCommentPostId(null);
    }
  };

  const handleDeleteComment = async (postId: string, commentId: string) => {
    if (!user) return;
    const res = await marketFeedReportApi.deleteComment(postId, commentId, user.id);
    if (res.success) {
      setPosts((prev) =>
        prev.map((p) => {
          if (p.id !== postId) return p;
          return {
            ...p,
            comments: (p.comments || []).filter((c) => c.id !== commentId),
          };
        })
      );
      onShowToast('Comment deleted.');
    } else {
      onShowToast(res.error || 'Failed to delete comment.');
    }
  };

  const handleSharePost = (postId: string) => {
    const shareUrl = `${window.location.origin}/market-feed#${postId}`;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(shareUrl).catch(() => {});
    }
    onShowToast('Post link copied to clipboard!');
  };

  const handleOpenCreateModal = (mode: 'text' | 'photo' | 'article') => {
    if (!user) {
      onShowToast('Please sign in to create a post.');
      onOpenAuth('signin');
      return;
    }
    if (isPostingRestricted) {
      onShowToast(
        postRestrictionMessage || 'Your account must be Approved by Super Admin to create posts.'
      );
      return;
    }
    setEditingPostId(null);
    setShowArticleTitleField(mode === 'article');
    setNewArticleTitle('');
    setNewContent('');
    setNewImageUrls([]);
    setPostValidationError(null);
    setIsCreateModalOpen(true);
  };

  const handleOpenEditModal = (post: ProfilePostItem) => {
    setActionMenuPostId(null);
    if (!user) {
      onShowToast('Please sign in to edit posts.');
      onOpenAuth('signin');
      return;
    }
    const existingGallery: string[] = Array.isArray(post.image_urls)
      ? post.image_urls.filter((u) => typeof u === 'string' && u.trim())
      : post.image_url && post.image_url.trim()
      ? [post.image_url.trim()]
      : [];
    setEditingPostId(post.id);
    setShowArticleTitleField(Boolean(post.article_title && post.article_title.trim()));
    setNewArticleTitle(post.article_title || '');
    setNewContent(post.content || '');
    setNewImageUrls(existingGallery);
    setPostValidationError(null);
    setIsCreateModalOpen(true);
  };

  const handleConfirmDeletePost = async () => {
    if (!deletingPostId || !user || isDeletingPost) return;
    const targetId = deletingPostId;
    setIsDeletingPost(true);
    try {
      const res = await secureFetch(`/api/user/posts/${encodeURIComponent(targetId)}`, {
        method: 'DELETE',
        headers: {
          'x-user-id': user.id,
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        onShowToast(data?.error || 'Failed to delete post.');
        return;
      }

      setPosts((prev) => prev.filter((p) => p.id !== targetId));
      setDeletingPostId(null);
      onShowToast('Post deleted successfully.');
      window.dispatchEvent(new Event('armarket_feed_updated'));
    } catch {
      onShowToast('Network error deleting post. Please try again.');
    } finally {
      setIsDeletingPost(false);
    }
  };

  const handleOpenReportPostModal = (post: ProfilePostItem) => {
    setActionMenuPostId(null);
    if (!user) {
      onShowToast('Please sign in to report posts.');
      onOpenAuth('signin');
      return;
    }
    setReportingPost(post);
    setPostReportReason(MARKET_FEED_REPORT_REASONS[0]);
    setPostReportDetails('');
  };

  const handleSubmitPostReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingPost || !user || isSubmittingPostReport) return;

    setIsSubmittingPostReport(true);
    try {
      const gallery: string[] = Array.isArray(reportingPost.image_urls)
        ? reportingPost.image_urls.filter((u) => typeof u === 'string' && u.trim())
        : reportingPost.image_url && reportingPost.image_url.trim()
        ? [reportingPost.image_url.trim()]
        : [];
      const res = await marketFeedReportApi.submitReport(
        {
          report_type: 'post',
          post_id: reportingPost.id,
          comment_id: null,
          reason: postReportReason,
          details: postReportDetails.trim(),
          reported_user_id: reportingPost.author_id || profile?.id,
          reported_name: reportingPost.author_name || displayName,
          content_title: reportingPost.article_title || '',
          content_snapshot: reportingPost.content || '',
          content_media: gallery,
        },
        user.id
      );

      if (res.success) {
        onShowToast(res.message || 'Report submitted successfully. Admin will review this shortly.');
        setReportingPost(null);
      } else {
        onShowToast(res.error || 'Failed to submit report. Please try again.');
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
      onShowToast(msg);
      return;
    }

    const blockedMediaRegex =
      /\.(mp4|mov|avi|mkv|webm|wmv|flv|m4v|3gp|mp3|wav|ogg|m4a|pdf|zip|rar|7z|exe|sh|js|html?|css|txt|csv|json)$/i;
    const validFiles: File[] = [];

    for (const file of selectedFiles.slice(0, remainingSlots)) {
      const mime = (file.type || '').toLowerCase();
      const name = (file.name || '').toLowerCase();
      const isNonImageMime =
        mime.startsWith('video/') ||
        mime.startsWith('audio/') ||
        (mime !== '' && !mime.startsWith('image/') && mime !== 'application/octet-stream');
      if (isNonImageMime || blockedMediaRegex.test(name)) {
        const msg = 'Only image files are allowed. Videos and other files are not permitted.';
        setPostValidationError(msg);
        onShowToast(msg);
        return;
      }
      const filenameCheck = validateFeedPostText(file.name);
      if (!filenameCheck.valid) {
        setPostValidationError(POST_RESTRICTION_ERROR);
        onShowToast(POST_RESTRICTION_ERROR);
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
        onShowToast(errMsg);
        return;
      }
      setNewImageUrls((prev) => [...prev, ...data.urls].slice(0, 8));
    } catch {
      const errMsg = 'Network error uploading images. Please try again.';
      setPostValidationError(errMsg);
      onShowToast(errMsg);
    } finally {
      setIsUploadingFeedImages(false);
    }
  };

  const handleRemoveUploadedImage = (idxToRemove: number) => {
    setNewImageUrls((prev) => prev.filter((_, idx) => idx !== idxToRemove));
  };

  const handleCreatePostSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onShowToast('Please sign in to create a post.');
      onOpenAuth('signin');
      return;
    }
    if (!editingPostId && isPostingRestricted) {
      onShowToast(
        postRestrictionMessage || 'Your account must be Approved by Super Admin to create posts.'
      );
      return;
    }

    const trimmedTitle = newArticleTitle.trim();
    const trimmedContent = newContent.trim();

    if (!trimmedContent && newImageUrls.length === 0) {
      const msg = 'Please enter some text or upload at least one image.';
      setPostValidationError(msg);
      onShowToast(msg);
      return;
    }

    if (trimmedTitle) {
      const titleCheck = validateFeedPostText(trimmedTitle);
      if (!titleCheck.valid) {
        const errMsg = titleCheck.error || POST_RESTRICTION_ERROR;
        setPostValidationError(errMsg);
        onShowToast(errMsg);
        return;
      }
    }

    if (trimmedContent) {
      const validation = validateFeedPostText(trimmedContent);
      if (!validation.valid) {
        const errMsg = validation.error || POST_RESTRICTION_ERROR;
        setPostValidationError(errMsg);
        onShowToast(errMsg);
        return;
      }
    }

    setPostValidationError(null);
    setIsSubmittingPost(true);
    try {
      const isEditing = Boolean(editingPostId);
      const endpoint = isEditing
        ? `/api/user/posts/${encodeURIComponent(editingPostId!)}`
        : '/api/user/posts';
      const method = isEditing ? 'PUT' : 'POST';

      const res = await secureFetch(endpoint, {
        method,
        headers: {
          'x-user-id': user.id,
        },
        body: JSON.stringify({
          tag: 'Community Feed',
          article_title: trimmedTitle || undefined,
          content: trimmedContent,
          image_urls: isEditing ? newImageUrls : newImageUrls.length > 0 ? newImageUrls : undefined,
          image_url: isEditing ? newImageUrls[0] || '' : newImageUrls[0] || undefined,
          status: 'published',
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        const errMsg = data?.error || POST_RESTRICTION_ERROR;
        setPostValidationError(errMsg);
        onShowToast(errMsg);
        return;
      }

      if (data.post) {
        const savedPost: ProfilePostItem = {
          ...data.post,
          id: String(data.post.id),
          author_id: data.post.author_id || user.id,
          author_name: data.post.author_name || displayName || user.name,
          author_avatar: data.post.author_avatar || profile?.avatar || user.avatar || '',
          author_role: data.post.author_role || user.role,
          article_title: data.post.article_title ?? (trimmedTitle || undefined),
          content: data.post.content ?? trimmedContent,
          image_url: data.post.image_url || newImageUrls[0] || undefined,
          image_urls: Array.isArray(data.post.image_urls)
            ? data.post.image_urls
            : newImageUrls.length > 0
            ? [...newImageUrls]
            : undefined,
          created_at: data.post.created_at || new Date().toISOString(),
          comments: Array.isArray(data.post.comments) ? data.post.comments : undefined,
        };

        if (isEditing) {
          setPosts((prev) =>
            prev.map((item) =>
              item.id === editingPostId
                ? {
                    ...item,
                    ...savedPost,
                    comments: savedPost.comments ?? item.comments ?? [],
                  }
                : item
            )
          );
        } else {
          setPosts((prev) => [
            { ...savedPost, comments: savedPost.comments ?? [] },
            ...prev.filter((item) => item.id !== savedPost.id),
          ]);
        }
      }

      setIsCreateModalOpen(false);
      setEditingPostId(null);
      setShowArticleTitleField(false);
      setNewArticleTitle('');
      setNewContent('');
      setNewImageUrls([]);
      setPostValidationError(null);
      onShowToast(
        isEditing ? 'Post updated successfully!' : 'Your post has been published to the Market Feed!'
      );
      window.dispatchEvent(new Event('armarket_feed_updated'));
    } catch {
      const errMsg = 'Network error saving post. Please try again.';
      setPostValidationError(errMsg);
      onShowToast(errMsg);
    } finally {
      setIsSubmittingPost(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-[70vh] bg-[#F8FAFA] py-8 px-4">
        <div className="max-w-5xl mx-auto space-y-6 animate-pulse">
          <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-2xs">
            <div className="h-48 sm:h-64 bg-slate-200" />
            <div className="px-6 pb-6">
              <div className="-mt-14 w-28 h-28 rounded-2xl bg-slate-300 border-4 border-white" />
              <div className="mt-4 h-6 w-56 bg-slate-200 rounded" />
              <div className="mt-2 h-4 w-40 bg-slate-100 rounded" />
            </div>
          </div>
          <div className="h-48 bg-white rounded-2xl border border-slate-200" />
        </div>
      </div>
    );
  }

  if (errorMsg || !profile) {
    return (
      <div className="min-h-[70vh] bg-[#F8FAFA] py-12 px-4 flex items-center justify-center">
        <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-8 text-center shadow-xs space-y-4">
          <div className="w-14 h-14 rounded-2xl bg-teal-50 text-[#008080] flex items-center justify-center mx-auto">
            <Users className="w-7 h-7" />
          </div>
          <h1 className="text-lg font-bold text-slate-900 font-display">Profile Unavailable</h1>
          <p className="text-xs text-slate-500 leading-relaxed">
            {errorMsg || 'This profile could not be loaded.'}
          </p>
          <div className="flex items-center justify-center gap-3 pt-2">
            {!user && (
              <button
                type="button"
                onClick={() => onOpenAuth('signin')}
                className="px-4 py-2 bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
              >
                Sign In
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigatePage('home', '/')}
              className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
            >
              Back to Marketplace
            </button>
          </div>
        </div>
      </div>
    );
  }

  const connectionList =
    connectionModalTab === 'followers' ? followers : connectionModalTab === 'following' ? following : [];

  return (
    <div className="min-h-[calc(100vh-160px)] bg-[#F8FAFA] py-6 sm:py-8">
      <div className="max-w-5xl mx-auto px-3 sm:px-6 space-y-6">
        {/* Top Utility Navigation Strip */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <button
              type="button"
              onClick={() => onNavigatePage('home', '/')}
              className="hover:text-[#008080] transition-colors cursor-pointer font-medium"
            >
              Marketplace
            </button>
            <span>/</span>
            <span className="text-slate-900 font-semibold truncate max-w-[200px] sm:max-w-xs">
              {displayName}
            </span>
          </div>

          {user && (
            <button
              type="button"
              onClick={handleNavigateBackToDashboard}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[#008080] bg-white hover:bg-teal-50 border border-slate-200 rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-2xs"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Dashboard</span>
            </button>
          )}
        </div>

        {/* Facebook-Style Profile Header Card */}
        <section
          aria-label="Profile header"
          className="bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden"
        >
          {/* Cover Photo Banner (Clean visual banner with no overlapping profile text) */}
          <div
            data-testid="profile-cover-banner"
            className="relative w-full h-40 sm:h-56 md:h-64 bg-gradient-to-r from-[#004d4d] via-[#008080] to-[#0f766e] overflow-hidden"
          >
            {profile.cover_photo && profile.cover_photo.trim() ? (
              <OptimizedImage
                src={profile.cover_photo}
                alt={`${displayName} cover`}
                sizes="(max-width: 1024px) 100vw, 1024px"
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full relative pointer-events-none">
                <div className="absolute inset-0 opacity-15 bg-[radial-gradient(#ffffff_1px,transparent_1px)] [background-size:18px_18px]" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/15 via-transparent to-transparent" />
              </div>
            )}
          </div>

          {/* Identity & Follow Summary Section (Positioned cleanly below the cover photo) */}
          <div className="px-4 sm:px-6 lg:px-8 pb-5 bg-white">
            <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
              <div className="flex flex-col sm:flex-row sm:items-start gap-4 sm:gap-5 min-w-0">
                {/* Only the Avatar overlaps the bottom-left edge of the cover photo */}
                <div className="relative z-10 -mt-12 sm:-mt-14 w-24 h-24 sm:w-32 sm:h-32 rounded-2xl border-4 border-white shadow-lg bg-[#008080] text-white flex items-center justify-center overflow-hidden shrink-0">
                  {profile.avatar && profile.avatar.trim() ? (
                    <OptimizedImage
                      src={profile.avatar}
                      alt={displayName}
                      sizes="128px"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-3xl sm:text-4xl font-black font-display">
                      {displayName.charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>

                {/* Display Name, Role Metadata, and Followers/Following Stats strictly below cover */}
                <div
                  data-testid="profile-identity-details"
                  className="pt-1 sm:pt-4 min-w-0"
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 font-display tracking-tight truncate">
                      {displayName}
                    </h1>
                    {profile.role === 'seller' && (
                      <SellerLevelBadge
                        sellerId={profile.id}
                        level={profile.seller_level}
                        label={profile.seller_level_label}
                        badgeUrl={profile.seller_badge_url}
                        size="lg"
                      />
                    )}
                  </div>

                  {/* Clean Inline Typography Metadata (Zero-pill discipline) */}
                  <div className="mt-1 flex items-center gap-2 flex-wrap text-xs text-slate-500 font-medium">
                    <span className="text-[#008080] font-semibold">{roleLabel}</span>
                    {profile.address && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span>{profile.address}</span>
                        </span>
                      </>
                    )}
                    {(profile.shop_id || profile.customer_id) && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono text-[11px] text-slate-500">
                          {profile.shop_id || profile.customer_id}
                        </span>
                      </>
                    )}
                  </div>

                  {/* Real Database Followers & Following Counts */}
                  <div className="mt-2.5 flex items-center gap-3 text-xs sm:text-sm text-slate-600">
                    <button
                      type="button"
                      onClick={() => setConnectionModalTab('followers')}
                      data-testid="profile-followers-trigger"
                      className="inline-flex items-center gap-1.5 hover:text-[#008080] transition-colors cursor-pointer"
                    >
                      <strong className="font-extrabold text-slate-900 tabular-nums">
                        {followers.length}
                      </strong>
                      <span>Followers</span>
                    </button>

                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>

                    <button
                      type="button"
                      onClick={() => setConnectionModalTab('following')}
                      data-testid="profile-following-trigger"
                      className="inline-flex items-center gap-1.5 hover:text-[#008080] transition-colors cursor-pointer"
                    >
                      <strong className="font-extrabold text-slate-900 tabular-nums">
                        {following.length}
                      </strong>
                      <span>Following</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Action Buttons strictly below cover */}
              <div className="pt-1 sm:pt-4 flex items-center gap-2.5 flex-wrap sm:flex-nowrap shrink-0">
                {isOwnProfile ? (
                  <>
                    <button
                      type="button"
                      onClick={handleNavigateToProfileSettings}
                      className="px-4 py-2 bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold rounded-xl shadow-xs transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span>
                        {profile.role === 'seller' ? 'Shop Profile Settings' : 'Edit Profile'}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={handleNavigateBackToDashboard}
                      className="px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold rounded-xl transition-colors inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <LayoutDashboard className="w-3.5 h-3.5" />
                      <span>Dashboard</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={isFollowLoading}
                    onClick={handleToggleFollow}
                    data-testid="profile-follow-btn"
                    className={`px-5 py-2.5 text-xs font-bold rounded-xl transition-colors inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-60 ${
                      isFollowingByViewer
                        ? 'bg-teal-50 text-[#008080] border border-[#008080]/30 hover:bg-teal-100'
                        : 'bg-[#008080] text-white hover:bg-[#006666] shadow-xs'
                    }`}
                  >
                    {isFollowingByViewer ? (
                      <>
                        <UserCheck className="w-4 h-4" />
                        <span>Following</span>
                      </>
                    ) : (
                      <>
                        <UserPlus className="w-4 h-4" />
                        <span>Follow</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            {/* Bio / Store Description */}
            {bioText && (
              <p className="mt-4 pt-4 border-t border-slate-100 text-xs sm:text-sm text-slate-600 leading-relaxed max-w-3xl">
                {bioText}
              </p>
            )}
          </div>

          {/* Main Tabs: Store & Post for Sellers, only Post for Customers */}
          <div
            role="tablist"
            aria-label="Profile sections"
            className="border-t border-slate-200/80 px-4 sm:px-6 lg:px-8 flex items-center gap-6 bg-white"
          >
            {profile.role === 'seller' ? (
              <>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'store'}
                  onClick={() => setActiveTab('store')}
                  className={`py-3.5 px-1 text-xs sm:text-sm font-bold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
                    activeTab === 'store'
                      ? 'border-[#008080] text-[#008080]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <Store className="w-4 h-4" />
                  <span>Store</span>
                  <span className="text-xs font-semibold opacity-80 tabular-nums">
                    ({mappedProducts.length})
                  </span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'post'}
                  onClick={() => setActiveTab('post')}
                  className={`py-3.5 px-1 text-xs sm:text-sm font-bold border-b-2 transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap shrink-0 ${
                    activeTab === 'post'
                      ? 'border-[#008080] text-[#008080]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  <FileText className="w-4 h-4" />
                  <span>Post</span>
                  <span className="text-xs font-semibold opacity-80 tabular-nums">
                    ({posts.length})
                  </span>
                </button>
              </>
            ) : (
              <button
                type="button"
                role="tab"
                aria-selected={true}
                onClick={() => setActiveTab('post')}
                className="py-3.5 px-1 text-xs sm:text-sm font-bold border-b-2 border-[#008080] text-[#008080] transition-colors cursor-pointer inline-flex items-center gap-2 whitespace-nowrap shrink-0"
              >
                <FileText className="w-4 h-4" />
                <span>Post</span>
                <span className="text-xs font-semibold opacity-80 tabular-nums">
                  ({posts.length})
                </span>
              </button>
            )}
          </div>
        </section>

        {/* ================= TAB 1: MARKET FEED POSTS ================= */}
        {activeTab === 'post' && (
          <section aria-label="User Market Feed posts" className="w-full space-y-4">
            {/* Market Feed Post Composer (Own Profile Only) */}
            {isOwnProfile && user && (
              <div
                data-testid="profile-post-composer"
                className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs p-4 sm:p-5"
              >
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
                          <span>
                            Status: <strong className="uppercase font-extrabold">{sellerStatus}</strong>
                          </span>
                          <span>·</span>
                          <span>Posts &amp; media publishing will unlock once KYC is verified by Super Admin.</span>
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-teal-100 text-[#008080] flex items-center justify-center font-bold text-sm border border-slate-200 overflow-hidden shrink-0">
                    {profile.avatar && profile.avatar.trim() ? (
                      <OptimizedImage
                        src={profile.avatar}
                        alt={displayName}
                        sizes="44px"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      displayName.charAt(0).toUpperCase()
                    )}
                  </div>
                  <button
                    type="button"
                    disabled={isPostingRestricted}
                    onClick={() => handleOpenCreateModal('text')}
                    className={`w-full text-left px-4 py-2.5 text-xs sm:text-sm rounded-full border transition-all shadow-2xs ${
                      isPostingRestricted
                        ? 'bg-slate-100 text-slate-400 border-slate-200 cursor-not-allowed opacity-75'
                        : 'text-slate-500 bg-slate-50 hover:bg-slate-100/80 border-slate-200/80 cursor-pointer hover:border-[#008080]/40'
                    }`}
                    title={isPostingRestricted ? postRestrictionMessage : 'Create a post'}
                  >
                    {isPostingRestricted
                      ? postRestrictionMessage || 'Post creation disabled...'
                      : 'Start a post, share bulk inquiry, or review a seller...'}
                  </button>
                </div>

                {/* Creator Shortcut Action Buttons */}
                <div className="grid grid-cols-2 gap-2 mt-3.5 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    disabled={isPostingRestricted}
                    onClick={() => handleOpenCreateModal('photo')}
                    className={`flex items-center justify-center gap-2 py-2 px-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                      isPostingRestricted
                        ? 'text-slate-400 opacity-50 cursor-not-allowed'
                        : 'text-slate-700 hover:bg-teal-50 hover:text-[#008080] cursor-pointer'
                    }`}
                    title={isPostingRestricted ? postRestrictionMessage : 'Add Photo'}
                  >
                    <ImageIcon className="w-4 h-4 text-[#008080]" />
                    <span>Photo</span>
                  </button>

                  <button
                    type="button"
                    disabled={isPostingRestricted}
                    onClick={() => handleOpenCreateModal('article')}
                    className={`flex items-center justify-center gap-2 py-2 px-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap ${
                      isPostingRestricted
                        ? 'text-slate-400 opacity-50 cursor-not-allowed'
                        : 'text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 cursor-pointer'
                    }`}
                    title={isPostingRestricted ? postRestrictionMessage : 'Write Article'}
                  >
                    <FileText className="w-4 h-4 text-indigo-600" />
                    <span>Write article</span>
                  </button>
                </div>
              </div>
            )}

            {posts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200/90 p-10 text-center shadow-2xs space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-teal-50 text-[#008080] flex items-center justify-center mx-auto">
                  <MessageSquare className="w-6 h-6" />
                </div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  No Market Feed posts yet
                </h2>
                <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  {isOwnProfile
                    ? 'You have not published any Market Feed posts yet. Use the post composer above to share product updates, wholesale offers, or trade discussions.'
                    : `${displayName} has not published any posts in the Market Feed yet.`}
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {posts.map((post) => {
                  const gallery: string[] = Array.isArray(post.image_urls)
                    ? post.image_urls.filter((u) => typeof u === 'string' && u.trim())
                    : post.image_url && post.image_url.trim()
                    ? [post.image_url.trim()]
                    : [];
                  const fullText = String(post.content || '');
                  const shouldTruncate = fullText.length > 240;
                  const isExpanded = Boolean(expandedPosts[post.id]);
                  const isLiked = Boolean(likedPostIds[post.id]);
                  const commentsList = Array.isArray(post.comments) ? post.comments : [];
                  const isCommentsOpen = Boolean(openCommentsPostId[post.id]);

                  const canManagePost = Boolean(
                    user &&
                      (isOwnProfile ||
                        (post.author_id && user.id === post.author_id) ||
                        user.id === profile.id ||
                        user.role === 'admin')
                  );

                  return (
                    <article
                      key={post.id}
                      className="bg-white rounded-2xl border border-slate-200/90 shadow-2xs"
                    >
                      {/* Post Header */}
                      <div className="p-4 sm:p-5 pb-3 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <div className="w-11 h-11 rounded-full bg-teal-100 text-[#008080] flex items-center justify-center font-bold text-sm border border-slate-200 overflow-hidden shrink-0">
                            {profile.avatar && profile.avatar.trim() ? (
                              <OptimizedImage
                                src={profile.avatar}
                                alt={displayName}
                                sizes="44px"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              displayName.slice(0, 2).toUpperCase()
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-bold text-slate-900 truncate">
                                {displayName}
                              </span>
                              {profile.role === 'seller' && (
                                <SellerLevelBadge
                                  sellerId={profile.id}
                                  level={profile.seller_level}
                                  label={profile.seller_level_label}
                                  badgeUrl={profile.seller_badge_url}
                                  size="xs"
                                />
                              )}
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 mt-0.5 flex-wrap">
                              <span>{formatPostTimeAgo(post.created_at)}</span>
                              <span aria-hidden="true">·</span>
                              <Globe className="w-3 h-3 text-slate-400" aria-label="Public" />
                              {post.group && post.group !== 'General Discussion' && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="font-semibold text-[#008080]">{post.group}</span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        {/* Header Right Action: 3-Dot Menu */}
                        <div className="relative shrink-0" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            aria-label="Post actions"
                            aria-expanded={actionMenuPostId === post.id}
                            data-testid={`post-actions-trigger-${post.id}`}
                            onClick={() =>
                              setActionMenuPostId(actionMenuPostId === post.id ? null : post.id)
                            }
                            className={`p-1.5 rounded-lg transition-colors cursor-pointer ${
                              actionMenuPostId === post.id
                                ? 'bg-slate-100 text-slate-900'
                                : 'text-slate-400 hover:text-slate-700 hover:bg-slate-50'
                            }`}
                          >
                            <MoreHorizontal className="w-5 h-5" />
                          </button>

                          {actionMenuPostId === post.id && (
                            <div
                              role="menu"
                              className="absolute right-0 mt-2 w-48 bg-white rounded-xl shadow-xl border border-slate-100 z-30 overflow-hidden"
                            >
                              {canManagePost ? (
                                <>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => handleOpenEditModal(post)}
                                    className="w-full text-left px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-2 transition-colors cursor-pointer border-b border-slate-50"
                                  >
                                    <Pencil className="w-4 h-4 text-[#008080]" />
                                    <span>Edit Post</span>
                                  </button>
                                  <button
                                    type="button"
                                    role="menuitem"
                                    onClick={() => {
                                      setActionMenuPostId(null);
                                      setDeletingPostId(post.id);
                                    }}
                                    className="w-full text-left px-4 py-2.5 text-xs font-bold text-rose-600 hover:bg-rose-50 flex items-center gap-2 transition-colors cursor-pointer"
                                  >
                                    <Trash2 className="w-4 h-4 text-rose-600" />
                                    <span>Delete Post</span>
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  role="menuitem"
                                  onClick={() => handleOpenReportPostModal(post)}
                                  className="w-full text-left px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 flex items-center gap-2 transition-colors cursor-pointer"
                                >
                                  <Flag className="w-4 h-4 text-rose-500" />
                                  <span>Report Post</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Post Body */}
                      <div className="px-4 sm:px-5 pb-3 space-y-2">
                        {post.article_title && (
                          <h3 className="text-sm sm:text-base font-bold text-slate-900 leading-snug">
                            {post.article_title}
                          </h3>
                        )}
                        {fullText && (
                          <div className="text-xs sm:text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                            {shouldTruncate && !isExpanded
                              ? renderTextWithMentions(`${fullText.slice(0, 240)}... `, (id) => onNavigatePage('user-profile', `/profile/${encodeURIComponent(id)}`))
                              : renderTextWithMentions(fullText, (id) => onNavigatePage('user-profile', `/profile/${encodeURIComponent(id)}`))}
                            {shouldTruncate && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedPosts((prev) => ({
                                    ...prev,
                                    [post.id]: !isExpanded,
                                  }))
                                }
                                className="font-bold text-[#008080] hover:underline cursor-pointer ml-1 inline-block"
                              >
                                {isExpanded ? 'show less' : '...see more'}
                              </button>
                            )}
                          </div>
                        )}
                      </div>

                      {/* Attached Post Images */}
                      {gallery.length > 1 ? (
                        <div className="grid grid-cols-2 gap-1 bg-slate-100 border-y border-slate-100">
                          {gallery.slice(0, 4).map((imgSrc, imgIdx) => {
                            const extraCount = gallery.length - 4;
                            return (
                              <button
                                key={imgIdx}
                                type="button"
                                onClick={() =>
                                  setLightboxState({
                                    images: gallery,
                                    initialIndex: imgIdx,
                                    caption: post.article_title || displayName,
                                  })
                                }
                                aria-label={`View post photo ${imgIdx + 1} in full view`}
                                className={`relative overflow-hidden bg-slate-900 cursor-zoom-in text-left block w-full ${
                                  gallery.length === 3 && imgIdx === 0
                                    ? 'col-span-2 max-h-72'
                                    : 'h-56'
                                }`}
                              >
                                <OptimizedImage
                                  src={imgSrc}
                                  alt={`Post media ${imgIdx + 1}`}
                                  sizes="(max-width: 768px) 50vw, 500px"
                                  className="w-full h-full object-cover"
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
                      ) : gallery.length === 1 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setLightboxState({
                              images: [gallery[0]],
                              initialIndex: 0,
                              caption: post.article_title || displayName,
                            })
                          }
                          aria-label="View post photo in full view"
                          className="block w-full relative bg-slate-950 overflow-hidden max-h-[460px] border-y border-slate-100 cursor-zoom-in"
                        >
                          <OptimizedImage
                            src={gallery[0]}
                            alt={post.article_title || 'Post photo'}
                            sizes="(max-width: 1024px) 100vw, 980px"
                            className="w-full h-full object-cover max-h-[460px]"
                          />
                        </button>
                      ) : null}

                      {/* Engagement Summary & Action Row */}
                      <div className="px-4 sm:px-5 py-2.5 flex items-center justify-between text-xs text-slate-500 border-b border-slate-100">
                        <span className="tabular-nums font-medium text-slate-600">
                          {isLiked ? 1 : 0} likes
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setOpenCommentsPostId((prev) => ({
                              ...prev,
                              [post.id]: !prev[post.id],
                            }))
                          }
                          className="hover:text-[#008080] transition-colors cursor-pointer tabular-nums"
                        >
                          {commentsList.length} comments
                        </button>
                      </div>

                      <div className="px-2 sm:px-4 py-1.5 grid grid-cols-3 gap-1">
                        <button
                          type="button"
                          onClick={() => handleToggleLikePost(post.id)}
                          className={`py-2 rounded-xl text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap ${
                            isLiked
                              ? 'text-[#008080] bg-teal-50/70'
                              : 'text-slate-600 hover:bg-slate-50'
                          }`}
                        >
                          <ThumbsUp className={`w-4 h-4 ${isLiked ? 'fill-[#008080]' : ''}`} />
                          <span>Like</span>
                        </button>

                        <button
                          type="button"
                          onClick={() =>
                            setOpenCommentsPostId((prev) => ({
                              ...prev,
                              [post.id]: !prev[post.id],
                            }))
                          }
                          className="py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <MessageSquare className="w-4 h-4" />
                          <span>Comment</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => handleSharePost(post.id)}
                          className="py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-50 flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          <Share2 className="w-4 h-4" />
                          <span>Share</span>
                        </button>
                      </div>

                      {/* Expandable Comments Section */}
                      {isCommentsOpen && (
                        <div className="px-4 sm:px-5 py-3 bg-slate-50/70 border-t border-slate-100 space-y-3 rounded-b-2xl">
                          {commentsList.map((comment) => {
                            const canDelete = Boolean(user && comment.user_id === user.id);
                            return (
                              <div key={comment.id} className="flex items-start gap-2.5">
                                <div className="w-7 h-7 rounded-full bg-teal-100 text-[#008080] flex items-center justify-center font-bold text-[11px] overflow-hidden shrink-0">
                                  {comment.author_avatar && comment.author_avatar.trim() ? (
                                    <OptimizedImage
                                      src={comment.author_avatar}
                                      alt={comment.author_name}
                                      sizes="28px"
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    (comment.author_name || 'M').charAt(0).toUpperCase()
                                  )}
                                </div>
                                <div className="flex-1 min-w-0 bg-white border border-slate-200/80 rounded-xl px-3 py-2">
                                  <div className="flex items-center justify-between gap-2">
                                    <span className="text-xs font-bold text-slate-900 truncate inline-flex items-center gap-1">
                                      <span className="truncate">{comment.author_name}</span>
                                      <SellerLevelBadge
                                        sellerId={comment.user_id}
                                        level={comment.author_seller_level}
                                        label={comment.author_seller_level_label}
                                        badgeUrl={comment.author_seller_badge_url}
                                        size="xs"
                                      />
                                    </span>
                                    <div className="flex items-center gap-2 shrink-0">
                                      <span className="text-[10px] text-slate-400">
                                        {formatPostTimeAgo(comment.created_at)}
                                      </span>
                                      {canDelete && (
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteComment(post.id, comment.id)}
                                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                                          title="Delete comment"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                  <div className="text-xs text-slate-700 mt-0.5 break-words">
                                    {renderTextWithMentions(comment.content, (id) => onNavigatePage('user-profile', `/profile/${encodeURIComponent(id)}`))}
                                  </div>
                                </div>
                              </div>
                            );
                          })}

                          <div className="flex items-center gap-2 pt-1">
                            <MentionInput
                              isSingleLine={true}
                              dropdownPosition="above"
                              value={commentInputs[post.id] || ''}
                              onChange={(val) =>
                                setCommentInputs((prev) => ({
                                  ...prev,
                                  [post.id]: val,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleAddComment(post.id);
                                }
                              }}
                              placeholder={
                                user ? 'Write a comment...' : 'Sign in to write a comment...'
                              }
                              className="flex-1 px-3 py-2 text-xs rounded-xl border border-slate-200 bg-white focus:outline-none focus:border-[#008080]"
                            />
                            <button
                              type="button"
                              disabled={submittingCommentPostId === post.id}
                              onClick={() => handleAddComment(post.id)}
                              className="px-3 py-2 bg-[#008080] hover:bg-[#006666] text-white rounded-xl text-xs font-bold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60 shrink-0"
                            >
                              <Send className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}

        {/* ================= TAB 2: STORE PRODUCTS ================= */}
        {activeTab === 'store' && (
          <section aria-label="User Store products" className="space-y-4">
            {mappedProducts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200/90 p-10 text-center shadow-2xs space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-teal-50 text-[#008080] flex items-center justify-center mx-auto">
                  <Store className="w-6 h-6" />
                </div>
                <h2 className="text-sm sm:text-base font-bold text-slate-900">
                  No products listed in Store yet
                </h2>
                <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                  {profile.role === 'seller'
                    ? isOwnProfile
                      ? 'You have not listed any active products for sale yet. Add products from your Seller Dashboard to showcase them in your Store tab.'
                      : `${displayName} currently has no active products available in their store.`
                    : `${displayName} is a marketplace member and has not added any products for sale.`}
                </p>
                {isOwnProfile && profile.role === 'seller' && (
                  <button
                    type="button"
                    onClick={handleNavigateBackToDashboard}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold rounded-xl transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <LayoutDashboard className="w-3.5 h-3.5" />
                    <span>Manage Store Products</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-5">
                {mappedProducts.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    onToggleWishlist={onToggleWishlist}
                    isWishlisted={wishlistIds.includes(product.id)}
                    onQuickView={onSelectProduct}
                  />
                ))}
              </div>
            )}
          </section>
        )}
      </div>

      {/* ================= FOLLOWERS / FOLLOWING MODAL ================= */}
      {connectionModalTab && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-2xs flex items-center justify-center p-4"
          onClick={() => setConnectionModalTab(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[80vh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header with Tab Switch */}
            <div className="px-5 pt-4 pb-0 border-b border-slate-200 flex items-center justify-between gap-2">
              <div className="flex items-center gap-5">
                <button
                  type="button"
                  onClick={() => setConnectionModalTab('followers')}
                  className={`pb-3 text-xs sm:text-sm font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                    connectionModalTab === 'followers'
                      ? 'border-[#008080] text-[#008080]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Followers ({followers.length})
                </button>
                <button
                  type="button"
                  onClick={() => setConnectionModalTab('following')}
                  className={`pb-3 text-xs sm:text-sm font-bold border-b-2 transition-colors cursor-pointer whitespace-nowrap ${
                    connectionModalTab === 'following'
                      ? 'border-[#008080] text-[#008080]'
                      : 'border-transparent text-slate-500 hover:text-slate-800'
                  }`}
                >
                  Following ({following.length})
                </button>
              </div>
              <button
                type="button"
                onClick={() => setConnectionModalTab(null)}
                className="p-1.5 mb-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 cursor-pointer"
                aria-label="Close modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal List Body */}
            <div className="p-4 overflow-y-auto divide-y divide-slate-100">
              {connectionList.length === 0 ? (
                <div className="py-10 text-center space-y-2">
                  <Users className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-xs font-semibold text-slate-600">
                    {connectionModalTab === 'followers'
                      ? 'No followers yet.'
                      : 'Not following anyone yet.'}
                  </p>
                </div>
              ) : (
                connectionList.map((item) => (
                  <div
                    key={item.id}
                    className="py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setConnectionModalTab(null);
                        onNavigatePage('user-profile', `/profile/${encodeURIComponent(item.id)}`);
                      }}
                      className="flex items-center gap-3 min-w-0 text-left group cursor-pointer flex-1"
                    >
                      <div className="w-10 h-10 rounded-full bg-teal-100 text-[#008080] flex items-center justify-center font-bold text-xs overflow-hidden shrink-0 border border-slate-200">
                        {item.avatar && item.avatar.trim() ? (
                          <OptimizedImage
                            src={item.avatar}
                            alt={item.name}
                            sizes="40px"
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          item.name.charAt(0).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1">
                          <span className="text-xs font-bold text-slate-900 group-hover:text-[#008080] truncate transition-colors">
                            {item.name}
                          </span>
                          {item.role === 'seller' && (
                            <SellerLevelBadge
                              sellerId={item.id}
                              level={item.seller_level}
                              label={item.seller_level_label}
                              badgeUrl={item.seller_badge_url}
                              size="xs"
                            />
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 truncate">
                          {item.role === 'seller'
                            ? item.business_type || 'Merchant'
                            : 'Marketplace Member'}
                        </p>
                      </div>
                    </button>

                    {isOwnProfile && connectionModalTab === 'following' && (
                      <button
                        type="button"
                        onClick={() => handleUnfollowFromModal(item.id, item.name)}
                        className="px-3 py-1.5 text-[11px] font-bold text-slate-600 hover:text-rose-600 bg-slate-100 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Unfollow
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
      {/* ================= CREATE / EDIT MARKET FEED POST MODAL ================= */}
      {isCreateModalOpen && (isOwnProfile || Boolean(editingPostId)) && user && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingPostId ? 'Edit Market Feed post' : 'Create Market Feed post'}
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
            onClick={() => {
              setIsCreateModalOpen(false);
              setEditingPostId(null);
            }}
          />

          <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl overflow-hidden z-10 p-6">
            {/* Header */}
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-teal-100 text-[#008080] flex items-center justify-center font-bold text-xs border border-slate-200 overflow-hidden shrink-0">
                  {profile.avatar && profile.avatar.trim() ? (
                    <OptimizedImage
                      src={profile.avatar}
                      alt={displayName}
                      sizes="40px"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    displayName.charAt(0).toUpperCase()
                  )}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{displayName}</h3>
                  <div className="flex items-center gap-1 text-[11px] text-slate-500">
                    <Globe className="w-3 h-3 text-slate-400" />
                    <span>{editingPostId ? 'Edit Market Feed post' : 'Post to Market Feed'}</span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setIsCreateModalOpen(false);
                  setEditingPostId(null);
                }}
                aria-label="Close create post modal"
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Form */}
            <form onSubmit={handleCreatePostSubmit} className="space-y-4 pt-4">
              {showArticleTitleField ? (
                <div>
                  <input
                    type="text"
                    value={newArticleTitle}
                    onChange={(e) => {
                      setNewArticleTitle(e.target.value);
                      if (postValidationError) setPostValidationError(null);
                    }}
                    placeholder="Headline / Article title (optional)"
                    className="w-full text-sm font-semibold text-slate-900 placeholder-slate-400 border border-slate-200 rounded-xl px-3.5 py-2.5 focus:outline-none focus:border-[#008080] focus:ring-2 focus:ring-[#008080]/15"
                  />
                </div>
              ) : (
                <div className="flex justify-end -mb-2">
                  <button
                    type="button"
                    onClick={() => setShowArticleTitleField(true)}
                    className="text-[11px] font-semibold text-[#008080] hover:underline cursor-pointer"
                  >
                    + Add headline
                  </button>
                </div>
              )}

              <div>
                <MentionInput
                  rows={5}
                  value={newContent}
                  onChange={(val) => {
                    setNewContent(val);
                    if (postValidationError) setPostValidationError(null);
                  }}
                  placeholder="What do you want to talk about? Share trade updates or sourcing requests..."
                  className="w-full text-sm text-slate-800 placeholder-slate-400 border border-slate-200 rounded-xl p-3.5 focus:outline-none focus:border-[#008080] focus:ring-2 focus:ring-[#008080]/15 resize-y bg-white"
                />
              </div>

              {postValidationError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-start gap-2"
                >
                  <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <span>{postValidationError}</span>
                </div>
              )}

              {/* Multiple Images Upload (Images Only, Auto AVIF/WebP) */}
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

              {/* Submit Row */}
              <div className="flex items-center justify-between pt-3 border-t border-slate-100">
                <div className="flex items-center gap-1.5 text-xs text-slate-500">
                  <ShieldCheck className="w-4 h-4 text-[#008080]" />
                  <span>Verified Market Feed Post</span>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsCreateModalOpen(false);
                      setEditingPostId(null);
                    }}
                    className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={
                      (!editingPostId && isPostingRestricted) ||
                      isUploadingFeedImages ||
                      isSubmittingPost
                    }
                    className="px-5 py-2 text-xs font-bold text-white bg-[#008080] hover:bg-[#006666] disabled:opacity-40 disabled:cursor-not-allowed rounded-xl shadow-md shadow-[#008080]/20 transition-all cursor-pointer whitespace-nowrap"
                  >
                    {isSubmittingPost
                      ? editingPostId
                        ? 'Saving...'
                        : 'Posting...'
                      : editingPostId
                      ? 'Save Changes'
                      : 'Post to Feed'}
                  </button>
                </div>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ================= DELETE POST CONFIRMATION MODAL ================= */}
      {deletingPostId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Delete post confirmation"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
            onClick={() => !isDeletingPost && setDeletingPostId(null)}
          />
          <div className="relative w-full max-w-sm bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 z-10 space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3 className="text-sm font-bold text-slate-900">Delete Post?</h3>
                <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                  Are you sure you want to delete this post? It will be permanently removed from your profile and the Market Feed.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={isDeletingPost}
                onClick={() => setDeletingPostId(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeletingPost}
                onClick={handleConfirmDeletePost}
                className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-colors cursor-pointer whitespace-nowrap disabled:opacity-60"
              >
                {isDeletingPost ? 'Deleting...' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= REPORT POST MODAL ================= */}
      {reportingPost && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Report post"
        >
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs transition-opacity"
            onClick={() => !isSubmittingPostReport && setReportingPost(null)}
          />
          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-200 p-6 z-10">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Flag className="w-4 h-4 text-rose-500" />
                <h3 className="text-sm font-bold text-slate-900">Report Post</h3>
              </div>
              <button
                type="button"
                onClick={() => setReportingPost(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg cursor-pointer"
                aria-label="Close report modal"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitPostReport} className="space-y-4 pt-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 block">
                  Reason
                </label>
                <select
                  value={postReportReason}
                  onChange={(e) => setPostReportReason(e.target.value)}
                  className="w-full text-xs text-slate-800 border border-slate-200 rounded-xl px-3 py-2.5 bg-white focus:outline-none focus:border-[#008080]"
                >
                  {MARKET_FEED_REPORT_REASONS.map((reason) => (
                    <option key={reason} value={reason}>
                      {reason}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 block">
                  Additional Details (optional)
                </label>
                <textarea
                  rows={3}
                  value={postReportDetails}
                  onChange={(e) => setPostReportDetails(e.target.value)}
                  placeholder="Provide any context for Super Admin moderation..."
                  className="w-full text-xs text-slate-800 border border-slate-200 rounded-xl p-3 focus:outline-none focus:border-[#008080] resize-y"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setReportingPost(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingPostReport}
                  className="px-4 py-2 text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 rounded-xl cursor-pointer disabled:opacity-60"
                >
                  {isSubmittingPostReport ? 'Submitting...' : 'Submit Report'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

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
