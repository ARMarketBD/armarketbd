import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Star,
  Heart,
  Share2,
  ShieldCheck,
  Truck,
  RefreshCw,
  Eye,
  Sparkles,
  Check,
  ArrowRight,
  ShoppingBag,
  Zap,
  Globe,
  Package,
  Award,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  ZoomIn,
  Camera,
  Compass,
  RotateCw,
  Maximize2,
  CheckCircle2,
  MessageSquare,
  ThumbsUp,
  MapPin,
  Clock,
  Info,
  Sliders,
  X,
  Boxes,
  Pencil,
  Store,
} from 'lucide-react';
import { Product, CartItem } from '../types/marketplace';
import { ProductCard } from '../components/ProductCard';
import { ProductReviews } from '../components/ProductReviews';
import { authApi, AuthUser, secureFetch } from '../services/authApi';
import { OptimizedImage } from '../components/OptimizedImage';

interface ProductDetailsPageProps {
  productId: string;
  allProducts: Product[];
  onAddToCart: (product: Product, quantity?: number) => void;
  onBuyNow: (product: Product, quantity?: number) => void;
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
  // Find current product or fallback to first available
  const product = useMemo(() => {
    const found = allProducts.find((p) => p.id === productId);
    return found || allProducts[0];
  }, [productId, allProducts]);

  // Gallery Images List (Strictly uploaded product images only - zero dummy/placeholder fallbacks)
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
      label: uploadedUrls.length === 1 ? 'Product Image' : `Product Image ${idx + 1}`,
      url,
    }));
  }, [product]);

  const [activeImageIndex, setActiveImageIndex] = useState<number>(0);
  const [activeViewMode, setActiveViewMode] = useState<'photo' | '3d-orbit' | 'ar-live' | 'zoom'>('photo');

  // 3D Parallax Tilt state on hover
  const imageContainerRef = useRef<HTMLDivElement>(null);
  const [tilt, setTilt] = useState<{ x: number; y: number; active: boolean }>({ x: 0, y: 0, active: false });
  const [orbitAngle, setOrbitAngle] = useState<number>(0);
  const [isDraggingOrbit, setIsDraggingOrbit] = useState<boolean>(false);
  const [dragStartX, setDragStartX] = useState<number>(0);

  // Zoom lens coordinates
  const [zoomCoords, setZoomCoords] = useState<{ x: number; y: number; show: boolean }>({ x: 0, y: 0, show: false });

  // Variations & Options state
  const isWholesale =
    product.segment === 'wholesale' ||
    String((product as any).vendor_type || '').toLowerCase().includes('wholesal');
  const isImport =
    product.segment === 'import' ||
    String((product as any).vendor_type || '').toLowerCase().includes('import');
  const isWholesaleOrImport = isWholesale || isImport;

  const isOutOfStock =
    !product.inStock ||
    product.status === 'out_of_stock' ||
    (typeof product.stock === 'number' && product.stock <= 0);
  const maxStock = typeof product.stock === 'number' && product.stock > 0 ? product.stock : Infinity;

  const minMoq = isWholesale ? product.moq || 10 : 1;
  const [quantity, setQuantity] = useState<number>(minMoq);
  const [selectedColor, setSelectedColor] = useState<string>('Obsidian Teal');
  const [selectedSize, setSelectedSize] = useState<string>('Standard Executive');
  const [activeTab, setActiveTab] = useState<'details' | 'specs' | 'shipping' | 'escrow' | 'reviews'>('details');

  // Fullscreen modal preview
  const [isFullscreenModalOpen, setIsFullscreenModalOpen] = useState(false);
  const [isWriteReviewOpen, setIsWriteReviewOpen] = useState(false);
  const [newReviewRating, setNewReviewRating] = useState<number>(5);
  const [newReviewComment, setNewReviewComment] = useState<string>('');
  const [newReviewName, setNewReviewName] = useState<string>('');

  // Sticky Bar Visibility on Scroll
  const [showStickyBar, setShowStickyBar] = useState(false);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setActiveImageIndex(0);
    setQuantity(isWholesale ? product.moq || 10 : 1);
  }, [productId, isWholesale, product.moq]);

  const activeGalleryItem = galleryImages[activeImageIndex] || galleryImages[0];

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 550) {
        setShowStickyBar(true);
      } else {
        setShowStickyBar(false);
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const isWishlisted = wishlistIds.includes(product.id);

  // Color Swatches
  const colorOptions = [
    { name: 'Obsidian Teal', hex: '#008080', border: 'border-[#008080]' },
    { name: 'Champagne Gold', hex: '#d97706', border: 'border-amber-600' },
    { name: 'Midnight Slate', hex: '#0f172a', border: 'border-slate-900' },
    { name: 'Pearl Frost', hex: '#f8fafc', border: 'border-slate-300' },
  ];

  // Size Options
  const sizeOptions = [
    { id: 'std', label: 'Standard Tier', note: 'Ready Stock' },
    { id: 'pro', label: 'Industrial Pro', note: '+৳500 Premium' },
    { id: 'bulk', label: 'Commercial Master Pack', note: '10% Tier Discount' },
  ];

  // Current logged in user & role detection
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => {
    try {
      const stored = sessionStorage.getItem('armarket_auth_user');
      return stored ? JSON.parse(stored) : null;
    } catch {
      return null;
    }
  });

  // Verified customer reviews & strict eligibility states
  const [reviews, setReviews] = useState<any[]>([]);
  const [isEligible, setIsEligible] = useState<boolean>(false);
  const [hasReviewed, setHasReviewed] = useState<boolean>(false);
  const [existingReview, setExistingReview] = useState<any | null>(null);
  const [eligibleOrderIds, setEligibleOrderIds] = useState<string[]>([]);
  const [activeOrderId, setActiveOrderId] = useState<string>('');
  const [isSubmittingReview, setIsSubmittingReview] = useState<boolean>(false);

  // Sync authenticated user on mount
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

  // Fetch product reviews from public endpoint
  const fetchProductReviews = async () => {
    try {
      const reviewsRes = await fetch(`/api/reviews?product_id=${productId}`);
      const reviewsData = await reviewsRes.json();
      if (reviewsData.success && Array.isArray(reviewsData.reviews)) {
        setReviews(
          reviewsData.reviews.map((r: any) => ({
            ...r,
            id: r.id,
            rating: r.rating,
            comment: r.comment || '',
            user_name: r.user_name || r.author || 'Verified Customer',
            date: r.created_at
              ? new Date(r.created_at).toLocaleDateString('en-US', {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                })
              : 'Verified Date',
            title: r.rating >= 4 ? 'Verified Purchase Experience' : 'Customer Feedback',
            author: r.user_name || r.author || 'Verified Customer',
            badge: 'Verified Buyer',
            helpful: r.helpful || 0,
            seller_reply: r.seller_reply,
            seller_reply_at: r.seller_reply_at,
            admin_reply: r.admin_reply,
            admin_reply_at: r.admin_reply_at,
            seller_store_name: r.seller_store_name,
            created_at: r.created_at,
          }))
        );
      }
    } catch (err) {
      console.error('Error fetching reviews:', err);
    }
  };

  // Check review eligibility strictly (orders must be delivered or cancelled; sellers strictly blocked)
  const checkReviewEligibility = async () => {
    // 1. Permanent Block: Seller accounts can never view button or submit review
    if (currentUser?.role === 'seller') {
      setIsEligible(false);
      setHasReviewed(false);
      setExistingReview(null);
      setEligibleOrderIds([]);
      setActiveOrderId('');
      return;
    }

    try {
      const eligibilityRes = await secureFetch(`/api/user/reviews/eligibility/${productId}`);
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
        } else {
          setIsEligible(false);
          setHasReviewed(false);
          setExistingReview(null);
          setEligibleOrderIds([]);
          setActiveOrderId('');
        }
      } else {
        setIsEligible(false);
        setHasReviewed(false);
        setExistingReview(null);
        setEligibleOrderIds([]);
        setActiveOrderId('');
      }
    } catch {
      setIsEligible(false);
      setHasReviewed(false);
      setExistingReview(null);
      setEligibleOrderIds([]);
      setActiveOrderId('');
    }
  };

  useEffect(() => {
    fetchProductReviews();
    checkReviewEligibility();
  }, [productId, currentUser?.id, currentUser?.role]);

  // Handle 3D Parallax Mouse Move & Zoom Lens
  const handleMouseMoveTilt = (e: React.MouseEvent<HTMLDivElement>) => {
    if (activeViewMode === 'ar-live') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width - 0.5;
    const y = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: x * 18, y: -y * 18, active: true });

    // Update zoom coordinates
    setZoomCoords({
      x: ((e.clientX - rect.left) / rect.width) * 100,
      y: ((e.clientY - rect.top) / rect.height) * 100,
      show: (activeViewMode as string) === 'zoom',
    });
  };

  const handleMouseLeaveTilt = () => {
    setTilt({ x: 0, y: 0, active: false });
    setZoomCoords({ x: 0, y: 0, show: false });
  };

  // Handle 360 Orbit Drag
  const handleMouseDownOrbit = (e: React.MouseEvent) => {
    if (activeViewMode !== '3d-orbit') return;
    setIsDraggingOrbit(true);
    setDragStartX(e.clientX);
  };

  const handleMouseMoveOrbit = (e: React.MouseEvent) => {
    if (!isDraggingOrbit || activeViewMode !== '3d-orbit') return;
    const delta = e.clientX - dragStartX;
    setOrbitAngle((prev) => prev + delta * 0.5);
    setDragStartX(e.clientX);
  };

  const handleMouseUpOrbit = () => {
    setIsDraggingOrbit(false);
  };

  // Share handler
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

  // Add or Edit Review submission
  const handleAddReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newReviewComment.trim()) {
      onShowToast('Please write a review comment.');
      return;
    }

    // Permanent block for sellers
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
        // Refresh eligibility and product reviews
        checkReviewEligibility();
        fetchProductReviews();
      } else {
        onShowToast(data.error || 'Failed to submit review.');
      }
    } catch (err) {
      console.error('Error submitting review:', err);
      onShowToast('Network error while submitting review.');
    } finally {
      setIsSubmittingReview(false);
    }
  };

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

  // Calculate Advance Amount (20% for Wholesale/Import)
  const unitPrice = product.price;
  const totalPrice = unitPrice * quantity;
  const advancePercent = isWholesaleOrImport ? 20 : 0;
  const advanceAmount = Math.round((totalPrice * advancePercent) / 100);
  const dueAmount = totalPrice - advanceAmount;

  // Related products
  const relatedProducts = useMemo(() => {
    return allProducts
      .filter((p) => p.id !== product.id && (p.category === product.category || p.segment === product.segment))
      .slice(0, 4);
  }, [allProducts, product]);

  return (
    <div className="min-h-screen bg-[#F8FAFA] text-slate-900 pb-20 selection:bg-[#008080]/20 selection:text-[#008080]">
      {/* Luxury Ambient Top Glow Banner */}
      <div className="relative bg-gradient-to-b from-slate-900 via-slate-950 to-[#F8FAFA] text-white pt-6 pb-28 px-4 overflow-hidden">
        {/* Abstract Background Accent Lines */}
        <div className="absolute inset-0 opacity-20 pointer-events-none bg-[radial-gradient(#008080_1px,transparent_1px)] [background-size:24px_24px]" />
        <div className="absolute top-0 right-1/4 w-96 h-96 bg-[#008080]/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute top-10 left-1/4 w-80 h-80 bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-[1440px] mx-auto relative z-10">
          {/* Breadcrumb Navigation */}
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mb-4">
            <button
              type="button"
              onClick={() => onNavigatePage('home', '/')}
              className="hover:text-white transition-colors cursor-pointer"
            >
              Home
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
            <button
              type="button"
              onClick={() => onNavigatePage(product.segment, `/${product.segment}`)}
              className="capitalize hover:text-white transition-colors cursor-pointer"
            >
              {product.segment} Marketplace
            </button>
            <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
            <span className="text-slate-300 font-medium truncate max-w-xs">{product.category}</span>
            <ChevronRight className="w-3.5 h-3.5 text-slate-600" />
            <span className="text-[#008080] font-semibold truncate max-w-xs">{product.title}</span>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/15 text-xs font-bold text-teal-300 mb-2">
                <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                <span>Bespoke Product Experience · {product.seller.badge}</span>
              </div>
              <h1 className="text-2xl sm:text-3xl md:text-4xl font-extrabold font-display text-white tracking-tight leading-tight">
                {product.title}
              </h1>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleShare}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold backdrop-blur-md border border-white/15 transition-all cursor-pointer active:scale-95"
              >
                <Share2 className="w-4 h-4" />
                <span>Share</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleWishlist(product)}
                className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold backdrop-blur-md border transition-all cursor-pointer active:scale-95 ${
                  isWishlisted
                    ? 'bg-rose-500 text-white border-rose-400 shadow-md'
                    : 'bg-white/10 hover:bg-white/20 text-white border-white/15'
                }`}
              >
                <Heart className={`w-4 h-4 ${isWishlisted ? 'fill-white' : ''}`} />
                <span>{isWishlisted ? 'Wishlisted' : 'Save'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Main Container Overlapping Hero */}
      <div className="max-w-[1440px] mx-auto px-4 -mt-16 relative z-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* ========================================================================= */}
          {/* LEFT COLUMN: 3D / AR / INTERACTIVE MULTI-ANGLE MEDIA CANVAS (7 Cols)      */}
          {/* ========================================================================= */}
          <div className="lg:col-span-7 space-y-5">
            {/* Primary Showcase Card */}
            <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xl overflow-hidden relative group">
              {/* Interactive View Mode Controls Bar */}
              <div className="p-3.5 bg-slate-50/90 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 p-1 bg-slate-200/70 rounded-xl">
                  {[
                    { id: 'photo', label: 'Photo View', icon: Camera },
                    { id: '3d-orbit', label: '3D Orbit Tilt', icon: RotateCw },
                    { id: 'ar-live', label: 'Live AR Mode', icon: Compass },
                    { id: 'zoom', label: 'Magnifier Lens', icon: ZoomIn },
                  ].map((mode) => {
                    const IconComp = mode.icon;
                    const isActive = activeViewMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() => setActiveViewMode(mode.id as any)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all cursor-pointer ${
                          isActive
                            ? 'bg-[#008080] text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                        }`}
                      >
                        <IconComp className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">{mode.label}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setIsFullscreenModalOpen(true)}
                    className="p-2 rounded-xl text-slate-500 hover:text-[#008080] hover:bg-teal-50 transition-colors cursor-pointer"
                    title="Fullscreen Immersion"
                  >
                    <Maximize2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Main Interactive Canvas Container */}
              <div
                ref={imageContainerRef}
                onMouseMove={handleMouseMoveTilt}
                onMouseLeave={handleMouseLeaveTilt}
                onMouseDown={handleMouseDownOrbit}
                onMouseMoveCapture={handleMouseMoveOrbit}
                onMouseUp={handleMouseUpOrbit}
                className={`relative aspect-[4/3] sm:aspect-[16/11] bg-white flex items-center justify-center overflow-hidden select-none ${
                  activeViewMode === '3d-orbit'
                    ? 'cursor-grab active:cursor-grabbing'
                    : activeViewMode === 'zoom'
                    ? 'cursor-crosshair'
                    : 'cursor-default'
                }`}
                style={{
                  perspective: '1200px',
                }}
              >
                {/* Main Product Image with Tilt / Orbit Transformation */}
                <div
                  className="relative z-10 w-[85%] h-[85%] flex items-center justify-center transition-transform duration-200 ease-out"
                  style={{
                    transform:
                      activeViewMode === '3d-orbit'
                        ? `rotateY(${orbitAngle + tilt.x * 2}deg) rotateX(${tilt.y * 2}deg) scale(1.05)`
                        : tilt.active
                        ? `rotateY(${tilt.x}deg) rotateX(${tilt.y}deg) scale(1.03)`
                        : 'rotateY(0deg) rotateX(0deg) scale(1)',
                    transformStyle: 'preserve-3d',
                  }}
                >
                  {activeGalleryItem?.url ? (
                    <OptimizedImage
                      src={activeGalleryItem.url}
                      alt={product.title}
                      priority
                      sizes="(max-width: 1024px) 100vw, 50vw"
                      className="max-w-full max-h-full object-contain filter drop-shadow-[0_20px_35px_rgba(0,128,128,0.18)] transition-all duration-300"
                    />
                  ) : (
                    <div className="flex flex-col items-center justify-center text-slate-400 gap-2">
                      <Package className="w-12 h-12" />
                      <span className="text-xs font-semibold">No product image uploaded</span>
                    </div>
                  )}
                </div>

                {/* Zoom Magnifier Lens Window */}
                {activeViewMode === 'zoom' && zoomCoords.show && activeGalleryItem?.url && (
                  <div
                    className="absolute z-30 w-48 h-48 rounded-2xl border-2 border-[#008080] shadow-2xl overflow-hidden pointer-events-none bg-white"
                    style={{
                      left: `calc(${zoomCoords.x}% - 96px)`,
                      top: `calc(${zoomCoords.y}% - 96px)`,
                      backgroundImage: `url(${activeGalleryItem.url})`,
                      backgroundPosition: `${zoomCoords.x}% ${zoomCoords.y}%`,
                      backgroundSize: '350%',
                    }}
                  />
                )}

                {/* AR Mode Overlay HUD */}
                {activeViewMode === 'ar-live' && (
                  <div className="absolute inset-0 z-20 bg-slate-950/40 backdrop-blur-2xs flex flex-col items-center justify-between p-6 text-white pointer-events-none animate-in fade-in">
                    <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/60 border border-teal-400/50 text-xs font-mono font-bold text-teal-300">
                      <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                      <span>AR Spatial Tracking Active · Scale 1:1</span>
                    </div>

                    <div className="w-64 h-64 border border-teal-400/40 rounded-3xl relative flex items-center justify-center">
                      <div className="absolute -top-1 -left-1 w-4 h-4 border-t-2 border-l-2 border-teal-400" />
                      <div className="absolute -top-1 -right-1 w-4 h-4 border-t-2 border-r-2 border-teal-400" />
                      <div className="absolute -bottom-1 -left-1 w-4 h-4 border-b-2 border-l-2 border-teal-400" />
                      <div className="absolute -bottom-1 -right-1 w-4 h-4 border-b-2 border-r-2 border-teal-400" />
                      <p className="text-[11px] text-teal-200 font-bold bg-black/70 px-3 py-1 rounded-full">
                        Drag mouse to rotate in 3D Space
                      </p>
                    </div>

                    <p className="text-xs text-slate-200 text-center font-medium bg-black/60 px-4 py-1.5 rounded-xl border border-white/10">
                      📱 Point mobile camera to place this item directly in your room or showroom
                    </p>
                  </div>
                )}

                {/* Bottom Left Angle Label Pill */}
                {activeGalleryItem?.label && (
                  <div className="absolute bottom-3 left-3 z-20 px-3 py-1.5 rounded-xl bg-white/90 backdrop-blur-md border border-slate-200 text-[11px] font-bold text-slate-700 shadow-sm flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-[#008080]" />
                    <span>{activeGalleryItem.label}</span>
                  </div>
                )}

                {/* Bottom Right Interactive Hint */}
                <div className="absolute bottom-3 right-3 z-20 px-3 py-1.5 rounded-xl bg-white/90 backdrop-blur-md border border-slate-200 text-[10px] font-bold text-slate-500 shadow-sm hidden sm:flex items-center gap-1.5">
                  <Compass className="w-3.5 h-3.5 text-[#008080]" />
                  <span>Interactive Parallax Active</span>
                </div>
              </div>
            </div>

            {/* ========================================================================= */}
            {/* LUXURY HEXAGONAL & CIRCULAR GALLERY THUMBNAIL STRIP                      */}
            {/* ========================================================================= */}
            {galleryImages.length > 0 && (
              <div className="bg-white rounded-2xl border border-slate-200/90 p-4 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-xs font-extrabold text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-[#008080]" />
                    <span>
                      Multi-Angle Studio Gallery ({galleryImages.length}{' '}
                      {galleryImages.length === 1 ? 'Image' : 'Images'})
                    </span>
                  </span>
                  <span className="text-[11px] font-bold text-[#008080]">
                    {Math.min(activeImageIndex + 1, galleryImages.length)} of {galleryImages.length}
                  </span>
                </div>

                {/* Unique Hexagonal / Geometric Thumbnail Strip */}
                <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-thin">
                  {galleryImages.map((img, idx) => {
                    const isSelected = (galleryImages[activeImageIndex] ? activeImageIndex : 0) === idx;
                    return (
                      <button
                        key={img.id}
                        type="button"
                        onClick={() => setActiveImageIndex(idx)}
                        className={`relative group shrink-0 w-16 sm:w-20 h-16 sm:h-20 rounded-2xl p-1 transition-all duration-300 cursor-pointer ${
                          isSelected
                            ? 'bg-gradient-to-tr from-[#008080] via-teal-400 to-amber-500 scale-105 shadow-md ring-2 ring-[#008080]/30'
                            : 'bg-slate-100 hover:bg-slate-200/80 hover:scale-102'
                        }`}
                      >
                        {/* Inner image wrapper */}
                        <div className="w-full h-full rounded-xl bg-white overflow-hidden flex items-center justify-center p-1 relative">
                          <OptimizedImage
                            src={img.url}
                            alt={img.label}
                            sizes="80px"
                            className="w-full h-full object-contain transition-transform duration-300 group-hover:scale-110"
                          />
                          {isSelected && (
                            <div className="absolute inset-0 bg-[#008080]/10 flex items-center justify-center">
                              <span className="w-2 h-2 rounded-full bg-[#008080]" />
                            </div>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Guaranteed Escrow & Logistics Highlight Badges */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <div className="p-3.5 rounded-2xl bg-white border border-slate-200 shadow-2xs flex items-center gap-3">
                <div className="p-2 rounded-xl bg-teal-50 text-[#008080] border border-teal-100 shrink-0">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-extrabold text-slate-900 text-xs">Multi-Vendor Escrow</h4>
                  <p className="text-[11px] text-slate-500">Funds locked until delivery</p>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-white border border-slate-200 shadow-2xs flex items-center gap-3">
                <div className="p-2 rounded-xl bg-amber-50 text-amber-700 border border-amber-100 shrink-0">
                  <Truck className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-extrabold text-slate-900 text-xs">64 District Delivery</h4>
                  <p className="text-[11px] text-slate-500">Cumulative weight rates</p>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-white border border-slate-200 shadow-2xs flex items-center gap-3">
                <div className="p-2 rounded-xl bg-indigo-50 text-indigo-700 border border-indigo-100 shrink-0">
                  <Award className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="font-extrabold text-slate-900 text-xs">Verified Authenticity</h4>
                  <p className="text-[11px] text-slate-500">100% genuine guaranteed</p>
                </div>
              </div>
            </div>
          </div>

          {/* ========================================================================= */}
          {/* RIGHT COLUMN: DYNAMIC STICKY BUY PANEL & CONTROLS (5 Cols)                */}
          {/* ========================================================================= */}
          <div className="lg:col-span-5 space-y-6 sticky top-5">
            <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xl p-5 sm:p-7 space-y-6">
              {/* Top Seller & Segment Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-full bg-teal-50 text-[#008080] border border-teal-200 flex items-center justify-center font-bold text-xs">
                    {product.seller.name.charAt(0)}
                  </div>
                  <div>
                    <span className="block text-xs font-extrabold text-slate-900 leading-none">
                      {product.seller.name}
                    </span>
                    <span className="text-[10px] text-[#008080] font-bold flex items-center gap-1 mt-0.5">
                      <ShieldCheck className="w-3 h-3 text-[#008080]" />
                      <span>{product.seller.badge}</span>
                    </span>
                  </div>
                </div>

                {/* Segment Tag */}
                {isWholesale && (
                  <span className="px-2.5 py-1 rounded-lg text-[11px] font-black uppercase tracking-wider bg-amber-100 text-amber-900 border border-amber-300 flex items-center gap-1">
                    <Boxes className="w-3.5 h-3.5 text-amber-700" />
                    <span>Wholesale B2B · MOQ {product.moq || 10}</span>
                  </span>
                )}
                {isImport && (
                  <span className="px-2.5 py-1 rounded-lg text-[11px] font-black uppercase tracking-wider bg-teal-100 text-teal-900 border border-teal-300 flex items-center gap-1">
                    <Globe className="w-3.5 h-3.5 text-[#008080]" />
                    <span>Import · {product.originCountry || 'Global Direct'}</span>
                  </span>
                )}
                {!isWholesale && !isImport && (
                  <span className={`px-2.5 py-1 rounded-lg text-[11px] font-black uppercase tracking-wider border ${
                    isOutOfStock
                      ? 'bg-rose-100 text-rose-900 border-rose-300'
                      : 'bg-emerald-100 text-emerald-900 border-emerald-300'
                  }`}>
                    {isOutOfStock ? 'Retail · Out of Stock' : 'Retail · In Stock'}
                  </span>
                )}
              </div>

              {/* Price Row & Tier Highlights */}
              <div className="space-y-2">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="flex items-baseline gap-2">
                    <span className="text-3xl sm:text-4xl font-black text-[#008080] font-display tabular-nums">
                      ৳{product.price.toLocaleString()}
                    </span>
                    {product.originalPrice && product.originalPrice > product.price && (
                      <span className="text-base text-slate-400 line-through tabular-nums font-medium">
                        ৳{product.originalPrice.toLocaleString()}
                      </span>
                    )}
                  </div>

                  {product.originalPrice && product.originalPrice > product.price && (
                    <span className="px-2.5 py-1 rounded-lg text-xs font-extrabold bg-rose-50 text-rose-600 border border-rose-200">
                      Save ৳{(product.originalPrice - product.price).toLocaleString()}
                    </span>
                  )}
                </div>

                {/* Wholesale Volume Pricing Tiers */}
                {isWholesale && (
                  <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-2xl space-y-1.5 text-xs">
                    <div className="flex justify-between font-bold text-amber-950">
                      <span>Volume MOQ Tier (10–49 Units):</span>
                      <span>৳{product.price.toLocaleString()} / unit</span>
                    </div>
                    <div className="flex justify-between text-[11px] text-amber-900">
                      <span>Tier 2 Bulk (50–199 Units):</span>
                      <span className="font-bold text-emerald-700">৳{Math.round(product.price * 0.92).toLocaleString()} (-8%)</span>
                    </div>
                    <div className="flex justify-between text-[11px] text-amber-900">
                      <span>Container Freight (200+ Units):</span>
                      <span className="font-bold text-emerald-700">৳{Math.round(product.price * 0.85).toLocaleString()} (-15%)</span>
                    </div>
                  </div>
                )}

                {/* Import Duty Free Highlight */}
                {isImport && (
                  <div className="p-3 bg-teal-50/70 border border-teal-200 rounded-2xl flex items-center justify-between text-xs text-teal-900 font-bold">
                    <span className="flex items-center gap-1.5">
                      <Globe className="w-4 h-4 text-[#008080]" />
                      <span>Customs Cleared & Port Duty Included</span>
                    </span>
                    <span className="text-[11px] text-teal-700">4-7 Days Air Freight</span>
                  </div>
                )}
              </div>

              {/* Star Rating & Fast Specs */}
              <div className="flex items-center justify-between gap-2 py-3 border-y border-slate-100 text-xs">
                <div className="flex items-center gap-1.5">
                  <div className="flex items-center text-amber-400">
                    {[...Array(5)].map((_, i) => (
                      <Star key={i} className="w-4 h-4 fill-amber-400 text-amber-400" />
                    ))}
                  </div>
                  <span className="font-black text-slate-900 tabular-nums">{product.rating}</span>
                  <span className="text-slate-500">({product.reviewsCount || 24} Verified Reviews)</span>
                </div>

                <span className={`font-bold px-2 py-0.5 rounded-md text-[11px] ${
                  isOutOfStock ? 'text-rose-700 bg-rose-50' : 'text-emerald-700 bg-emerald-50'
                }`}>
                  {isOutOfStock ? 'Out of Stock' : 'Ready for Dispatch'}
                </span>
              </div>

              {/* Color Variation Selection Swatches */}
              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <label className="font-extrabold text-slate-800">Select Finish / Color</label>
                  <span className="text-slate-500 font-semibold">{selectedColor}</span>
                </div>
                <div className="flex items-center gap-2.5">
                  {colorOptions.map((c) => {
                    const isSelected = selectedColor === c.name;
                    return (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => setSelectedColor(c.name)}
                        className={`group relative flex items-center gap-2 px-3 py-1.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                            : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-white/60 shrink-0 shadow-xs"
                          style={{ backgroundColor: c.hex }}
                        />
                        <span>{c.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Specification Tier Selection */}
              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <label className="font-extrabold text-slate-800">Configuration Specification</label>
                  <span className="text-[#008080] font-bold">Guaranteed Spec</span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {sizeOptions.map((s) => {
                    const isSelected = selectedSize === s.label;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => setSelectedSize(s.label)}
                        className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'bg-teal-50/80 border-[#008080] text-[#008080] ring-1 ring-[#008080]/30 font-bold shadow-2xs'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50 font-medium'
                        }`}
                      >
                        <p className="text-xs font-bold truncate">{s.label}</p>
                        <p className="text-[10px] text-slate-500 mt-0.5 truncate">{s.note}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Quantity Stepper & MOQ Enforcement */}
              <div className="flex items-center justify-between gap-4 p-3.5 bg-slate-50 rounded-2xl border border-slate-200">
                <div>
                  <span className="block text-xs font-extrabold text-slate-900">Order Quantity</span>
                  <span className="text-[10px] text-slate-500">
                    {isWholesale ? `Minimum MOQ: ${minMoq} units` : 'Instant Single Unit Dispatch'}
                  </span>
                </div>

                <div className="flex items-center border border-slate-300 rounded-xl bg-white shadow-2xs overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(minMoq, q - 1))}
                    disabled={isOutOfStock || quantity <= minMoq}
                    className="px-3.5 py-2 text-slate-600 hover:bg-slate-100 disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    -
                  </button>
                  <span className="px-4 py-2 text-xs font-black font-mono text-slate-900 tabular-nums">
                    {isOutOfStock ? 0 : quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(maxStock, q + 1))}
                    disabled={isOutOfStock || quantity >= maxStock}
                    className="px-3.5 py-2 text-slate-600 hover:bg-slate-100 disabled:opacity-40 transition-colors cursor-pointer"
                  >
                    +
                  </button>
                </div>
              </div>

              {/* Advance Payment Breakdown Notice for Wholesale/Import */}
              {isWholesaleOrImport && (
                <div className="p-3.5 bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-300 rounded-2xl space-y-1.5 text-xs">
                  <div className="flex items-center justify-between font-extrabold text-amber-950">
                    <span className="flex items-center gap-1.5">
                      <Zap className="w-4 h-4 text-amber-600 fill-current" />
                      <span>Required Escrow Advance (20%):</span>
                    </span>
                    <span className="text-base text-amber-900 font-mono font-black">
                      ৳{advanceAmount.toLocaleString()}
                    </span>
                  </div>
                  <div className="flex justify-between text-[11px] text-amber-800">
                    <span>Remaining Due on Delivery (80%):</span>
                    <span className="font-bold">৳{dueAmount.toLocaleString()}</span>
                  </div>
                </div>
              )}

              {/* Action Buttons: Add to Cart & Buy Now / Pay Advance */}
              <div className="space-y-2.5 pt-2">
                {isOutOfStock ? (
                  <button
                    type="button"
                    disabled
                    className="w-full py-4 px-6 rounded-2xl bg-rose-50 text-rose-700 border border-rose-200 font-extrabold text-sm flex items-center justify-center gap-2 cursor-not-allowed"
                  >
                    <span>Out of Stock · Currently Unavailable</span>
                  </button>
                ) : isWholesaleOrImport ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onBuyNow(product, quantity)}
                      className="w-full py-4 px-6 rounded-2xl bg-gradient-to-r from-amber-600 via-amber-700 to-amber-800 hover:from-amber-700 hover:to-amber-900 text-white font-extrabold text-sm shadow-lg hover:shadow-xl transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98"
                    >
                      <Zap className="w-4 h-4 fill-current text-amber-200" />
                      <span>Pay Advance (৳{advanceAmount.toLocaleString()}) & Confirm Order</span>
                      <ArrowRight className="w-4 h-4 ml-1" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onAddToCart(product, quantity)}
                      className="w-full py-3.5 px-6 rounded-2xl bg-[#008080]/10 hover:bg-[#008080] text-[#008080] hover:text-white border border-[#008080]/30 font-bold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98"
                    >
                      <ShoppingBag className="w-4 h-4" />
                      <span>Add to Cart ({quantity} Units)</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onBuyNow(product, quantity)}
                      className="w-full py-4 px-6 rounded-2xl bg-[#008080] hover:bg-[#006666] text-white font-extrabold text-sm shadow-lg hover:shadow-xl transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98"
                    >
                      <span>Buy Now · Instant Checkout</span>
                      <ArrowRight className="w-4 h-4 ml-1" />
                    </button>

                    <button
                      type="button"
                      onClick={() => onAddToCart(product, quantity)}
                      className="w-full py-3.5 px-6 rounded-2xl bg-[#008080]/10 hover:bg-[#008080] text-[#008080] hover:text-white border border-[#008080]/30 font-bold text-xs transition-all flex items-center justify-center gap-2 cursor-pointer active:scale-98"
                    >
                      <ShoppingBag className="w-4 h-4" />
                      <span>Add to Cart</span>
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* ========================================================================= */}
        {/* EXPANDABLE CATEGORIZED TABS & ACCORDIONS (Description, Specs, Logistics)   */}
        {/* ========================================================================= */}
        <div className="mt-12 bg-white rounded-3xl border border-slate-200/90 shadow-xl overflow-hidden">
          {/* Tab Navigation Header */}
          <div className="flex border-b border-slate-200 bg-slate-50/70 overflow-x-auto">
            {[
              { id: 'details', label: 'Craftsmanship & Description', icon: Sparkles },
              { id: 'specs', label: 'Technical Specifications', icon: Sliders },
              { id: 'shipping', label: '64 Districts Shipping & Delivery', icon: Truck },
              { id: 'escrow', label: 'Escrow Buyer Protection Policy', icon: ShieldCheck },
              { id: 'reviews', label: 'Verified Reviews', icon: Star },
            ].map((tab) => {
              const IconComp = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id as any)}
                  className={`flex items-center gap-2 px-6 py-4 text-xs font-extrabold transition-all cursor-pointer shrink-0 border-b-2 ${
                    isActive
                      ? 'border-[#008080] text-[#008080] bg-white'
                      : 'border-transparent text-slate-500 hover:text-slate-900 hover:bg-slate-100/50'
                  }`}
                >
                  <IconComp className="w-4 h-4" />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Tab Content Body */}
          <div className="p-6 sm:p-8 text-xs sm:text-sm leading-relaxed text-slate-600">
            {activeTab === 'details' && (
              <div className="space-y-4 animate-in fade-in">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 font-display">
                  Architectural Product Story & Key Highlights
                </h3>
                <p>{product.description || 'Crafted with precision engineering and certified materials.'}</p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4">
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <h4 className="font-extrabold text-slate-900 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#008080]" />
                      <span>Commercial Grade Durability</span>
                    </h4>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      Factory tested to withstand high-volume operational cycles with zero degradation.
                    </p>
                  </div>
                  <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                    <h4 className="font-extrabold text-slate-900 flex items-center gap-2">
                      <CheckCircle2 className="w-4 h-4 text-[#008080]" />
                      <span>Direct Sourcing Guarantee</span>
                    </h4>
                    <p className="text-xs text-slate-500 leading-relaxed">
                      No intermediaries. Authentic factory warranty and direct merchant support included.
                    </p>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'specs' && (
              <div className="space-y-4 animate-in fade-in">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 font-display">
                  Verified Technical Attributes
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-3 pt-2">
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">SKU / Identification</span>
                    <span className="font-mono font-bold text-slate-900">{product.id}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">Segment Classification</span>
                    <span className="capitalize font-bold text-[#008080]">{product.segment}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">Net Weight</span>
                    <span className="font-bold text-slate-900">{product.weight_kg || 1.2} KG</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">Country of Origin</span>
                    <span className="font-bold text-slate-900">{product.originCountry || 'Bangladesh'}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">Customs & Port Cost</span>
                    <span className="font-bold text-slate-900">৳{product.bd_import_cost || 0}</span>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">Warranty Coverage</span>
                    <span className="font-bold text-emerald-700">12 Months Official Manufacturer</span>
                  </div>
                </div>
              </div>
            )}
            {activeTab === 'reviews' && (
              <div className="space-y-6 animate-in fade-in">
                <div className="flex items-center justify-between">
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 font-display">
                    Verified Customer Reviews ({reviews.length})
                  </h3>
                  {isEligible && currentUser?.role !== 'seller' && (
                    <button
                      type="button"
                      onClick={handleOpenReviewModal}
                      className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#008080] text-white rounded-xl font-bold text-xs hover:bg-[#006666] transition-colors shadow-xs cursor-pointer"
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
                    </button>
                  )}
                </div>
                
                <ProductReviews reviews={reviews} />
              </div>
            )}

            {activeTab === 'shipping' && (
              <div className="space-y-4 animate-in fade-in">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 font-display">
                  Nationwide Logistics & Delivery Rates
                </h3>
                <p>
                  Our smart logistics engine automatically consolidates multiple items from the same merchant under a single base charge with cumulative weight calculation.
                </p>
                <div className="p-4 rounded-2xl bg-teal-50/60 border border-teal-200 space-y-2 text-xs text-teal-900">
                  <p>• <strong>Dhaka Division:</strong> Base ৳60 (First 1 KG) · ৳20/extra KG · 24-48 Hours</p>
                  <p>• <strong>Chittagong & Sylhet:</strong> Base ৳100 · ৳25/extra KG · 2-3 Days</p>
                  <p>• <strong>Remote & Regional Districts (64 Districts):</strong> Base ৳120-৳130 · ৳30/extra KG</p>
                </div>
              </div>
            )}

            {activeTab === 'escrow' && (
              <div className="space-y-4 animate-in fade-in">
                <h3 className="text-base sm:text-lg font-bold text-slate-900 font-display">
                  Multi-Vendor Escrow & Advance Deposit Security
                </h3>
                <p>
                  To eliminate fraudulent orders and provide bulletproof seller protection, wholesale bulk orders and factory direct imports require a 20% advance deposit.
                </p>
                <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-2 text-xs text-amber-950">
                  <p>1. <strong>Escrow Lock:</strong> Your advance payment is locked in a bank-grade escrow account.</p>
                  <p>2. <strong>Merchant Confirmation:</strong> The manufacturer packs and dispatches the consignment.</p>
                  <p>3. <strong>Doorstep Inspection:</strong> You inspect the package and pay the remaining 80% upon delivery.</p>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* ========================================================================= */}
        {/* CUSTOMER REVIEWS SHOWCASE & WRITE REVIEW MODAL TRIGGER                     */}
        {/* ========================================================================= */}
        <div className="mt-12 bg-white rounded-3xl border border-slate-200/90 shadow-xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div>
              <h3 className="text-xl font-extrabold text-slate-900 font-display">
                Verified Customer Reviews & Feedback
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Real feedback from verified enterprise and retail clients in Bangladesh
              </p>
            </div>

            {isEligible && currentUser?.role !== 'seller' && (
              <button
                type="button"
                onClick={handleOpenReviewModal}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold shadow-sm transition-all cursor-pointer"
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
              </button>
            )}
          </div>

          {/* Reviews Grid */}
          {reviews.length === 0 ? (
            <div className="p-8 text-center bg-slate-50/70 rounded-2xl border border-dashed border-slate-200">
              <MessageSquare className="w-8 h-8 text-slate-300 mx-auto mb-2" />
              <p className="text-sm font-bold text-slate-700">No customer reviews yet</p>
              <p className="text-xs text-slate-500 mt-1">
                Reviews from customers who have ordered and received this product will appear here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {reviews.map((rev) => (
                <div
                  key={rev.id}
                  className="p-5 rounded-2xl bg-slate-50/70 border border-slate-200 flex flex-col justify-between space-y-3 shadow-2xs"
                >
                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center text-amber-400">
                        {[...Array(5)].map((_, i) => (
                          <Star
                            key={i}
                            className={`w-3.5 h-3.5 ${
                              i < rev.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-200'
                            }`}
                          />
                        ))}
                      </div>
                      <span className="text-[10px] text-slate-400">{rev.date}</span>
                    </div>

                    <h4 className="text-xs font-extrabold text-slate-900 mb-1">{rev.title}</h4>
                    <p className="text-xs text-slate-600 leading-relaxed line-clamp-4">{rev.comment}</p>
                  </div>

                  <div className="pt-2 border-t border-slate-200/80 flex items-center justify-between text-[11px]">
                    <div>
                      <p className="font-bold text-slate-800">{rev.author}</p>
                      <p className="text-[10px] text-[#008080] font-semibold">{rev.badge}</p>
                    </div>
                    <div className="flex items-center gap-1 text-slate-400 text-[10px]">
                      <ThumbsUp className="w-3 h-3" />
                      <span>{rev.helpful}</span>
                    </div>
                  </div>

                  {/* Nested Replies Thread Section (Seller & Admin) */}
                  {(rev.seller_reply || rev.admin_reply) && (
                    <div className="mt-2 space-y-2 pt-2 border-t border-slate-200 text-xs w-full">
                      {rev.seller_reply && (
                        <div className="bg-teal-50/80 border border-teal-100 rounded-xl p-3 flex items-start gap-2.5">
                          <Store className="w-4 h-4 text-[#008080] shrink-0 mt-0.5" />
                          <div className="flex-1">
                            <div className="flex items-center justify-between flex-wrap gap-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold text-[#008080] text-[11px]">
                                  Seller Response ({rev.seller_store_name || rev.seller_name || 'Store'})
                                </span>
                                <span className="bg-teal-100 text-teal-800 text-[9px] font-semibold px-2 py-0.5 rounded-full flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3 text-[#008080]" />
                                  Verified Store Badge
                                </span>
                              </div>
                              {rev.seller_reply_at && (
                                <span className="text-[10px] text-teal-700 font-medium">
                                  {new Date(rev.seller_reply_at).toLocaleDateString()}
                                </span>
                              )}
                            </div>
                            <p className="text-slate-700 mt-1 text-xs leading-relaxed">{rev.seller_reply}</p>
                          </div>
                        </div>
                      )}

                      {rev.admin_reply && (
                        <div className="bg-indigo-50/80 border border-indigo-100 rounded-xl p-3 flex items-start gap-2.5">
                          <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                          <div className="flex-1">
                            <div className="flex items-center justify-between flex-wrap gap-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold text-indigo-700 text-[11px]">
                                  Official AR Market Platform Reply
                                </span>
                                <span className="bg-indigo-100 text-indigo-800 text-[9px] font-semibold px-2 py-0.5 rounded-full flex items-center gap-1">
                                  <CheckCircle2 className="w-3 h-3 text-indigo-600" />
                                  Official Platform Badge
                                </span>
                              </div>
                              {rev.admin_reply_at && (
                                <span className="text-[10px] text-indigo-600 font-medium">
                                  {new Date(rev.admin_reply_at).toLocaleDateString()}
                                </span>
                              )}
                            </div>
                            <p className="text-slate-700 mt-1 text-xs leading-relaxed">{rev.admin_reply}</p>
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

        {/* ========================================================================= */}
        {/* WRITE / EDIT REVIEW MODAL (STRICT CUSTOMER ONLY - PERMANENT SELLER BLOCK) */}
        {/* ========================================================================= */}
        {isWriteReviewOpen && isEligible && currentUser?.role !== 'seller' && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
            <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl border border-slate-100 overflow-hidden">
              <div className="px-6 py-4 bg-gradient-to-r from-teal-900 via-[#008080] to-teal-800 text-white flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold flex items-center gap-2">
                    {hasReviewed ? (
                      <>
                        <Pencil className="w-4 h-4 text-teal-200" />
                        <span>Edit Your Verified Review</span>
                      </>
                    ) : (
                      <>
                        <MessageSquare className="w-4 h-4 text-teal-200" />
                        <span>Write a Customer Review</span>
                      </>
                    )}
                  </h3>
                  <p className="text-xs text-teal-100/90 mt-0.5">
                    Order #{activeOrderId || eligibleOrderIds[0] || ''} · Verified Purchase
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsWriteReviewOpen(false)}
                  className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleAddReview} className="p-6 space-y-5">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                    Overall Rating
                  </label>
                  <div className="flex items-center gap-1.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        key={star}
                        type="button"
                        onClick={() => setNewReviewRating(star)}
                        className="p-1 hover:scale-110 transition-transform cursor-pointer focus:outline-none"
                      >
                        <Star
                          className={`w-6 h-6 ${
                            star <= newReviewRating
                              ? 'fill-amber-400 text-amber-400'
                              : 'text-slate-300'
                          }`}
                        />
                      </button>
                    ))}
                    <span className="text-xs font-semibold text-slate-600 ml-2">
                      {newReviewRating === 5
                        ? '5/5 Excellent'
                        : newReviewRating === 4
                        ? '4/5 Very Good'
                        : newReviewRating === 3
                        ? '3/5 Average'
                        : newReviewRating === 2
                        ? '2/5 Disappointing'
                        : '1/5 Poor'}
                    </span>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-2">
                    Your Review & Experience
                  </label>
                  <textarea
                    rows={4}
                    className="w-full p-3.5 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#008080] focus:border-transparent transition-all placeholder:text-slate-400"
                    placeholder="Describe product quality, delivery speed, and your experience with this item..."
                    value={newReviewComment}
                    onChange={(e) => setNewReviewComment(e.target.value)}
                    required
                  />
                </div>

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => setIsWriteReviewOpen(false)}
                    className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmittingReview}
                    className="px-5 py-2.5 rounded-xl bg-[#008080] hover:bg-[#006666] disabled:opacity-50 text-white text-xs font-bold shadow-md transition-all cursor-pointer inline-flex items-center gap-1.5"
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
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ========================================================================= */}
        {/* RELATED & RECOMMENDED PRODUCTS CAROUSEL                                    */}
        {/* ========================================================================= */}
        <div className="mt-12 space-y-5">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-[#008080] uppercase tracking-wider">Curated Discovery</span>
              <h3 className="text-xl font-extrabold text-slate-900 font-display">
                Related Products in {product.category}
              </h3>
            </div>

            <button
              type="button"
              onClick={() => onNavigatePage(product.segment, `/${product.segment}`)}
              className="text-xs font-bold text-[#008080] hover:underline flex items-center gap-1"
            >
              <span>Explore All {product.category}</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5 sm:gap-4 md:gap-5">
            {relatedProducts.map((rel) => (
              <ProductCard
                key={rel.id}
                product={rel}
                onAddToCart={(p) => onAddToCart(p)}
                onBuyNow={(p) => onBuyNow(p)}
                onToggleWishlist={(p) => onToggleWishlist(p)}
                isWishlisted={wishlistIds.includes(rel.id)}
                onQuickView={(p) => onNavigatePage('product-detail', `/product/${p.id}`)}
                layout="grid"
              />
            ))}
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* FLOATING STICKY BUY BAR (APPEARS ON SCROLL)                               */}
      {/* ========================================================================= */}
      {showStickyBar && (
        <div className="fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-2xl p-3 sm:p-4 animate-in slide-in-from-bottom duration-300">
          <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <OptimizedImage
                src={
                  product.image ||
                  'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=200&auto=format&fit=crop&q=80'
                }
                alt={product.title}
                sizes="48px"
                className="w-12 h-12 rounded-xl object-contain bg-slate-100 border border-slate-200 shrink-0"
              />
              <div className="min-w-0 hidden sm:block">
                <h4 className="text-xs font-extrabold text-slate-900 truncate max-w-xs">{product.title}</h4>
                <p className="text-[11px] text-slate-500 font-medium truncate">
                  {selectedColor} · {selectedSize} · {quantity} Unit(s)
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="text-right">
                <span className="block text-base sm:text-xl font-black text-[#008080] font-display tabular-nums">
                  ৳{totalPrice.toLocaleString()}
                </span>
                {isWholesaleOrImport && (
                  <span className="text-[10px] text-amber-800 font-bold">
                    Advance: ৳{advanceAmount.toLocaleString()} (20%)
                  </span>
                )}
              </div>

              {isWholesaleOrImport ? (
                <button
                  type="button"
                  onClick={() => onBuyNow(product, quantity)}
                  className="px-5 sm:px-6 py-2.5 rounded-xl bg-gradient-to-r from-amber-600 to-amber-700 text-white font-extrabold text-xs shadow-md hover:from-amber-700 hover:to-amber-800 transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
                >
                  <Zap className="w-3.5 h-3.5 fill-current" />
                  <span>Pay Advance</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onBuyNow(product, quantity)}
                  className="px-5 sm:px-6 py-2.5 rounded-xl bg-[#008080] text-white font-extrabold text-xs shadow-md hover:bg-[#006666] transition-all cursor-pointer flex items-center gap-1.5 active:scale-95"
                >
                  <span>Buy Now</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* FULLSCREEN IMMERSION MODAL                                                */}
      {/* ========================================================================= */}
      {isFullscreenModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex flex-col items-center justify-center p-4 animate-in fade-in">
          <button
            type="button"
            onClick={() => setIsFullscreenModalOpen(false)}
            className="absolute top-4 right-4 p-3 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
          >
            <X className="w-6 h-6" />
          </button>
          {activeGalleryItem?.url && (
            <OptimizedImage
              src={activeGalleryItem.url}
              alt={product.title}
              sizes="90vw"
              className="max-w-[90vw] max-h-[85vh] object-contain filter drop-shadow-2xl"
            />
          )}
          <p className="text-white text-xs font-bold mt-4 bg-white/10 px-4 py-1.5 rounded-full">
            {activeGalleryItem?.label || product.title} · Press ESC or Close to Exit
          </p>
        </div>
      )}

      {/* ========================================================================= */}
      {/* WRITE A REVIEW MODAL                                                      */}
      {/* ========================================================================= */}
      {isWriteReviewOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in">
          <div className="bg-white w-full max-w-lg rounded-3xl shadow-2xl border border-slate-200 overflow-hidden p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 className="text-base font-extrabold text-slate-900">Write a Verified Customer Review</h3>
              <button
                type="button"
                onClick={() => setIsWriteReviewOpen(false)}
                className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddReview} className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Your Full Name</label>
                <input
                  type="text"
                  value={newReviewName}
                  onChange={(e) => setNewReviewName(e.target.value)}
                  placeholder="e.g. Asif Mahmud"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:outline-none focus:border-[#008080]"
                  required
                />
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Rating Score</label>
                <div className="flex items-center gap-2">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onClick={() => setNewReviewRating(star)}
                      className="p-1 cursor-pointer"
                    >
                      <Star
                        className={`w-6 h-6 ${
                          star <= newReviewRating
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-slate-200'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">Your Review & Feedback</label>
                <textarea
                  rows={4}
                  value={newReviewComment}
                  onChange={(e) => setNewReviewComment(e.target.value)}
                  placeholder="Share details about the product build quality, delivery speed, and overall satisfaction..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-xs font-semibold focus:outline-none focus:border-[#008080]"
                  required
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsWriteReviewOpen(false)}
                  className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-bold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl bg-[#008080] hover:bg-[#006666] text-white font-extrabold shadow-sm cursor-pointer"
                >
                  Submit Verified Review
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
