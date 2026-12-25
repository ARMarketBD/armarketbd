import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Star,
  Heart,
  ShieldCheck,
  Truck,
  Check,
  ArrowRight,
  ShoppingCart,
  Zap,
  Globe,
  Package,
  ChevronRight,
  ChevronDown,
  ZoomIn,
  CheckCircle2,
  MessageSquare,
  X,
  Boxes,
  Pencil,
  FileText,
  SlidersHorizontal,
  HelpCircle,
  Wallet,
  BadgeCheck,
  Play,
  Share2,
  Plane,
  Ship,
  Scale,
  Ruler,
  Store,
  Users,
  UserPlus,
  UserCheck,
} from 'lucide-react';
import { Product } from '../types/marketplace';
import { getCanonicalSiteOrigin, resetDefaultSeo, updatePageSeo } from '../utils/seo';
import { ProductReviews } from '../components/ProductReviews';
import { authApi, AuthUser, secureFetch } from '../services/authApi';
import { OptimizedImage } from '../components/OptimizedImage';
import { resolveProductAttributes } from '../utils/productAttributes';
import { trackAnalyticsEvent } from '../services/analyticsApi';
import { SellerLevelBadge } from '../components/SellerLevelBadge';
import { marketFeedApi } from '../services/marketFeedApi';
import promoModelImg from '../assets/images/hero_mobile_shopping_model_1790628376818.jpg';
import { calculateImportLineMetrics, ShippingMethod } from '../utils/importShipping';
import { Button } from '../components/ui/button';
import { cn } from '../lib/utils';
import { Textarea } from '../components/ui/textarea';
import { Dialog, DialogContent, DialogTitle } from '../components/ui/dialog';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription, EmptyContent } from '../components/ui/empty';
import { Badge } from '../components/ui/badge';
import { Card } from '../components/ui/card';

export interface SelectedProductAttributes {
  selectedColor?: string;
  selectedSize?: string;
  selectedShippingMethod?: ShippingMethod;
}

interface ProductDetailsPageProps {
  productId: string;
  allProducts: Product[];
  onAddToCart: (product: Product, quantity?: number, attributes?: SelectedProductAttributes) => void;
  onBuyNow: (product: Product, quantity?: number, attributes?: SelectedProductAttributes) => void;
  onToggleWishlist: (product: Product) => void;
  wishlistIds: string[];
  onNavigatePage: (page: string, urlPath?: string) => void;
  onShowToast: (message: string) => void;
}

export const ProductDetailsPage: React.FC<ProductDetailsPageProps> = ({
  productId,
  allProducts,
  onAddToCart,
  onBuyNow,
  onToggleWishlist,
  wishlistIds,
  onNavigatePage,
  onShowToast,
}) => {
  // Find current product or fallback cleanly
  const product = useMemo(() => {
    if (!Array.isArray(allProducts) || allProducts.length === 0) return undefined;
    return allProducts.find((p) => p.id === productId);
  }, [productId, allProducts]);

  useEffect(() => {
    if (!product) {
      resetDefaultSeo();
      return;
    }

    const seoTitle = String((product as any).meta_title || '').trim() || `${product.title} | AR Market BD`;
    const seoDescription = String((product as any).meta_description || '').trim() ||
      String(product.description || '').replace(/\s+/g, ' ').slice(0, 160) ||
      `Explore ${product.title} on AR Market BD.`;
    const image = product.image || (Array.isArray(product.images) ? product.images[0] : undefined);
    updatePageSeo({
      title: seoTitle,
      description: seoDescription,
      ogTitle: seoTitle,
      ogDescription: seoDescription,
      ogImage: image,
      ogType: 'product',
      canonicalPath: `/product/${encodeURIComponent(product.id)}`,
      noIndex: Boolean((product as any).noindex || (product as any).is_indexable === false || /noindex/i.test(String((product as any).meta_robots || ''))),
      breadcrumbs: [
        { name: 'Home', url: '/' },
        { name: 'Shop', url: '/shop' },
        ...(product.category ? [{ name: product.category, url: `/shop?category=${encodeURIComponent(product.category)}` }] : []),
        { name: product.title, url: `/product/${encodeURIComponent(product.id)}` },
      ],
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'Product',
        name: product.title,
        description: seoDescription,
        image: image ? [image] : undefined,
        sku: product.id,
        brand: product.brand ? { '@type': 'Brand', name: product.brand } : undefined,
        offers: {
          '@type': 'Offer',
          priceCurrency: 'BDT',
          price: Number(product.price || 0),
          availability: product.inStock ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock',
          url: `${getCanonicalSiteOrigin()}/product/${encodeURIComponent(product.id)}`,
        },
      },
    });
    return () => resetDefaultSeo();
  }, [product]);

  const lastTrackedProductIdRef = useRef<string | null>(null);
  useEffect(() => {
    if (product?.id && lastTrackedProductIdRef.current !== product.id) {
      lastTrackedProductIdRef.current = product.id;
      trackAnalyticsEvent({
        event_type: 'product_view',
        product_id: product.id,
        seller_id: product.seller?.id,
        category: product.category,
        page_path: `/product/${product.id}`,
      });
    }
  }, [product?.id, product?.seller?.id, product?.category]);

  // Gallery Images List (strictly uploaded product images only)
  const galleryImages = useMemo(() => {
    if (!product) return [];
    const seen = new Set<string>();
    const rawCandidates: unknown[] = [
      product.image,
      ...(Array.isArray(product.images) ? product.images : []),
      ...(Array.isArray((product as any).gallery_images) ? (product as any).gallery_images : []),
      ...(Array.isArray((product as any).image_urls) ? (product as any).image_urls : []),
    ];
    const uploadedUrls: string[] = [];
    for (const candidate of rawCandidates) {
      if (typeof candidate === 'string') {
        const trimmed = candidate.trim();
        if (trimmed && !seen.has(trimmed)) {
          seen.add(trimmed);
          uploadedUrls.push(trimmed);
        }
      }
    }

    return uploadedUrls.map((url, idx) => ({
      id: `view-${idx + 1}`,
      label: uploadedUrls.length === 1 ? 'Product Image' : `View ${idx + 1}`,
      url,
      isVideo: /\.(mp4|webm|mov)(\?|$)/i.test(url),
    }));
  }, [product]);

  const [activeImageIndex, setActiveImageIndex] = useState<number>(0);
  const [zoomCoords, setZoomCoords] = useState<{ x: number; y: number; active: boolean }>({
    x: 50,
    y: 50,
    active: false,
  });
  const [isFullscreenModalOpen, setIsFullscreenModalOpen] = useState(false);

  const isWholesale = Boolean(
    product &&
      (product.segment === 'wholesale' ||
        String((product as any).vendor_type || '').toLowerCase().includes('wholesal'))
  );
  const isImport = Boolean(
    product &&
      (product.segment === 'import' ||
        String((product as any).vendor_type || '').toLowerCase().includes('import'))
  );
  const isWholesaleOrImport = isWholesale || isImport;

  const isOutOfStock = Boolean(
    !product ||
      !product.inStock ||
      product.status === 'out_of_stock' ||
      (typeof product.stock === 'number' && product.stock <= 0)
  );
  const maxStock = product && typeof product.stock === 'number' && product.stock > 0 ? product.stock : Infinity;
  const minMoq = product
    ? isImport
      ? Math.max(1, Math.floor(Number(product.minimum_order_quantity ?? product.moq ?? 1) || 1))
      : isWholesale
      ? Math.max(1, Math.floor(Number(product.moq ?? 10) || 10))
      : 1
    : 1;

  const { colors: availableColors, sizes: availableSizes } = useMemo(
    () => resolveProductAttributes(product),
    [product]
  );
  const hasColors = availableColors.length > 0;
  const hasSizes = availableSizes.length > 0;
  const hasAttributes = hasColors || hasSizes;

  const [quantity, setQuantity] = useState<number>(minMoq);
  const [selectedColor, setSelectedColor] = useState<string>('');
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [selectedShippingMethod, setSelectedShippingMethod] = useState<ShippingMethod | null>(null);
  const [attributeError, setAttributeError] = useState<{ color?: boolean; size?: boolean }>({});
  const [activeTab, setActiveTab] = useState<'details' | 'specs' | 'reviews' | 'faqs'>('details');
  const [openFaqIdx, setOpenFaqIdx] = useState<number>(0);

  const importMetrics = useMemo(() => {
    if (!product || !isImport) return null;
    return calculateImportLineMetrics(product, quantity, selectedShippingMethod);
  }, [product, isImport, quantity, selectedShippingMethod]);

  const tabsSectionRef = useRef<HTMLDivElement>(null);
  const colorScrollRef = useRef<HTMLDivElement>(null);
  const sizeScrollRef = useRef<HTMLDivElement>(null);
  const colorDraggedRef = useRef<boolean>(false);
  const sizeDraggedRef = useRef<boolean>(false);

  useEffect(() => {
    const attachHorizontalWheel = (el: HTMLDivElement | null) => {
      if (!el) return () => {};
      const handleWheel = (e: WheelEvent) => {
        if (el.scrollWidth <= el.clientWidth) return;
        const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        if (delta !== 0) {
          e.preventDefault();
          el.scrollLeft += delta;
        }
      };
      el.addEventListener('wheel', handleWheel, { passive: false });
      return () => el.removeEventListener('wheel', handleWheel);
    };

    const detachColor = attachHorizontalWheel(colorScrollRef.current);
    const detachSize = attachHorizontalWheel(sizeScrollRef.current);
    return () => {
      detachColor();
      detachSize();
    };
  }, [availableColors.length, availableSizes.length, productId]);

  const startHorizontalDrag = (
    e: React.MouseEvent<HTMLDivElement>,
    scrollRef: React.RefObject<HTMLDivElement | null>,
    draggedRef: React.MutableRefObject<boolean>
  ) => {
    if (e.button !== 0) return;
    const el = scrollRef.current;
    if (!el || el.scrollWidth <= el.clientWidth) return;

    const startX = e.clientX;
    const startScrollLeft = el.scrollLeft;
    let moved = false;

    const onMouseMove = (moveEvt: MouseEvent) => {
      const dx = moveEvt.clientX - startX;
      if (!moved && Math.abs(dx) > 4) {
        moved = true;
        draggedRef.current = true;
      }
      if (moved) {
        el.scrollLeft = startScrollLeft - dx;
      }
    };

    const onMouseUp = () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      if (moved) {
        window.setTimeout(() => {
          draggedRef.current = false;
        }, 0);
      } else {
        draggedRef.current = false;
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
  };

  // Write/Edit verified review modal states
  const [isWriteReviewOpen, setIsWriteReviewOpen] = useState(false);
  const [newReviewRating, setNewReviewRating] = useState<number>(5);
  const [newReviewComment, setNewReviewComment] = useState<string>('');

  // Current logged-in user & verified reviews eligibility
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => {
    try {
      const stored = sessionStorage.getItem('armarket_auth_user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  const [reviews, setReviews] = useState<any[]>([]);
  const [isEligible, setIsEligible] = useState<boolean>(false);
  const [hasReviewed, setHasReviewed] = useState<boolean>(false);
  const [existingReview, setExistingReview] = useState<any | null>(null);
  const [eligibleOrderIds, setEligibleOrderIds] = useState<string[]>([]);
  const [activeOrderId, setActiveOrderId] = useState<string>('');
  const [isSubmittingReview, setIsSubmittingReview] = useState<boolean>(false);
  const [sellerProfile, setSellerProfile] = useState<any | null>(null);
  const [isStoreFollowLoading, setIsStoreFollowLoading] = useState<boolean>(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setActiveImageIndex(0);
    setQuantity(minMoq);
    setSelectedColor('');
    setSelectedSize('');
    setSelectedShippingMethod(null);
    setAttributeError({});
    setActiveTab('details');
  }, [productId, minMoq]);

  useEffect(() => {
    if (!isFullscreenModalOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreenModalOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isFullscreenModalOpen]);

  useEffect(() => {
    let isMounted = true;
    authApi
      .getMe()
      .then((user) => {
        if (isMounted && user) {
          setCurrentUser(user);
        }
      })
      .catch(() => {});
    return () => {
      isMounted = false;
    };
  }, []);

  // Store identity and follow state are read from the same public account profile
  // used by the Market Feed, so this page never creates a separate store-follow relation.
  useEffect(() => {
    const sellerId = String(product?.seller?.id || '').trim();
    if (!sellerId) {
      setSellerProfile(null);
      return;
    }
    let active = true;
    setSellerProfile(null);
    fetch(`/api/profile/${encodeURIComponent(sellerId)}?trackView=0`, { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.success && data?.profile) setSellerProfile(data);
      })
      .catch(() => {
        if (active) setSellerProfile(null);
      });
    return () => {
      active = false;
    };
  }, [product?.seller?.id, currentUser?.id]);

  const handleToggleStoreFollow = async () => {
    const sellerId = String(product?.seller?.id || '').trim();
    if (!sellerId || isStoreFollowLoading) return;
    if (!currentUser) {
      onShowToast('Please log in to follow this store.');
      onNavigatePage('login', '/login');
      return;
    }
    if (currentUser.id === sellerId) {
      onShowToast('You cannot follow your own store.');
      return;
    }

    setIsStoreFollowLoading(true);
    const result = sellerProfile?.isFollowingByViewer
      ? await marketFeedApi.unfollowUser(sellerId)
      : await marketFeedApi.followUser(sellerId);
    setIsStoreFollowLoading(false);
    if (!result.success) {
      onShowToast(result.error || 'Unable to update store follow status.');
      return;
    }
    setSellerProfile((prev: any) => prev ? {
      ...prev,
      isFollowingByViewer: !prev.isFollowingByViewer,
      stats: {
        ...(prev.stats || {}),
        followersCount: Math.max(0, Number(prev.stats?.followersCount || 0) + (prev.isFollowingByViewer ? -1 : 1)),
      },
    } : prev);
    onShowToast(sellerProfile?.isFollowingByViewer ? 'You unfollowed this store.' : 'You are now following this store.');
  };

  const fetchProductReviews = async () => {
    try {
      const reviewsRes = await fetch(`/api/reviews?product_id=${encodeURIComponent(productId)}`);
      const reviewsData = await reviewsRes.json();
      if (reviewsData.success && Array.isArray(reviewsData.reviews)) {
        setReviews(
          reviewsData.reviews.map((r: any) => ({
            ...r,
            id: r.id,
            rating: Number(r.rating) || 5,
            comment: r.comment || '',
            user_name: r.user_name || r.author || 'Verified Customer',
            date: r.created_at
              ? new Date(r.created_at).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })
              : 'Verified Date',
            author: r.user_name || r.author || 'Verified Customer',
            seller_reply: r.seller_reply,
            seller_reply_at: r.seller_reply_at,
            admin_reply: r.admin_reply,
            admin_reply_at: r.admin_reply_at,
            seller_store_name: r.seller_store_name,
            created_at: r.created_at,
          }))
        );
      }
    } catch {
      // Keep UI resilient if offline or test environment
    }
  };

  const checkReviewEligibility = async () => {
    if (currentUser?.role === 'seller') {
      setIsEligible(false);
      setHasReviewed(false);
      setExistingReview(null);
      setEligibleOrderIds([]);
      setActiveOrderId('');
      return;
    }

    try {
      const eligibilityRes = await secureFetch(`/api/user/reviews/eligibility/${encodeURIComponent(productId)}`);
      if (eligibilityRes.ok) {
        const eligibilityData = await eligibilityRes.json();
        if (eligibilityData.success && !eligibilityData.isSeller) {
          setIsEligible(Boolean(eligibilityData.isEligible));
          setHasReviewed(Boolean(eligibilityData.hasReviewed));
          setExistingReview(eligibilityData.existingReview || null);
          setEligibleOrderIds(eligibilityData.eligibleOrderIds || []);
          setActiveOrderId(eligibilityData.activeOrderId || eligibilityData.eligibleOrderIds?.[0] || '');
          if (eligibilityData.existingReview) {
            setNewReviewRating(eligibilityData.existingReview.rating || 5);
            setNewReviewComment(eligibilityData.existingReview.comment || '');
          }
          return;
        }
      }
    } catch {
      // ignore
    }

    setIsEligible(false);
    setHasReviewed(false);
    setExistingReview(null);
    setEligibleOrderIds([]);
    setActiveOrderId('');
  };

  useEffect(() => {
    if (!productId) return;
    fetchProductReviews();
    checkReviewEligibility();
  }, [productId, currentUser?.id, currentUser?.role]);

  const handleOpenReviewModal = () => {
    if (currentUser?.role === 'seller') {
      onShowToast('Seller accounts cannot submit reviews.');
      return;
    }
    if (hasReviewed && existingReview) {
      setNewReviewRating(existingReview.rating || 5);
      setNewReviewComment(existingReview.comment || '');
    }
    setIsWriteReviewOpen(true);
  };

  const handleAddReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newReviewComment.trim()) {
      onShowToast('Please write a review comment.');
      return;
    }

    if (currentUser?.role === 'seller') {
      onShowToast('Seller accounts are strictly prohibited from submitting reviews.');
      setIsWriteReviewOpen(false);
      return;
    }

    const targetOrderId = activeOrderId || eligibleOrderIds[0];
    if (!targetOrderId) {
      onShowToast('No delivered or cancelled order found to verify this review.');
      return;
    }

    try {
      setIsSubmittingReview(true);
      const res = await secureFetch('/api/user/reviews', {
        method: 'POST',
        body: JSON.stringify({
          order_id: targetOrderId,
          product_id: productId,
          rating: newReviewRating,
          comment: newReviewComment.trim(),
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        onShowToast(
          data.isEdit
            ? 'Your verified review has been successfully updated!'
            : 'Thank you! Your verified review has been submitted.'
        );
        setIsWriteReviewOpen(false);
        setHasReviewed(true);
        setExistingReview(data.review);
        checkReviewEligibility();
        fetchProductReviews();
      } else {
        onShowToast(data.error || 'Failed to submit review.');
      }
    } catch {
      onShowToast('Network error while submitting review.');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const handleShare = () => {
    try {
      if (navigator.clipboard) {
        navigator.clipboard.writeText(window.location.href);
        onShowToast('Product link copied to clipboard!');
      }
    } catch {
      onShowToast('Product link ready to share');
    }
  };

  // Compute star breakdown percentages for the Customer Reviews summary card
  const reviewMetrics = useMemo(() => {
    const visible = reviews.filter((r) => r.status !== 'unpublished');
    const publishedCount = visible.length;
    const baseCount = publishedCount > 0 ? publishedCount : product?.reviewsCount || 0;
    const avgScore =
      publishedCount > 0
        ? Number((visible.reduce((acc, r) => acc + (Number(r.rating) || 5), 0) / publishedCount).toFixed(1))
        : Number((product?.rating || 4.5).toFixed(1));

    if (publishedCount > 0) {
      const counts = [5, 4, 3, 2, 1].map((star) => ({
        star,
        pct: Math.round((visible.filter((r) => Math.round(Number(r.rating)) === star).length / publishedCount) * 100),
      }));
      return { avgScore, totalCount: baseCount, distribution: counts };
    }

    // Balanced proportional breakdown derived cleanly from product rating
    const fivePct = avgScore >= 4.7 ? 78 : avgScore >= 4.4 ? 72 : 58;
    const fourPct = avgScore >= 4.4 ? 18 : 24;
    const threePct = 6;
    const twoPct = 2;
    const onePct = Math.max(0, 100 - (fivePct + fourPct + threePct + twoPct));
    return {
      avgScore,
      totalCount: baseCount,
      distribution: [
        { star: 5, pct: fivePct },
        { star: 4, pct: fourPct },
        { star: 3, pct: threePct },
        { star: 2, pct: twoPct },
        { star: 1, pct: onePct },
      ],
    };
  }, [reviews, product?.rating, product?.reviewsCount]);

  // Related products: 4 items matching Homepage 4-column card row size cleanly
  const relatedProducts = useMemo(() => {
    if (!product || !Array.isArray(allProducts)) return [];
    const sameCategoryOrSegment = allProducts.filter(
      (p) => p.id !== product.id && (p.category === product.category || p.segment === product.segment)
    );
    if (sameCategoryOrSegment.length >= 4) {
      return sameCategoryOrSegment.slice(0, 4);
    }
    const usedIds = new Set([product.id, ...sameCategoryOrSegment.map((p) => p.id)]);
    const remaining = allProducts.filter((p) => !usedIds.has(p.id));
    return [...sameCategoryOrSegment, ...remaining].slice(0, 4);
  }, [allProducts, product]);

  // Key features extracted cleanly from product metadata
  const keyFeatures = useMemo(() => {
    if (!product) return [];
    const customFeatures: string[] = [];
    if (isWholesale) {
      customFeatures.push(`Factory Direct Wholesale · MOQ ${minMoq} Units`);
      customFeatures.push('20% Escrow Advance & 80% Cash on Delivery');
    } else if (isImport) {
      customFeatures.push(`Global Import Direct (${product.originCountry || 'International'})`);
      customFeatures.push('Customs Cleared & Verified Port Inspection');
    } else {
      customFeatures.push('100% Authentic & Quality Checked');
      customFeatures.push('Fast Nationwide 64-District Shipping');
    }
    customFeatures.push(`Category: ${product.category}`);
    customFeatures.push(
      product.seller?.name ? `Sold by ${product.seller.name}` : 'AR Market Buyer Protection'
    );
    return customFeatures;
  }, [product, isWholesale, isImport, minMoq]);

  const faqItems = useMemo(() => {
    return [
      {
        q: 'Is this product 100% original and quality-verified?',
        a: 'Yes. Every item listed on AR Market BD undergoes merchant verification and buyer-protection quality checks prior to dispatch.',
      },
      {
        q: 'How long does delivery take across Bangladesh?',
        a: isImport
          ? `Import orders typically arrive within ${product?.shippingTime || '4–7 business days'} after customs clearance.`
          : 'Orders inside Dhaka are delivered within 24–48 hours, and nationwide across all 64 districts in 2–4 business days.',
      },
      {
        q: isWholesaleOrImport
          ? 'How does the 20% Escrow Advance payment work?'
          : 'Can I pay via Cash on Delivery or bKash/Nagad?',
        a: isWholesaleOrImport
          ? 'To safeguard bulk and import consignments, 20% advance is securely held in escrow upon order placement, and the remaining 80% is paid upon inspection at delivery.'
          : 'Yes! We support Cash on Delivery (Pay After Receive) as well as verified digital payments via bKash, Nagad, and cards.',
      },
      {
        q: 'What is your return and replacement policy?',
        a: 'If you receive a damaged, defective, or mismatched product, you can request a replacement or escrow refund within 7 days of delivery.',
      },
    ];
  }, [isImport, isWholesaleOrImport, product?.shippingTime]);

  const shortTagline = useMemo(() => {
    if (!product) return '';
    const raw = (product.description || '').trim();
    if (!raw) {
      return isWholesale
        ? `Factory-direct bulk supply · Verified ${product.category} stock`
        : isImport
        ? `Global import quality · Delivered safely across Bangladesh`
        : `Trusted quality and everyday reliability from ${product.seller?.name || 'AR Market BD'}`;
    }
    const firstSentence = raw.split(/[.!?]\s/)[0];
    return firstSentence.length > 92 ? `${firstSentence.slice(0, 89).trim()}...` : firstSentence;
  }, [product, isWholesale, isImport]);

  if (!product) {
    return (
      <Empty className="">
<EmptyHeader>
<EmptyMedia variant="icon">
<Package />
</EmptyMedia>
<EmptyTitle>Product Not Found</EmptyTitle>
<EmptyDescription>
          This listing may have been updated or moved. Browse our verified catalog to explore available products.
        </EmptyDescription>
</EmptyHeader>
<EmptyContent>
<Button
          type="button"
          onClick={() => onNavigatePage('shop', '/shop')}
          size="lg" className="mt-5"
        >
          Browse Marketplace
        </Button>
</EmptyContent>
</Empty>
    );
  }

  const activeGalleryItem = galleryImages[activeImageIndex] || galleryImages[0];
  const isWishlisted = wishlistIds.includes(product.id);
  const discountPercent =
    product.originalPrice && product.originalPrice > product.price
      ? Math.round(((product.originalPrice - product.price) / product.originalPrice) * 100)
      : 0;

  const unitPrice = product.price;
  const productSubtotal = unitPrice * quantity;
  const importShippingCost = isImport && importMetrics ? importMetrics.importShippingCost : 0;
  const totalPrice = productSubtotal + importShippingCost;
  const advancePercent = isWholesaleOrImport ? 20 : 0;
  const advanceAmount = Math.round((totalPrice * advancePercent) / 100);
  const dueAmount = totalPrice - advanceAmount;

  const handleGalleryMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setZoomCoords({ x, y, active: true });
  };

  const handleGalleryMouseLeave = () => {
    setZoomCoords((prev) => ({ ...prev, active: false }));
  };

  const handleViewAllReviews = () => {
    setActiveTab('reviews');
    tabsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleCycleNextImage = () => {
    if (galleryImages.length <= 1) return;
    setActiveImageIndex((prev) => (prev + 1) % galleryImages.length);
  };

  const primaryCtaLabel = isWholesaleOrImport ? 'Pay Advance' : 'Buy Now';

  const handleAttributeAction = (actionType: 'cart' | 'buy') => {
    const missingColor = hasColors && !selectedColor;
    const missingSize = hasSizes && !selectedSize;
    if (missingColor || missingSize) {
      setAttributeError({ color: missingColor, size: missingSize });
      if (missingColor && missingSize) {
        onShowToast('Please select a Color and Size first.');
      } else if (missingColor) {
        onShowToast('Please select a Color first.');
      } else {
        onShowToast('Please select a Size first.');
      }
      return;
    }

    setAttributeError({});
    const chosenShipping =
      isImport && importMetrics?.selectedQuote?.method
        ? importMetrics.selectedQuote.method
        : undefined;
    const chosenAttributes: SelectedProductAttributes | undefined =
      selectedColor || selectedSize || chosenShipping
        ? {
            ...(selectedColor ? { selectedColor } : {}),
            ...(selectedSize ? { selectedSize } : {}),
            ...(chosenShipping ? { selectedShippingMethod: chosenShipping } : {}),
          }
        : undefined;

    if (actionType === 'cart') {
      if (chosenAttributes) {
        onAddToCart(product, quantity, chosenAttributes);
      } else {
        onAddToCart(product, quantity);
      }
    } else {
      if (chosenAttributes) {
        onBuyNow(product, quantity, chosenAttributes);
      } else {
        onBuyNow(product, quantity);
      }
    }
  };

  return (
    <div className="relative min-h-screen bg-gradient-to-b from-muted via-muted to-muted text-foreground pb-20 sm:pb-28 overflow-x-clip selection:bg-primary/20 selection:text-primary">
      {/* Soft Organic Corner & Side Ambient Mint/Teal Accents Matching Reference */}
      <div
        aria-hidden="true"
        data-testid="pdp-side-accents"
        className="pointer-events-none absolute inset-0 overflow-hidden z-0"
      >
        {/* Top-left subtle aqua radial glow */}
        <div className="absolute -top-24 -left-24 w-80 h-80 rounded-full bg-gradient-to-br from-primary/45 via-primary/5 to-transparent blur-3xl" />

        {/* Top-right sweeping soft teal crescent */}
        <div className="absolute -top-16 -right-24 w-96 h-96 rounded-full bg-gradient-to-bl from-primary/45 via-primary/5 to-transparent blur-3xl" />

        {/* Mid-left curved organic mint-aqua petal shape */}
        <div className="hidden sm:block absolute top-[38%] -left-16 w-44 h-72 rounded-[60%_40%_55%_45%/50%_60%_40%_50%] bg-gradient-to-br from-primary/7 via-primary/5 to-transparent blur-xl rotate-12" />

        {/* Mid-right curved organic teal-aqua wave shape */}
        <div className="hidden sm:block absolute top-[44%] -right-14 w-52 h-80 rounded-[45%_55%_40%_60%/60%_45%_55%_40%] bg-gradient-to-bl from-brand-accent/40 via-brand-accent/30 to-transparent blur-xl -rotate-12" />
      </div>

      <div
        data-testid="pdp-main-container"
        className="relative z-10 w-full max-w-[1660px] mx-auto px-3 sm:px-4 lg:px-5 pt-4 sm:pt-6"
      >
        {/* Mobile Breadcrumb (shown cleanly at top on small/tablet screens) */}
        <nav
          aria-label="Breadcrumb"
          className="flex lg:hidden flex-wrap items-center gap-1.5 text-xs text-muted-foreground mb-3"
        >
          <Button
            type="button"
            onClick={() => onNavigatePage('home', '/')}
            variant="ghost" size="sm"
          >
            Home
          </Button>
          <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
          <Button
            type="button"
            onClick={() => onNavigatePage(product.segment, `/${product.segment}`)}
            variant="ghost" size="sm" className="truncate max-w-[130px]"
          >
            {product.category}
          </Button>
          <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
          <span className="text-foreground font-medium truncate max-w-[180px]">{product.title}</span>
        </nav>

        {/* ========================================================================= */}
        {/* TOP 3-ZONE PRODUCT SHOWCASE (GALLERY | DETAILS & ACTIONS | TRUST & PROMO) */}
        {/* ========================================================================= */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 xl:gap-6 items-start">
          {/* ZONE 1: VERTICAL THUMBNAIL RAIL + MAIN IMAGE CARD (5 Cols on Desktop) */}
          <div className="lg:col-span-5 flex flex-col sm:flex-row sm:items-start gap-3">
            {/* Desktop/Tablet Left Vertical Thumbnail Rail */}
            <div
              data-testid="pdp-thumbnail-rail"
              className="hidden sm:flex flex-col items-center gap-3 w-[94px] md:w-[104px] xl:w-[114px] shrink-0 self-start bg-card/95 rounded-2xl p-2.5 border border-primary/30 shadow-[0_6px_20px_-8px_rgba(0,128,128,0.12)]"
            >
              {galleryImages.length > 0 ? (
                galleryImages.slice(0, 5).map((img, idx) => {
                  const isSelected = (galleryImages[activeImageIndex] ? activeImageIndex : 0) === idx;
                  return (
                    <Button variant="plain" size="plain"
                      key={img.id}
                      type="button"
                      onClick={() => setActiveImageIndex(idx)}
                      aria-label={`Preview ${img.label}`}
                      className={`relative w-[74px] h-[74px] md:w-[82px] md:h-[82px] xl:w-[92px] xl:h-[92px] rounded-xl overflow-hidden bg-card transition-all cursor-pointer shrink-0 ${
                        isSelected
                          ? 'border-2 border-primary ring-2 ring-ring/20 shadow-xs'
                          : 'border border-border hover:border-primary/50 opacity-90 hover:opacity-100'
                      }`}
                    >
                      <OptimizedImage
                        src={img.url}
                        alt={img.label}
                        sizes="96px"
                        className="w-full h-full object-cover"
                      />
                      {img.isVideo && (
                        <span className="absolute inset-0 bg-black/25 flex items-center justify-center">
                          <span className="w-6 h-6 rounded-full bg-card/90 flex items-center justify-center text-foreground shadow-xs">
                            <Play className="w-3 h-3 fill-current ml-0.5" />
                          </span>
                        </span>
                      )}
                    </Button>
                  );
                })
              ) : (
                <div className="w-[74px] h-[74px] md:w-[82px] md:h-[82px] xl:w-[92px] xl:h-[92px] rounded-xl border border-border bg-muted flex items-center justify-center text-muted-foreground">
                  <Package className="w-6 h-6" />
                </div>
              )}

              <Button
                type="button"
                onClick={handleCycleNextImage}
                disabled={galleryImages.length <= 1}
                aria-label="Next product image"
                variant="outline" size="icon" className="mt-0.5 rounded-full"
              >
                <ChevronDown />
              </Button>
            </div>

            {/* Large Main Image Preview Card */}
            <div className="flex-1 bg-card rounded-2xl border border-primary/30 shadow-[0_14px_34px_-12px_rgba(0,128,128,0.16)] relative overflow-hidden">
              {/* Top-Left In Stock / Out of Stock Pill */}
              <div className="absolute top-3.5 left-3.5 z-20">
                {isOutOfStock ? (
                  <Badge variant="destructive" >
                    <span>Out of Stock</span>
                  </Badge>
                ) : (
                  <Badge >
                    <span className="w-4 h-4 rounded-full bg-warning text-primary flex items-center justify-center shrink-0">
                      <Check className="w-2.5 h-2.5 stroke-[3]" />
                    </span>
                    <span>In Stock</span>
                  </Badge>
                )}
              </div>

              {/* Top-Right Teal Discount Badge */}
              {discountPercent > 0 && (
                <div className="absolute top-3.5 right-3.5 z-20 bg-primary text-primary-foreground rounded-xl px-2.5 py-1.5 text-center shadow-md leading-tight">
                  <span className="block text-sm font-bold tabular-nums">{discountPercent}%</span>
                  <span className="block text-2xs font-bold tracking-wider uppercase">OFF</span>
                </div>
              )}

              {/* Image Showcase Canvas with Full-Box Coverage & Hover Zoom */}
              <div
                data-testid="pdp-main-canvas"
                onMouseMove={handleGalleryMouseMove}
                onMouseLeave={handleGalleryMouseLeave}
                onClick={() => activeGalleryItem?.url && setIsFullscreenModalOpen(true)}
                className="relative aspect-square w-full bg-card flex items-center justify-center p-0 cursor-zoom-in overflow-hidden select-none"
              >
                {activeGalleryItem?.url ? (
                  <OptimizedImage
                    src={activeGalleryItem.url}
                    alt={product.title}
                    priority
                    sizes="(max-width: 1024px) 100vw, 42vw"
                    className="relative z-10 w-full h-full object-cover transition-transform duration-200 ease-out"
                    style={
                      zoomCoords.active
                        ? {
                            transform: 'scale(1.55)',
                            transformOrigin: `${zoomCoords.x}% ${zoomCoords.y}%`,
                          }
                        : undefined
                    }
                  />
                ) : (
                  <div className="relative z-10 flex flex-col items-center justify-center text-muted-foreground gap-2">
                    <Package className="w-12 h-12" />
                    <span className="text-xs font-semibold">No product image</span>
                  </div>
                )}

                {/* Bottom-Left Hover to Zoom Pill */}
                <Button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (activeGalleryItem?.url) setIsFullscreenModalOpen(true);
                  }}
                  variant="ghost" size="sm" className="absolute bottom-3.5 left-3.5 z-20"
                >
                  <ZoomIn data-icon="inline-start" />
                  <span>Hover to Zoom</span>
                </Button>
              </div>
            </div>

            {/* Mobile Horizontal Thumbnail Strip */}
            {galleryImages.length > 1 && (
              <div className="flex sm:hidden items-center gap-2.5 overflow-x-auto no-scrollbar pb-1">
                {galleryImages.map((img, idx) => {
                  const isSelected = (galleryImages[activeImageIndex] ? activeImageIndex : 0) === idx;
                  return (
                    <Button variant="plain" size="plain"
                      key={img.id}
                      type="button"
                      onClick={() => setActiveImageIndex(idx)}
                      className={`w-16 h-16 rounded-xl bg-card shrink-0 overflow-hidden cursor-pointer ${
                        isSelected
                          ? 'border-2 border-primary ring-2 ring-ring/20'
                          : 'border border-border'
                      }`}
                    >
                      <OptimizedImage
                        src={img.url}
                        alt={img.label}
                        sizes="64px"
                        className="w-full h-full object-cover"
                      />
                    </Button>
                  );
                })}
              </div>
            )}
          </div>

          {/* ZONE 2: MIDDLE PRODUCT DETAILS, VARIANTS & ACTION BUTTONS (4 Cols on Desktop) */}
          <div className="lg:col-span-4 flex flex-col min-w-0">
            {/* Desktop Breadcrumb right above title matching reference */}
            <nav
              aria-label="Breadcrumb"
              className="hidden lg:flex items-center gap-1.5 text-xs text-muted-foreground mb-2 flex-wrap"
            >
              <Button
                type="button"
                onClick={() => onNavigatePage('home', '/')}
                variant="ghost" size="sm"
              >
                Home
              </Button>
              <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              <Button
                type="button"
                onClick={() => onNavigatePage(product.segment, `/${product.segment}`)}
                variant="ghost" size="sm"
              >
                {product.category}
              </Button>
              <ChevronRight className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
              <span className="text-foreground font-medium truncate max-w-[180px]">{product.title}</span>
            </nav>

            {/* Title & Tagline */}
            <h1 className="text-2xl sm:text-[26px] font-bold text-foreground font-display tracking-tight leading-snug">
              {product.title}
            </h1>
            <p className="text-sm text-muted-foreground mt-1.5 leading-relaxed">{shortTagline}</p>

            {/* Rating Stars + Review Count + Segment/Seller */}
            <div className="flex flex-wrap items-center gap-2 mt-3 text-xs sm:text-sm">
              <div className="flex items-center gap-0.5 text-rating">
                {[...Array(5)].map((_, idx) => (
                  <Star
                    key={idx}
                    className={`w-4 h-4 ${
                      idx < Math.round(reviewMetrics.avgScore)
                        ? 'fill-rating text-rating'
                        : 'fill-muted-foreground text-muted-foreground'
                    }`}
                  />
                ))}
              </div>
              <Button
                type="button"
                onClick={handleViewAllReviews}
                variant="ghost" size="sm"
              >
                {reviewMetrics.avgScore} ({reviewMetrics.totalCount} Reviews)
              </Button>
              <span className="text-muted-foreground">|</span>
              <span className="text-muted-foreground font-medium capitalize inline-flex items-center gap-1.5 flex-wrap">
                {isWholesale ? (
                  <>
                    <span>Wholesale · MOQ {minMoq}</span>
                    {product.seller?.name && (
                      <span className="inline-flex items-center gap-1 text-foreground font-semibold">
                        · {product.seller.name}
                        <SellerLevelBadge
                          sellerId={product.seller.id}
                          level={product.seller.level}
                          label={product.seller.levelLabel}
                          badgeUrl={product.seller.badgeUrl}
                          size="sm"
                        />
                      </span>
                    )}
                  </>
                ) : isImport ? (
                  <>
                    <span>Import · {product.originCountry || 'Global'}</span>
                    {product.seller?.name && (
                      <span className="inline-flex items-center gap-1 text-foreground font-semibold">
                        · {product.seller.name}
                        <SellerLevelBadge
                          sellerId={product.seller.id}
                          level={product.seller.level}
                          label={product.seller.levelLabel}
                          badgeUrl={product.seller.badgeUrl}
                          size="sm"
                        />
                      </span>
                    )}
                  </>
                ) : (
                  <span className="inline-flex items-center gap-1 text-foreground font-semibold">
                    <span>{product.seller?.name || 'Marketplace Seller'}</span>
                    <SellerLevelBadge
                      sellerId={product.seller?.id}
                      level={product.seller?.level}
                      label={product.seller?.levelLabel}
                      badgeUrl={product.seller?.badgeUrl}
                      size="sm"
                    />
                  </span>
                )}
              </span>
            </div>

            {/* Seller Store Card — uses the same account follow relationship as Market Feed */}
            {product.seller?.id && (
              <section data-testid="pdp-seller-store-card" className="mt-4 overflow-hidden rounded-2xl border border-primary/30 bg-card shadow-[0_8px_24px_rgba(0,128,128,0.08)]">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-muted via-card to-muted px-4 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="h-14 w-14 shrink-0 overflow-hidden rounded-2xl border border-primary/30 bg-card p-1 shadow-sm">
                      {sellerProfile?.profile?.avatar ? (
                        <OptimizedImage src={sellerProfile.profile.avatar} alt={sellerProfile.profile.store_name || product.seller.name || 'Store logo'} sizes="56px" className="h-full w-full rounded-xl object-cover" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center rounded-xl bg-muted text-primary"><Store className="h-6 w-6" /></div>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <h3 className="truncate text-sm font-bold text-foreground">{sellerProfile?.profile?.store_name || product.seller.name || 'Marketplace Store'}</h3>
                        {sellerProfile?.profile?.role === 'seller' && (
                          <SellerLevelBadge
                            sellerId={product.seller.id}
                            level={sellerProfile?.profile?.seller_level}
                            label={sellerProfile?.profile?.seller_level_label}
                            badgeUrl={sellerProfile?.profile?.seller_badge_url}
                            size="sm"
                            testId="pdp-seller-verification-badge"
                          />
                        )}
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Users className="h-3.5 w-3.5 text-primary" />
                        <span>{Number(sellerProfile?.stats?.followersCount || 0).toLocaleString()} Followers</span>
                      </div>
                    </div>
                  </div>
                  <div className="flex w-full flex-wrap gap-2 sm:w-auto">
                    {currentUser?.id !== product.seller.id && (
                      <Button type="button" data-testid="pdp-follow-store" onClick={handleToggleStoreFollow} disabled={isStoreFollowLoading || !sellerProfile} variant={sellerProfile?.isFollowingByViewer ? 'outline' : 'default'} className="flex-1 sm:flex-none">
                        {sellerProfile?.isFollowingByViewer ? <UserCheck data-icon="inline-start" /> : <UserPlus data-icon="inline-start" />}
                        {isStoreFollowLoading ? 'Updating...' : sellerProfile?.isFollowingByViewer ? 'Following' : 'Follow Store'}
                      </Button>
                    )}
                    <Button type="button" onClick={() => onNavigatePage('user-profile', `/profile/${encodeURIComponent(product.seller.id)}`)} variant="outline" className="flex-1 sm:flex-none">
                      <Store data-icon="inline-start" /> View Store
                    </Button>
                  </div>
                </div>
              </section>
            )}

            {/* Price Row + Soft Pink Discount Pill */}
            <div className="flex flex-wrap items-baseline gap-2.5 mt-4">
              <span className="text-3xl sm:text-[34px] font-bold text-primary font-display tabular-nums leading-none">
                ৳{product.price.toLocaleString()}
              </span>
              {isImport && importMetrics && (
                <span className="text-xs font-bold text-muted-foreground">
                  / {importMetrics.packagingType === 'per_carton' ? `Carton (${importMetrics.piecesPerCarton} pcs)` : 'Piece'}
                </span>
              )}
              {product.originalPrice && product.originalPrice > product.price && (
                <span className="text-base text-muted-foreground line-through font-medium tabular-nums">
                  ৳{product.originalPrice.toLocaleString()}
                </span>
              )}
              {discountPercent > 0 && (
                <Badge variant="secondary" >
                  {discountPercent}% OFF
                </Badge>
              )}
            </div>

            {/* Availability Status Line */}
            <div className="flex items-center justify-between gap-2 mt-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold">
                <CheckCircle2 className={`w-4 h-4 ${isOutOfStock ? 'text-destructive' : 'text-primary'}`} />
                <span className={isOutOfStock ? 'text-destructive' : 'text-foreground'}>
                  {isOutOfStock ? 'Out of Stock · Currently Unavailable' : 'In Stock · Ready to Ship'}
                </span>
              </div>
              <Button
                type="button"
                onClick={handleShare}
                aria-label="Share product"
                variant="ghost" size="sm"
              >
                <Share2 data-icon="inline-start" />
                <span>Share</span>
              </Button>
            </div>

            {/* Wholesale / Import 20% Escrow Advance Breakdown */}
            {isWholesaleOrImport && (
              <div className="mt-3 p-3 rounded-xl bg-muted border border-primary/30 text-xs space-y-1">
                <div className="flex items-center justify-between font-bold text-primary">
                  <span className="flex items-center gap-1.5">
                    {isWholesale ? <Boxes className="w-3.5 h-3.5" /> : <Globe className="w-3.5 h-3.5" />}
                    <span>
                      {isWholesale ? `Wholesale MOQ ${minMoq} · ` : 'Import Escrow · '}20% Advance Today
                    </span>
                  </span>
                  <span className="font-bold tabular-nums">৳{advanceAmount.toLocaleString()}</span>
                </div>
                <div className="flex items-center justify-between text-2xs text-muted-foreground">
                  <span>Remaining 80% Due on Delivery:</span>
                  <span className="font-bold text-foreground tabular-nums">৳{dueAmount.toLocaleString()}</span>
                </div>
              </div>
            )}

            {/* Importer Smart Shipping & Packaging Preview Card (Exclusively for smart-configured Importer products) */}
            {isImport && importMetrics && importMetrics.isSmartConfigured && (
              <div
                data-testid="pdp-import-shipping-card"
                className="mt-3.5 p-3.5 rounded-2xl bg-card border border-primary/30 shadow-2xs space-y-3"
              >
                <div className="flex items-center justify-between gap-2 pb-2 border-b border-border">
                  <span className="text-xs font-bold text-foreground flex items-center gap-1.5">
                    <Globe className="w-3.5 h-3.5 text-primary" />
                    <span>Import Specs &amp; Shipping</span>
                  </span>
                  <Badge variant="soft" >
                    Origin: {importMetrics.originCountry}
                  </Badge>
                </div>

                <div className="grid grid-cols-2 gap-2 text-2xs">
                  <div className="p-2 rounded-xl bg-muted border border-border">
                    <span className="block text-2xs text-muted-foreground font-semibold">Packaging</span>
                    <span className="font-bold text-foreground">
                      {importMetrics.packagingType === 'per_carton' ? 'Per Carton' : 'Per Piece'}
                    </span>
                  </div>
                  <div className="p-2 rounded-xl bg-muted border border-border">
                    <span className="block text-2xs text-muted-foreground font-semibold">MOQ</span>
                    <span className="font-bold text-foreground">
                      {importMetrics.minimumOrderQuantity}{' '}
                      {importMetrics.minimumOrderUnit === 'cartons' ? 'Cartons' : 'Pieces'}
                      {importMetrics.packagingType === 'per_carton'
                        ? ` (${importMetrics.minimumTotalPieces} pcs)`
                        : ''}
                    </span>
                  </div>
                  <div className="p-2 rounded-xl bg-muted border border-border">
                    <span className="block text-2xs text-muted-foreground font-semibold">
                      Weight / {importMetrics.packagingType === 'per_carton' ? 'Carton' : 'Piece'}
                    </span>
                    <span className="font-mono font-bold text-foreground">
                      {importMetrics.effectiveUnitOrCartonWeightKg} KG
                    </span>
                  </div>
                  {importMetrics.effectiveUnitOrCartonCbm > 0 ? (
                    <div className="p-2 rounded-xl bg-muted border border-border">
                      <span className="block text-2xs text-muted-foreground font-semibold">
                        CBM / {importMetrics.packagingType === 'per_carton' ? 'Carton' : 'Piece'}
                      </span>
                      <span className="font-mono font-bold text-foreground">
                        {importMetrics.effectiveUnitOrCartonCbm} CBM
                      </span>
                    </div>
                  ) : importMetrics.packagingType === 'per_carton' ? (
                    <div className="p-2 rounded-xl bg-muted border border-border">
                      <span className="block text-2xs text-muted-foreground font-semibold">Pieces / Carton</span>
                      <span className="font-mono font-bold text-foreground">
                        {importMetrics.piecesPerCarton} pcs
                      </span>
                    </div>
                  ) : null}
                </div>

                {importMetrics.isSmartConfigured ? (
                  <div className="space-y-2">
                    <span className="block text-2xs font-bold text-foreground">
                      Select International Shipping Method:
                    </span>
                    <div className="grid grid-cols-1 gap-2">
                      {importMetrics.quotes.map((q) => {
                        const isSelected = importMetrics.selectedQuote?.method === q.method;
                        const isCheapest = importMetrics.quotes.length > 1 && importMetrics.defaultShippingMethod === q.method;
                        return (
                          <Button variant="plain" size="plain"
                            key={q.method}
                            type="button"
                            data-testid={`pdp-shipping-option-${q.method}`}
                            onClick={() => setSelectedShippingMethod(q.method)}
                            className={`w-full text-left p-2.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-2 ${
                              isSelected
                                ? 'bg-muted border-primary ring-1 ring-ring'
                                : 'bg-card border-border hover:border-primary/50'
                            }`}
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <div
                                className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                                  isSelected ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground'
                                }`}
                              >
                                {q.method === 'air' ? <Plane className="w-3.5 h-3.5" /> : <Ship className="w-3.5 h-3.5" />}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="text-xs font-bold text-foreground">{q.label}</span>
                                  {isCheapest && (
                                    <Badge variant="success" >
                                      Cheapest
                                    </Badge>
                                  )}
                                </div>
                                <span className="block text-2xs text-muted-foreground">
                                  {q.calculationLabel} ·{' '}
                                  {q.isFixed ? `Flat ৳${q.rate.toLocaleString()}` : `৳${q.rate.toLocaleString()} ${q.unitLabel}`}
                                </span>
                              </div>
                            </div>
                            <span className="text-xs font-mono font-bold text-primary shrink-0">
                              ৳{q.cost.toLocaleString()}
                            </span>
                          </Button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="p-2.5 rounded-xl bg-warning/6 border border-warning/30 text-2xs flex items-center justify-between">
                    <span className="font-semibold text-warning">Import Freight (Flat Legacy Rate)</span>
                    <span className="font-mono font-bold text-warning">
                      ৳{importMetrics.importShippingCost.toLocaleString()}
                    </span>
                  </div>
                )}

                {/* Live Line Summary for Current Quantity */}
                <div className="pt-2 border-t border-border space-y-1 text-2xs">
                  <div className="flex justify-between text-muted-foreground">
                    <span>
                      Total Pieces ({quantity}{' '}
                      {importMetrics.packagingType === 'per_carton' ? 'Cartons' : 'Pieces'}):
                    </span>
                    <span className="font-mono font-bold text-foreground">{importMetrics.totalPieces} pcs</span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Total Weight:</span>
                    <span className="font-mono font-bold text-foreground">{importMetrics.totalWeightKg} KG</span>
                  </div>
                  {importMetrics.totalCbm > 0 && (
                    <div className="flex justify-between text-muted-foreground">
                      <span>Total CBM:</span>
                      <span className="font-mono font-bold text-foreground">{importMetrics.totalCbm} CBM</span>
                    </div>
                  )}
                  <div className="flex justify-between text-muted-foreground">
                    <span>Import Shipping Cost:</span>
                    <span className="font-mono font-bold text-primary">
                      ৳{importMetrics.importShippingCost.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between text-xs font-bold text-foreground pt-1 border-t border-border">
                    <span>Estimated Total (excl. BD Delivery):</span>
                    <span className="font-mono text-primary">৳{totalPrice.toLocaleString()}</span>
                  </div>
                </div>
              </div>
            )}

            {/* Conditional Attribute Rows:
                - Both Color & Size -> Color first, Size directly below
                - Only Size -> Size rendered directly in Color's slot (no empty Color row)
                - Only Color -> Color only (no Size row)
                - Neither -> Hidden completely */}
            {hasAttributes && (
              <div
                data-testid="pdp-attributes-section"
                className="mt-4 pt-3 border-t border-primary/20 space-y-3.5 min-w-0"
              >
                {hasColors && (
                  <div
                    data-testid="pdp-color-row"
                    className={`flex items-start gap-3 min-w-0 ${
                      attributeError.color ? 'rounded-xl bg-destructive/6 p-2 -mx-2 border border-destructive/30' : ''
                    }`}
                  >
                    <span className="text-xs sm:text-sm font-bold text-foreground w-[70px] shrink-0 pt-2">
                      Color:
                    </span>
                    <div className="min-w-0 flex-1">
                      <div
                        ref={colorScrollRef}
                        data-testid="pdp-color-scroll"
                        onMouseDown={(e) => startHorizontalDrag(e, colorScrollRef, colorDraggedRef)}
                        onClickCapture={(e) => {
                          if (colorDraggedRef.current) {
                            e.preventDefault();
                            e.stopPropagation();
                          }
                        }}
                        style={{ touchAction: 'pan-x', WebkitOverflowScrolling: 'touch' }}
                        className="flex items-center gap-2.5 flex-nowrap overflow-x-auto custom-scrollbar py-2 px-1.5 select-none cursor-grab active:cursor-grabbing"
                      >
                        {availableColors.map((color) => {
                          const isSelected = selectedColor === color.name;
                          return (
                            <Button variant="plain" size="plain"
                              key={color.name}
                              type="button"
                              onClick={() => {
                                setSelectedColor(color.name);
                                setAttributeError((prev) => ({ ...prev, color: false }));
                              }}
                              title={color.name}
                              aria-label={`Select color ${color.name}`}
                              aria-pressed={isSelected}
                              className={`w-8 h-8 rounded-full shrink-0 border border-border transition-all cursor-pointer flex items-center justify-center ${
                                isSelected
                                  ? 'ring-2 ring-ring ring-offset-2 scale-105 shadow-xs border-primary'
                                  : 'hover:scale-105 opacity-95'
                              }`}
                              style={{ backgroundColor: color.hex }}
                            />
                          );
                        })}
                      </div>
                      <span
                        className={`block text-xs font-medium mt-0.5 pl-1 ${
                          attributeError.color ? 'text-destructive font-bold' : 'text-muted-foreground'
                        }`}
                      >
                        {selectedColor || 'Select a color'}
                      </span>
                    </div>
                  </div>
                )}

                {hasSizes && (
                  <div
                    data-testid="pdp-size-row"
                    className={`flex items-start gap-3 min-w-0 ${
                      attributeError.size ? 'rounded-xl bg-destructive/6 p-2 -mx-2 border border-destructive/30' : ''
                    }`}
                  >
                    <span className="text-xs sm:text-sm font-bold text-foreground w-[70px] shrink-0 pt-2">
                      Size:
                    </span>
                    <div className="min-w-0 flex-1">
                      <div
                        ref={sizeScrollRef}
                        data-testid="pdp-size-scroll"
                        onMouseDown={(e) => startHorizontalDrag(e, sizeScrollRef, sizeDraggedRef)}
                        onClickCapture={(e) => {
                          if (sizeDraggedRef.current) {
                            e.preventDefault();
                            e.stopPropagation();
                          }
                        }}
                        style={{ touchAction: 'pan-x', WebkitOverflowScrolling: 'touch' }}
                        className="flex items-center gap-2 flex-nowrap overflow-x-auto custom-scrollbar py-1.5 px-1 select-none cursor-grab active:cursor-grabbing"
                      >
                        {availableSizes.map((sizeLabel) => {
                          const isSelected = selectedSize === sizeLabel;
                          return (
                            <Button
                              key={sizeLabel}
                              type="button"
                              onClick={() => {
                                setSelectedSize(sizeLabel);
                                setAttributeError((prev) => ({ ...prev, size: false }));
                              }}
                              aria-label={`Select size ${sizeLabel}`}
                              aria-pressed={isSelected}
                              variant={isSelected ? 'default' : 'outline'} size="sm"
                            >
                              {sizeLabel}
                            </Button>
                          );
                        })}
                      </div>
                      {!selectedSize && (
                        <span
                          className={`block text-xs font-medium mt-0.5 pl-1 ${
                            attributeError.size ? 'text-destructive font-bold' : 'text-muted-foreground'
                          }`}
                        >
                          Select a size
                        </span>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Quantity Stepper Row */}
            <div className={`flex items-center gap-3 ${hasAttributes ? 'mt-4' : 'mt-4 pt-3 border-t border-primary/20'}`}>
              <span className="text-xs sm:text-sm font-bold text-foreground w-[70px] shrink-0">Quantity:</span>
              <Card className="inline-flex items-center overflow-hidden gap-0 py-0">
                <Button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setQuantity((q) => Math.max(minMoq, q - 1))}
                  disabled={isOutOfStock || quantity <= minMoq}
                  variant="ghost" className="w-10"
                >
                  -
                </Button>
                <span className="w-11 text-center text-sm font-bold text-foreground tabular-nums">
                  {isOutOfStock ? 0 : quantity}
                </span>
                <Button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() => setQuantity((q) => Math.min(maxStock, q + 1))}
                  disabled={isOutOfStock || quantity >= maxStock}
                  variant="ghost" className="w-10"
                >
                  +
                </Button>
              </Card>
              {(isWholesale || isImport) && (
                <span className="text-2xs font-semibold text-muted-foreground">
                  Min {minMoq}{' '}
                  {isImport
                    ? importMetrics?.minimumOrderUnit === 'cartons'
                      ? 'cartons'
                      : 'pieces'
                    : 'units'}
                </span>
              )}
            </div>

            {/* Primary & Secondary Action Buttons + Heart Wishlist Square (Exact Reference Placement) */}
            <div className="flex items-center gap-2.5 mt-5">
              <div className="flex-1 flex flex-col gap-2.5">
                {isOutOfStock ? (
                  <Button
                    type="button"
                    disabled
                    variant="destructive" size="lg" className="w-full"
                  >
                    <span>Out of Stock · Currently Unavailable</span>
                  </Button>
                ) : (
                  <>
                    {/* Top Solid Teal CTA: Add to Cart */}
                    <Button
                      type="button"
                      onClick={() => handleAttributeAction('cart')}
                      size="lg" className="w-full"
                    >
                      <ShoppingCart data-icon="inline-start" />
                      <span>Add to Cart</span>
                    </Button>

                    {/* Bottom Outlined Teal CTA: Buy Now (Retail) or Pay Advance (Wholesale/Import) */}
                    <Button
                      type="button"
                      onClick={() => handleAttributeAction('buy')}
                      variant="outline" size="lg" className="w-full"
                    >
                      <Zap data-icon="inline-start" className="fill-current" />
                      <span>{primaryCtaLabel}</span>
                    </Button>
                  </>
                )}
              </div>

              {/* Wishlist Square Icon Button beside the button stack */}
              <Button
                type="button"
                onClick={() => onToggleWishlist(product)}
                aria-label={isWishlisted ? 'Remove from wishlist' : 'Add to wishlist'}
                variant={isWishlisted ? 'destructive' : 'outline'} size="icon-lg"
              >
                <Heart className={cn(isWishlisted ? 'fill-destructive' : '')} />
              </Button>
            </div>
          </div>

          {/* ZONE 3: RIGHT SERVICE HIGHLIGHTS CARD + PROMOTIONAL BANNER CARD (3 Cols on Desktop) */}
          <div className="lg:col-span-3 space-y-3.5">
            {/* Soft Mint 4-Item Trust Card */}
            <div className="bg-muted border border-primary/30 rounded-2xl p-3.5 sm:p-4 divide-y divide-primary/30 shadow-xs">
              <div className="flex items-center gap-3 pb-3">
                <div className="w-9 h-9 rounded-xl bg-card/80 text-primary flex items-center justify-center shrink-0 shadow-2xs">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs sm:text-sm font-bold text-foreground leading-tight">
                    100% Original Product
                  </h4>
                  <p className="text-2xs text-muted-foreground mt-0.5">Guaranteed Quality</p>
                </div>
              </div>

              <div className="flex items-center gap-3 py-3">
                <div className="w-9 h-9 rounded-xl bg-card/80 text-primary flex items-center justify-center shrink-0 shadow-2xs">
                  <Truck className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs sm:text-sm font-bold text-foreground leading-tight">Fast Delivery</h4>
                  <p className="text-2xs text-muted-foreground mt-0.5">Across Bangladesh</p>
                </div>
              </div>

              <div className="flex items-center gap-3 py-3">
                <div className="w-9 h-9 rounded-xl bg-card/80 text-primary flex items-center justify-center shrink-0 shadow-2xs">
                  <Wallet className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs sm:text-sm font-bold text-foreground leading-tight">Cash on Delivery</h4>
                  <p className="text-2xs text-muted-foreground mt-0.5">Pay After Receive</p>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-3">
                <div className="w-9 h-9 rounded-xl bg-card/80 text-primary flex items-center justify-center shrink-0 shadow-2xs">
                  <BadgeCheck className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <h4 className="text-xs sm:text-sm font-bold text-foreground leading-tight">Secure Payment</h4>
                  <p className="text-2xs text-muted-foreground mt-0.5">bKash, Nagad &amp; More</p>
                </div>
              </div>
            </div>

            {/* Promotional Teal Card ("Smart Choice Better Life") */}
            <div className="relative rounded-2xl overflow-hidden bg-gradient-to-br from-brand via-brand-accent to-brand-accent h-36 sm:h-40 shadow-md flex items-center justify-between p-4 text-brand-foreground">
              {/* Decorative soft translucent circles */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-10 -left-8 w-28 h-28 rounded-full bg-brand-foreground/10"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-12 left-12 w-32 h-32 rounded-full bg-primary/4"
              />

              <div className="relative z-10 max-w-[60%]">
                <p className="text-lg sm:text-xl font-display font-bold italic leading-tight tracking-tight drop-shadow-xs">
                  Smart Choice
                  <br />
                  Better Life
                </p>
                <svg
                  className="w-24 h-3 mt-1.5 text-rating"
                  viewBox="0 0 120 14"
                  fill="none"
                  aria-hidden="true"
                >
                  <path
                    d="M3 10C34 2 84 2 117 7"
                    stroke="currentColor"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />
                </svg>
              </div>

              <div className="relative z-10 h-full w-28 sm:w-32 shrink-0 -mr-2 rounded-xl overflow-hidden">
                <OptimizedImage
                  src={promoModelImg}
                  alt="Smart Choice Better Life"
                  sizes="140px"
                  className="w-full h-full object-cover object-top"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-r from-brand-accent/75 via-transparent to-transparent"
                />
              </div>
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* MIDDLE SPLIT: TABBED PRODUCT INFO (LEFT) & CUSTOMER REVIEWS SUMMARY (RIGHT) */}
        {/* ========================================================================= */}
        <div ref={tabsSectionRef} className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-5 xl:gap-6 items-start">
          {/* Left Tabbed Card (8 cols) */}
          <div className="lg:col-span-8 bg-card rounded-2xl border border-primary/30 shadow-sm overflow-hidden">
            {/* Tabs Strip */}
            <div className="flex items-center gap-1.5 px-3 sm:px-4 pt-3 border-b border-border bg-muted overflow-x-auto no-scrollbar">
              {[
                { id: 'details', label: 'Product Details', icon: FileText },
                { id: 'specs', label: 'Specifications', icon: SlidersHorizontal },
                { id: 'reviews', label: `Customer Reviews (${reviewMetrics.totalCount})`, icon: Star },
                { id: 'faqs', label: 'FAQs', icon: HelpCircle },
              ].map((tab) => {
                const IconComp = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <Button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id as any)}
                    variant={isActive ? 'default' : 'ghost'} size="lg"
                  >
                    <IconComp data-icon="inline-start" className="sm:w-4 sm:h-4" />
                    <span>{tab.label}</span>
                  </Button>
                );
              })}
            </div>

            {/* Tab Content Body */}
            <div className="p-5 sm:p-6 text-xs sm:text-sm text-muted-foreground leading-relaxed">
              {activeTab === 'details' && (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                  <div className="md:col-span-7 space-y-2.5">
                    <p className="text-foreground leading-relaxed">
                      {product.description ||
                        'Built for dependable everyday performance with verified authenticity and multi-layer buyer protection across Bangladesh.'}
                    </p>
                  </div>

                  <div className="md:col-span-5 md:border-l md:border-border md:pl-5 space-y-2.5">
                    <h4 className="text-xs sm:text-sm font-bold text-foreground">Key Features:</h4>
                    <ul className="space-y-2">
                      {keyFeatures.map((feat, i) => (
                        <li key={i} className="flex items-start gap-2 text-xs text-foreground">
                          <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              )}

              {activeTab === 'specs' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-2.5">
                  <div className="flex justify-between py-2 border-b border-border">
                    <span className="text-muted-foreground font-medium">SKU / Reference</span>
                    <span className="font-mono font-bold text-foreground">{product.id}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-border">
                    <span className="text-muted-foreground font-medium">Segment</span>
                    <span className="capitalize font-bold text-primary">{product.segment}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-border">
                    <span className="text-muted-foreground font-medium">Category</span>
                    <span className="font-bold text-foreground">{product.category}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-border">
                    <span className="text-muted-foreground font-medium">Net Weight</span>
                    <span className="font-bold text-foreground">{product.weight_kg || 1.2} KG</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-border">
                    <span className="text-muted-foreground font-medium">Origin Country</span>
                    <span className="font-bold text-foreground">{product.originCountry || 'Bangladesh'}</span>
                  </div>
                  {hasColors && (
                    <div className="flex justify-between py-2 border-b border-border">
                      <span className="text-muted-foreground font-medium">Available Colors</span>
                      <span className="font-bold text-foreground">
                        {selectedColor || availableColors.map((c) => c.name).join(', ')}
                      </span>
                    </div>
                  )}
                  {hasSizes && (
                    <div className="flex justify-between py-2 border-b border-border">
                      <span className="text-muted-foreground font-medium">Available Sizes</span>
                      <span className="font-bold text-foreground">
                        {selectedSize || availableSizes.join(', ')}
                      </span>
                    </div>
                  )}
                  {isImport && importMetrics && (
                    <>
                      <div className="flex justify-between py-2 border-b border-border">
                        <span className="text-muted-foreground font-medium">Packaging Type</span>
                        <span className="font-bold text-foreground">
                          {importMetrics.packagingType === 'per_carton' ? 'Per Carton' : 'Per Piece'}
                        </span>
                      </div>
                      {importMetrics.packagingType === 'per_carton' && (
                        <div className="flex justify-between py-2 border-b border-border">
                          <span className="text-muted-foreground font-medium">Pieces Per Carton</span>
                          <span className="font-bold text-foreground">{importMetrics.piecesPerCarton} pcs</span>
                        </div>
                      )}
                      {importMetrics.effectiveUnitOrCartonCbm > 0 && (
                        <div className="flex justify-between py-2 border-b border-border">
                          <span className="text-muted-foreground font-medium">CBM Volume</span>
                          <span className="font-mono font-bold text-foreground">
                            {importMetrics.effectiveUnitOrCartonCbm} CBM
                          </span>
                        </div>
                      )}
                      {importMetrics.isSmartConfigured && importMetrics.selectedQuote ? (
                        <div className="flex justify-between py-2 border-b border-border">
                          <span className="text-muted-foreground font-medium">Import Shipping Rate</span>
                          <span className="font-bold text-primary">
                            {importMetrics.selectedQuote.label} ({importMetrics.selectedQuote.calculationLabel})
                          </span>
                        </div>
                      ) : (
                        <div className="flex justify-between py-2 border-b border-border">
                          <span className="text-muted-foreground font-medium">Customs & Port Cost</span>
                          <span className="font-bold text-primary">৳{product.bd_import_cost || 0}</span>
                        </div>
                      )}
                    </>
                  )}
                  <div className="flex justify-between py-2 border-b border-border">
                    <span className="text-muted-foreground font-medium">Warranty</span>
                    <span className="font-bold text-primary">12 Months Seller Warranty</span>
                  </div>
                </div>
              )}

              {activeTab === 'reviews' && (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-base font-bold text-foreground">
                      Verified Customer Reviews ({reviews.length})
                    </h3>
                    {isEligible && currentUser?.role !== 'seller' && (
                      <Button
                        type="button"
                        onClick={handleOpenReviewModal}
                      >
                        {hasReviewed ? (
                          <>
                            <Pencil className="w-3.5 h-3.5" />
                            <span>Edit Review</span>
                          </>
                        ) : (
                          <>
                            <MessageSquare className="w-3.5 h-3.5" />
                            <span>Write a Review</span>
                          </>
                        )}
                      </Button>
                    )}
                  </div>

                  {reviews.length === 0 ? (
                    <Empty className="rounded-xl border border-dashed border-primary/30">
<EmptyHeader>
<EmptyMedia variant="icon">
<MessageSquare />
</EmptyMedia>
<EmptyTitle>No written reviews yet</EmptyTitle>
<EmptyDescription>
                        Verified customers who have completed an order for this product can share their feedback here.
                      </EmptyDescription>
</EmptyHeader>
</Empty>
                  ) : (
                    <ProductReviews reviews={reviews} />
                  )}
                </div>
              )}

              {activeTab === 'faqs' && (
                <div className="space-y-2.5">
                  {faqItems.map((faq, idx) => {
                    const isOpen = openFaqIdx === idx;
                    return (
                      <div key={idx} className="rounded-xl border border-border bg-muted overflow-hidden">
                        <Button
                          type="button"
                          onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                          variant="ghost" size="lg" className="w-full justify-between"
                        >
                          <span>{faq.q}</span>
                          <ChevronDown
                            data-icon="inline-end" className={cn('transition-transform', isOpen ? 'rotate-180' : '')}
                          />
                        </Button>
                        {isOpen && (
                          <div className="px-4 pb-3 text-xs text-muted-foreground leading-relaxed border-t border-border pt-2 bg-card">
                            {faq.a}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Customer Reviews Summary Card (4 cols) */}
          <div className="lg:col-span-4 bg-card rounded-2xl border border-primary/30 shadow-sm p-5 sm:p-6">
            <div className="flex items-center justify-between gap-2 mb-4">
              <h3 className="text-base sm:text-lg font-bold text-foreground">Customer Reviews</h3>
              <Button
                type="button"
                onClick={handleViewAllReviews}
                variant="link" size="sm"
              >
                <span>View All Reviews</span>
                <ArrowRight data-icon="inline-end" />
              </Button>
            </div>

            <div className="flex items-center gap-5">
              {/* Average Score + Stars */}
              <div className="shrink-0">
                <div className="text-4xl font-bold text-foreground font-display tabular-nums leading-none">
                  {reviewMetrics.avgScore}
                </div>
                <div className="flex items-center gap-0.5 text-rating mt-2">
                  {[...Array(5)].map((_, idx) => (
                    <Star
                      key={idx}
                      className={`w-4 h-4 ${
                        idx < Math.round(reviewMetrics.avgScore)
                          ? 'fill-rating text-rating'
                          : 'fill-muted-foreground text-muted-foreground'
                      }`}
                    />
                  ))}
                </div>
                <p className="text-xs text-muted-foreground mt-1.5 tabular-nums">
                  ({reviewMetrics.totalCount} Reviews)
                </p>
              </div>

              {/* 5 Star -> 1 Star Distribution Progress Bars */}
              <div className="flex-1 space-y-2 min-w-0">
                {reviewMetrics.distribution.map((row) => (
                  <div key={row.star} className="flex items-center gap-2 text-xs">
                    <span className="text-muted-foreground font-medium w-9 shrink-0 tabular-nums">
                      {row.star} Star
                    </span>
                    <div className="flex-1 h-2 bg-muted rounded-full overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all duration-300 ${
                          row.star <= 2 && row.pct <= 5 ? 'bg-destructive' : 'bg-primary'
                        }`}
                        style={{ width: `${Math.max(row.pct, row.pct > 0 ? 4 : 0)}%` }}
                      />
                    </div>
                    <span className="text-muted-foreground font-semibold w-8 text-right tabular-nums shrink-0">
                      {row.pct}%
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {isEligible && currentUser?.role !== 'seller' && (
              <div className="mt-4 pt-4 border-t border-border">
                <Button
                  type="button"
                  onClick={handleOpenReviewModal}
                  variant="outline" size="lg" className="w-full"
                >
                  {hasReviewed ? <Pencil data-icon="inline-start" /> : <MessageSquare data-icon="inline-start" />}
                  <span>{hasReviewed ? 'Edit Your Verified Review' : 'Write a Verified Review'}</span>
                </Button>
              </div>
            )}
          </div>
        </div>

        {/* ========================================================================= */}
        {/* BOTTOM SECTION: RELATED PRODUCTS (5-COLUMN RESPONSIVE ROW)                */}
        {/* ========================================================================= */}
        {relatedProducts.length > 0 && (
          <section className="mt-9">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div className="flex items-center gap-2.5">
                <span className="w-8 h-8 rounded-full bg-primary text-primary-foreground flex items-center justify-center shadow-xs shrink-0">
                  <ShoppingCart className="w-4 h-4" />
                </span>
                <h2 className="text-lg sm:text-xl font-bold text-foreground font-display">
                  Related Products
                </h2>
              </div>

              <Button
                type="button"
                onClick={() => onNavigatePage(product.segment, `/${product.segment}`)}
                variant="link" size="sm"
              >
                <span>View More</span>
                <ArrowRight data-icon="inline-end" />
              </Button>
            </div>

            <div
              data-testid="pdp-related-grid"
              className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 md:gap-5 lg:gap-6"
            >
              {relatedProducts.map((rel) => {
                const relDiscount =
                  rel.originalPrice && rel.originalPrice > rel.price
                    ? Math.round(((rel.originalPrice - rel.price) / rel.originalPrice) * 100)
                    : 0;
                const relOutOfStock =
                  !rel.inStock || rel.status === 'out_of_stock' || (typeof rel.stock === 'number' && rel.stock <= 0);
                const relMinQty = rel.segment === 'wholesale' ? rel.moq || 10 : 1;

                return (
                  <div
                    key={rel.id}
                    onClick={() => onNavigatePage('product-detail', `/product/${rel.id}`)}
                    className="group bg-card rounded-xl sm:rounded-2xl border border-primary/30 hover:border-primary/50 shadow-[0_2px_8px_rgba(0,0,0,0.04)] hover:shadow-[0_14px_28px_rgba(0,128,128,0.12)] transition-all duration-300 flex flex-col justify-between cursor-pointer relative overflow-hidden h-full"
                  >
                    {/* Top-Right Teal Discount Pill */}
                    {relDiscount > 0 && (
                      <span className="absolute top-2.5 right-2.5 z-10 px-2 py-0.5 rounded-full bg-primary text-primary-foreground text-2xs font-bold shadow-xs">
                        {relDiscount}% OFF
                      </span>
                    )}

                    {/* Square Full-Box Product Thumbnail */}
                    <div
                      data-testid="pdp-related-image-box"
                      className="relative aspect-square w-full bg-card overflow-hidden"
                    >
                      {rel.image ? (
                        <OptimizedImage
                          src={rel.image}
                          alt={rel.title}
                          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
                          className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full bg-muted flex items-center justify-center">
                          <Package className="w-8 h-8 text-muted-foreground" />
                        </div>
                      )}
                    </div>

                    {/* Title, Rating & Price Footer */}
                    <div className="p-3 sm:p-4 flex flex-col flex-1 justify-between">
                      <div>
                        <h3
                          className="text-xs sm:text-sm md:text-base font-bold text-foreground truncate group-hover:text-primary transition-colors"
                          title={rel.title}
                        >
                          {rel.title}
                        </h3>

                        <div className="flex items-center gap-1 mt-1 text-2xs sm:text-xs text-muted-foreground">
                          <Star className="w-3.5 h-3.5 fill-rating text-rating shrink-0" />
                          <span className="font-semibold text-foreground tabular-nums">{rel.rating || 4.5}</span>
                          <span className="tabular-nums">({rel.reviewsCount || 0})</span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 mt-2.5 pt-2 border-t border-border">
                        <div className="flex items-baseline gap-1.5 min-w-0 flex-wrap">
                          <span className="text-sm sm:text-lg font-bold text-primary tabular-nums">
                            ৳{rel.price.toLocaleString()}
                          </span>
                          {rel.originalPrice && rel.originalPrice > rel.price && (
                            <span className="text-2xs sm:text-xs text-muted-foreground line-through tabular-nums">
                              ৳{rel.originalPrice.toLocaleString()}
                            </span>
                          )}
                        </div>

                        <Button
                          type="button"
                          disabled={relOutOfStock}
                          aria-label={`Add ${rel.title} to cart`}
                          onClick={(e) => {
                            e.stopPropagation();
                            if (!relOutOfStock) onAddToCart(rel, relMinQty);
                          }}
                          variant="secondary" size="icon" className="sm:w-9 rounded-full"
                        >
                          <ShoppingCart className="sm:w-4 sm:h-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* Bottom Curved Teal & Soft Mint Wave Graphic Layer Matching Reference */}
      <div
        aria-hidden="true"
        data-testid="pdp-bottom-wave"
        className="pointer-events-none select-none absolute bottom-0 inset-x-0 z-0 w-full overflow-hidden leading-none"
      >
        <svg
          className="w-full h-24 sm:h-32 md:h-36 block"
          viewBox="0 0 1440 160"
          preserveAspectRatio="none"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <linearGradient id="pdpBottomWaveTeal" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#009E9A" />
              <stop offset="45%" stopColor="#35D0C6" />
              <stop offset="100%" stopColor="#008988" />
            </linearGradient>
            <linearGradient id="pdpBottomWaveMint" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#B8EFE7" stopOpacity="0.8" />
              <stop offset="50%" stopColor="#DDF8F4" stopOpacity="0.65" />
              <stop offset="100%" stopColor="#94E6DA" stopOpacity="0.85" />
            </linearGradient>
          </defs>
          {/* Soft upper mint contour */}
          <path
            d="M0,48 C220,118 460,126 760,96 C1060,66 1260,34 1440,8 L1440,160 L0,160 Z"
            fill="url(#pdpBottomWaveMint)"
          />
          {/* Rich teal sweeping lower wave */}
          <path
            d="M0,78 C240,145 560,148 900,118 C1140,96 1320,56 1440,24 L1440,160 L0,160 Z"
            fill="url(#pdpBottomWaveTeal)"
          />
          {/* Subtle inner deep-teal bottom edge highlight */}
          <path
            d="M0,118 C320,158 780,154 1140,122 C1285,108 1375,88 1440,72 L1440,160 L0,160 Z"
            fill="#007372"
            fillOpacity="0.35"
          />
        </svg>
      </div>

      {/* ========================================================================= */}
      {/* FULLSCREEN IMAGE LIGHTBOX MODAL                                           */}
      {/* ========================================================================= */}
      {isFullscreenModalOpen && activeGalleryItem?.url && (
        <Dialog open onOpenChange={(open) => !open && setIsFullscreenModalOpen(false)}>
        <DialogContent showCloseButton={false} aria-describedby={undefined} onClick={() => setIsFullscreenModalOpen(false)} className="flex flex-col items-center justify-center top-0 left-0 h-dvh w-screen max-w-none translate-x-0 translate-y-0 rounded-none bg-transparent p-4 ring-0 sm:max-w-none">
        <DialogTitle className="sr-only">{product.title}</DialogTitle>
          <Button
            type="button"
            onClick={() => setIsFullscreenModalOpen(false)}
            aria-label="Close image preview"
            variant="ghost" size="icon-lg" className="absolute top-4 right-4 rounded-full"
          >
            <X />
          </Button>
          <OptimizedImage
            src={activeGalleryItem.url}
            alt={product.title}
            sizes="90vw"
            onClick={(e) => e.stopPropagation()}
            className="max-w-[90vw] max-h-[82vh] object-contain rounded-2xl bg-card p-4 shadow-2xl"
          />
          <p className="text-white text-xs font-bold mt-4 bg-white/10 px-4 py-1.5 rounded-full">
            {product.title} · Press ESC or Click Outside to Close
          </p>
        </DialogContent>
        </Dialog>
      )}

      {/* ========================================================================= */}
      {/* WRITE / EDIT VERIFIED REVIEW MODAL (CUSTOMER ONLY - SELLER BLOCKED)       */}
      {/* ========================================================================= */}
      {isWriteReviewOpen && isEligible && currentUser?.role !== 'seller' && (
        <Dialog open onOpenChange={(open) => !open && setIsWriteReviewOpen(false)}>
          <DialogContent
            showCloseButton={false}
            aria-describedby={undefined}
            onInteractOutside={(e) => e.preventDefault()}
            className="block p-0 sm:max-w-lg max-h-[calc(100dvh-2rem)] overflow-y-auto"
          >
            <div className="px-6 py-4 bg-gradient-to-r from-brand via-brand-accent to-brand-accent text-brand-foreground flex items-center justify-between">
              <div>
                <DialogTitle className="text-base font-bold flex items-center gap-2">
                  {hasReviewed ? (
                    <>
                      <Pencil className="w-4 h-4 text-brand-foreground/80" />
                      <span>Edit Your Verified Review</span>
                    </>
                  ) : (
                    <>
                      <MessageSquare className="w-4 h-4 text-brand-foreground/80" />
                      <span>Write a Customer Review</span>
                    </>
                  )}
                </DialogTitle>
                <p className="text-xs text-brand-foreground/90 mt-0.5">
                  Order #{activeOrderId || eligibleOrderIds[0] || ''} · Verified Purchase
                </p>
              </div>
              <Button
                type="button"
                onClick={() => setIsWriteReviewOpen(false)}
                aria-label="Close review modal"
                variant="ghost" size="icon-sm"
              >
                <X />
              </Button>
            </div>

            <form onSubmit={handleAddReview} className="p-6 space-y-5">
              <div>
                <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-2">
                  Overall Rating
                </label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <Button
                      key={star}
                      type="button"
                      onClick={() => setNewReviewRating(star)}
                      variant="ghost" size="icon-xs"
                    >
                      <Star
                        className={cn(star <= newReviewRating ? 'fill-rating text-rating' : '')}
                      />
                    </Button>
                  ))}
                  <span className="text-xs font-semibold text-muted-foreground ml-2">{newReviewRating}/5</span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-2">
                  Your Review &amp; Experience
                </label>
                <Textarea
                  rows={4}
                  placeholder="Describe product quality, delivery speed, and your experience with this item..."
                  value={newReviewComment}
                  onChange={(e) => setNewReviewComment(e.target.value)}
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                <Button
                  type="button"
                  onClick={() => setIsWriteReviewOpen(false)}
                  variant="outline" size="lg"
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  disabled={isSubmittingReview}
                  size="lg"
                >
                  {isSubmittingReview ? (
                    <span>Saving...</span>
                  ) : hasReviewed ? (
                    <>
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Update Review</span>
                    </>
                  ) : (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>Submit Review</span>
                    </>
                  )}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
};
