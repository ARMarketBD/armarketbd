import React, { useState, useEffect, useMemo } from 'react';
import { Navbar } from './components/Navbar';
import { Footer } from './components/Footer';

// Pages
import { HomePage } from './pages/HomePage';
import { ShopPage } from './pages/ShopPage';
import { RetailPage } from './pages/RetailPage';
import { WholesalePage } from './pages/WholesalePage';
import { ImportPage } from './pages/ImportPage';
import { SellersPage } from './pages/SellersPage';
import { AboutPage } from './pages/AboutPage';
import { ContactPage } from './pages/ContactPage';
import { FooterInfoPage } from './pages/FooterInfoPage';
import { MarketFeedPage } from './pages/MarketFeedPage';
import { MarketFeedSearchPage } from './pages/MarketFeedSearchPage';
import { AuthPage } from './pages/AuthPage';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { isProtectedSuperAdminSubject } from './utils/rbacCatalog';
import { CustomerDashboardPage } from './pages/CustomerDashboardPage';
import { SellerDashboardPage } from './pages/SellerDashboardPage';
import { BecomeSellerPage } from './pages/BecomeSellerPage';
import { SellerRegisterPage } from './pages/SellerRegisterPage';
import { SpecialOfferPage } from './pages/SpecialOfferPage';
import { CategoriesPage } from './pages/CategoriesPage';
import { BrandsPage } from './pages/BrandsPage';
import { AddProductPage } from './pages/AddProductPage';
import { ProductDetailsPage } from './pages/ProductDetailsPage';
import { CheckoutPage } from './pages/CheckoutPage';
import { OrderTrackingPage } from './pages/OrderTrackingPage';
import { BlogListPage } from './pages/BlogListPage';
import { BlogDetailPage } from './pages/BlogDetailPage';
import { UserProfilePage } from './pages/UserProfilePage';
import { TrendingProductsPage } from './pages/TrendingProductsPage';
import { BestProductsPage } from './pages/BestProductsPage';
import { ProtectedRoute } from './components/ProtectedRoute';

// Drawers & Modals
import { CartDrawer } from './components/CartDrawer';
import { WishlistDrawer } from './components/WishlistDrawer';
import { QuickViewModal } from './components/QuickViewModal';
import { JoinDiscussionModal } from './components/JoinDiscussionModal';
import { AuthModal } from './components/AuthModal';
import { DevMailboxModal } from './components/DevMailboxModal';
import { TaxonomyModal } from './components/TaxonomyModal';
import { AccountBannedModal } from './components/AccountBannedModal';
import { useAuth } from './context/AuthContext';

// Data & Types
import { Product, CartItem, Seller, MarketFeedPost } from './types/marketplace';
import {
  resolveProductAttributes,
  getCartVariantKey,
  getCartItemMatchKey,
} from './utils/productAttributes';
import {
  loadLocalCart,
  saveLocalCart,
  loadLocalWishlist,
  saveLocalWishlist,
  fetchServerCart,
  syncServerCart,
  fetchServerWishlist,
  syncServerWishlist,
} from './services/cartWishlistService';
import { trackAnalyticsEvent } from './services/analyticsApi';
import { useSiteBranding } from './hooks/useSiteBranding';
import { applyFaviconAndSiteIcon, updatePageSeo } from './utils/seo';
import { SobaiAIDrawer } from './components/SobaiAIDrawer';
import { CheckCircle2, X, Mail, Home, ShoppingBag, Heart, ShoppingCart, User, Lock, Store, PhoneCall, MessageCircle, LayoutGrid } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from './components/ui/button';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription, EmptyContent } from './components/ui/empty';

export default function App() {
  // Routing Helper to parse initial path
  const getPageFromPath = (path: string): string => {
    const clean = path.toLowerCase().replace(/^\/+|\/+$/g, '');
    if (clean.startsWith('blog/')) {
      return 'blog-detail';
    }
    if (clean === 'blog') {
      return 'blog';
    }
    if (clean.startsWith('product/') || clean.startsWith('products/')) {
      return 'product-detail';
    }
    if (clean.startsWith('special-offers') || clean.startsWith('campaign')) {
      return 'special-offer-detail';
    }
    if (clean.includes('retailer/products/add-new') || clean.includes('wholesaler/products/add-new') || clean.includes('importer/products/add-new') || clean.includes('seller/products/add-new')) return 'seller-add-product';
    if (clean.includes('register/retailer')) return 'register-retailer';
    if (clean.includes('register/wholesaler')) return 'register-wholesaler';
    if (clean.includes('register/importer')) return 'register-importer';
    if (clean === 'brands' || clean.startsWith('brands/')) return 'brands';
    if (clean.includes('categories')) return 'categories';
    if (clean.includes('trending-products')) return 'trending-products';
    if (clean.includes('best-products')) return 'best-products';
    if (clean.includes('shop')) return 'shop';
    if (clean.includes('retail')) return 'retail';
    if (clean.includes('wholesale')) return 'wholesale';
    if (clean.includes('import')) return 'import';
    if (clean.includes('seller/retailer/dashboard')) return 'seller-retailer-dashboard';
    if (clean.includes('seller/wholesaler/dashboard')) return 'seller-wholesaler-dashboard';
    if (clean.includes('seller/importer/dashboard')) return 'seller-importer-dashboard';
    if (clean.includes('seller-dashboard') || clean.includes('seller/dashboard')) return 'seller-dashboard';
    if (clean.includes('become-a-seller')) return 'become-a-seller';
    if (clean.includes('seller')) return 'sellers';
    if (clean.includes('about')) return 'about';
    if (clean.includes('contact')) return 'contact';
    if (clean.includes('market-feed/search')) return 'market-feed-search';
    if (clean.includes('market-feed') || clean.includes('group')) return 'market-feed';
    if (clean.includes('admin')) return 'admin';
    if (clean.includes('login')) return 'login';
    if (clean.includes('register')) return 'register';
    if (clean.includes('verify')) return 'verify';
    if (clean.includes('checkout')) return 'checkout';
    if (clean.startsWith('track') || clean.includes('order-tracking')) {
      return 'order-tracking';
    }
    if (clean.includes('customer-dashboard')) return 'customer-dashboard';
    if (clean === 'profile' || clean.startsWith('profile/')) {
      return 'user-profile';
    }
    if (clean.includes('account') || clean.includes('my-account')) {
      return 'account';
    }
    if (
      clean === 'privacy-policy' ||
      clean === 'terms-and-conditions' ||
      clean === 'privacy' ||
      clean === 'terms'
    ) {
      return 'footer-page';
    }
    return 'home';
  };

  const [activePage, setActivePage] = useState<string>(() =>
    getPageFromPath(window.location.pathname)
  );
  const [currentPath, setCurrentPath] = useState<string>(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );
 
  // Give every public top-level route a stable, page-specific title and description.
  // Detail pages with database-backed metadata manage their own SEO below.
  useEffect(() => {
    const publicPageSeo: Record<string, { title: string; description: string }> = {
      home: {
        title: 'AR Market BD | Retail, Wholesale & Import Marketplace',
        description: 'Shop retail products, compare wholesale offers, and source imported goods from sellers on AR Market BD.',
      },
      retail: {
        title: 'Shop Retail Products Online | AR Market BD',
        description: 'Discover everyday retail products from marketplace sellers across AR Market BD.',
      },
      wholesale: {
        title: 'Wholesale Products & Bulk Deals | AR Market BD',
        description: 'Find wholesale products, compare bulk prices, and connect with verified suppliers on AR Market BD.',
      },
      import: {
        title: 'Import Products & Sourcing | AR Market BD',
        description: 'Explore imported products and sourcing opportunities from AR Market BD marketplace sellers.',
      },
      sellers: {
        title: 'Find Trusted Sellers & Stores | AR Market BD',
        description: 'Discover approved retailers, wholesalers, and importers on the AR Market BD marketplace.',
      },
      about: {
        title: 'About AR Market BD | Our Marketplace',
        description: 'Learn about AR Market BD, a marketplace connecting retail buyers, wholesale suppliers, and importers.',
      },
      contact: {
        title: 'Contact AR Market BD | Customer Support',
        description: 'Contact AR Market BD for marketplace, order, seller, and customer support enquiries.',
      },
      brands: {
        title: 'Shop Brands | AR Market BD',
        description: 'Explore product brands and discover retail, wholesale, and import offers on AR Market BD.',
      },
      categories: {
        title: 'Shop Product Categories | AR Market BD',
        description: 'Browse AR Market BD product categories and find products from marketplace sellers.',
      },
      'trending-products': {
        title: 'Trending Products | AR Market BD',
        description: 'Explore trending products and discover popular marketplace offers on AR Market BD.',
      },
      'best-products': {
        title: 'Best Products | AR Market BD',
        description: 'Discover popular and top-rated products available from AR Market BD sellers.',
      },
      blog: {
        title: 'Marketplace Guides & Business Insights | AR Market BD Blog',
        description: 'Read marketplace guides, seller tips, business insights, and platform updates from AR Market BD.',
      },
    };
    if (['shop', 'product-detail', 'user-profile', 'blog-detail'].includes(activePage)) return;
    const seo = publicPageSeo[activePage];
    if (seo) {
      updatePageSeo({
        ...seo,
        canonicalPath: currentPath || '/',
        breadcrumbs: [{ name: 'Home', url: '/' }, ...(activePage === 'home' ? [] : [{ name: seo.title.split('|')[0].trim(), url: currentPath || '/' }])],
      });
      return;
    }
    if (activePage === 'footer-page') {
      const pageName = currentPath.toLowerCase().includes('privacy') ? 'Privacy Policy' : 'Terms & Conditions';
      updatePageSeo({
        title: `${pageName} | AR Market BD`,
        description: `${pageName} for AR Market BD marketplace customers and sellers.`,
        canonicalPath: currentPath || '/',
        breadcrumbs: [{ name: 'Home', url: '/' }, { name: pageName, url: currentPath || '/' }],
      });
    }
  }, [activePage, currentPath]);


  const [trackingOrderId, setTrackingOrderId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const urlParams = new URLSearchParams(window.location.search);
      const queryId = urlParams.get('orderId') || urlParams.get('id');
      if (queryId) return decodeURIComponent(queryId);
      const match = window.location.pathname.match(/\/(track|order-tracking)\/(.+)/);
      if (match) return decodeURIComponent(match[2]);
    }
    return '';
  });

  const [selectedProductId, setSelectedProductId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const match = window.location.pathname.match(/\/(product|products)\/(.+)/);
      if (match) return match[2];
    }
    return '';
  });

  const [selectedOfferId, setSelectedOfferId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const match = window.location.pathname.match(/\/(special-offers|campaign)\/(.+)/);
      if (match) return match[2];
    }
    return 'offer-summer-deal';
  });

  const [selectedBlogSlug, setSelectedBlogSlug] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const match = window.location.pathname.match(/^\/blog\/([^/?#]+)/i);
      if (match) return decodeURIComponent(match[1]);
    }
    return '';
  });

  const [selectedProfileId, setSelectedProfileId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      const match = window.location.pathname.match(/^\/profile\/([^/?#]+)/i);
      if (match) return decodeURIComponent(match[1]);
    }
    return '';
  });

  // Search, Category & Brand Filter State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFilterCategory, setSelectedFilterCategory] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return new URLSearchParams(window.location.search).get('category');
  });
  const [selectedFilterBrand, setSelectedFilterBrand] = useState<string>('');

  // 100% Real Database Products List State (Zero mock data fallback)
  const [productsList, setProductsList] = useState<Product[]>([]);

  const fetchDynamicProducts = async (signal?: AbortSignal, attempt = 0): Promise<void> => {
    try {
      const res = await fetch('/api/products/public', { signal });
      if (signal?.aborted) return;
      if (res.ok) {
        const contentType = res.headers?.get?.('content-type') || '';
        if (contentType.includes('text/html')) {
          if (attempt === 0) {
            await new Promise((r) => setTimeout(r, 400));
            if (!signal?.aborted) {
              return fetchDynamicProducts(signal, 1);
            }
          }
          return;
        }
        const data = await res.json();
        if (data.success && Array.isArray(data.products)) {
          // Map database products to frontend Product format
          const mappedDb: Product[] = data.products.map((p: any) => {
            let segment: 'retail' | 'wholesale' | 'import' = 'retail';
            const vType = String(p.vendor_type || '').toLowerCase();
            if (vType.includes('wholesal')) {
              segment = 'wholesale';
            } else if (vType.includes('import')) {
              segment = 'import';
            }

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
              brand: p.brand ? String(p.brand).trim() : undefined,
              segment,
              category: p.category || 'General',
              price: Number(p.price) || 0,
              originalPrice: p.old_price ? Number(p.old_price) : undefined,
              rating: 5.0,
              reviewsCount: 0,
              image: uploadedGallery[0] || '',
              images: uploadedGallery,
              seller: {
                id: p.seller_id,
                name: p.seller_name || 'Verified Merchant',
                badge: p.badge || (segment === 'wholesale' ? 'Verified Wholesaler' : segment === 'import' ? 'Certified Importer' : 'Verified Retailer'),
                verified: false,
                level: p.seller_level || undefined,
                levelLabel: p.seller_level_label || undefined,
                badgeUrl: p.seller_badge_url || undefined,
              },
              moq: p.minimum_order_quantity ? Number(p.minimum_order_quantity) : (p.moq ? Number(p.moq) : (segment === 'wholesale' ? 10 : 1)),
              originCountry: p.origin_country || p.country_source || undefined,
              origin_country: p.origin_country || p.country_source || undefined,
              vendor_type: p.vendor_type || undefined,
              packaging_type: p.packaging_type || undefined,
              unit_weight: p.unit_weight !== undefined && p.unit_weight !== null ? Number(p.unit_weight) : undefined,
              carton_weight: p.carton_weight !== undefined && p.carton_weight !== null ? Number(p.carton_weight) : undefined,
              pieces_per_carton: p.pieces_per_carton !== undefined && p.pieces_per_carton !== null ? Number(p.pieces_per_carton) : undefined,
              unit_cbm: p.unit_cbm !== undefined && p.unit_cbm !== null ? Number(p.unit_cbm) : undefined,
              carton_cbm: p.carton_cbm !== undefined && p.carton_cbm !== null ? Number(p.carton_cbm) : undefined,
              cbm_input_mode: p.cbm_input_mode || undefined,
              dim_length_cm: p.dim_length_cm !== undefined && p.dim_length_cm !== null ? Number(p.dim_length_cm) : undefined,
              dim_width_cm: p.dim_width_cm !== undefined && p.dim_width_cm !== null ? Number(p.dim_width_cm) : undefined,
              dim_height_cm: p.dim_height_cm !== undefined && p.dim_height_cm !== null ? Number(p.dim_height_cm) : undefined,
              minimum_order_quantity: p.minimum_order_quantity !== undefined && p.minimum_order_quantity !== null ? Number(p.minimum_order_quantity) : (p.moq ? Number(p.moq) : undefined),
              minimum_order_unit: p.minimum_order_unit || undefined,
              air_shipping_enabled: Boolean(p.air_shipping_enabled),
              air_calculation_method: p.air_calculation_method || null,
              air_rate_per_kg: p.air_rate_per_kg !== undefined && p.air_rate_per_kg !== null ? Number(p.air_rate_per_kg) : undefined,
              air_rate_per_cbm: p.air_rate_per_cbm !== undefined && p.air_rate_per_cbm !== null ? Number(p.air_rate_per_cbm) : undefined,
              air_fixed_cost: p.air_fixed_cost !== undefined && p.air_fixed_cost !== null ? Number(p.air_fixed_cost) : undefined,
              sea_shipping_enabled: Boolean(p.sea_shipping_enabled),
              sea_calculation_method: p.sea_calculation_method || null,
              sea_rate_per_kg: p.sea_rate_per_kg !== undefined && p.sea_rate_per_kg !== null ? Number(p.sea_rate_per_kg) : undefined,
              sea_rate_per_cbm: p.sea_rate_per_cbm !== undefined && p.sea_rate_per_cbm !== null ? Number(p.sea_rate_per_cbm) : undefined,
              sea_fixed_cost: p.sea_fixed_cost !== undefined && p.sea_fixed_cost !== null ? Number(p.sea_fixed_cost) : undefined,
              shippingTime: segment === 'import' ? '4-7 Business Days (Air Express)' : '1-3 Days (Standard)',
              inStock: numericStock > 0 && normalizedStatus !== 'out_of_stock' && normalizedStatus !== 'draft' && normalizedStatus !== 'archived',
              stock: numericStock,
              status: normalizedStatus,
              isTrending: Boolean(
                p.is_trending ||
                  ['hot', 'bestseller', 'trending'].includes(
                    String(p.badge || '').trim().toLowerCase()
                  )
              ),
              isBestProduct: true,
              isFeatured: Boolean(p.is_featured),
              specialOfferId: p.special_offer_id || undefined,
              description: p.description || '',
              weight_kg: p.weight_kg ? Number(p.weight_kg) : undefined,
              bd_import_cost: p.import_cost_bdt ? Number(p.import_cost_bdt) : undefined,
              ...resolveProductAttributes(p),
            };
          }).filter(
            (p: Product) =>
              p.inStock &&
              (p.stock ?? 0) > 0 &&
              p.status !== 'out_of_stock' &&
              p.status !== 'draft' &&
              p.status !== 'archived'
          );

          if (!signal?.aborted) {
            setProductsList(mappedDb);
          }
        }
      }
    } catch (err: any) {
      if (signal?.aborted || err?.name === 'AbortError') return;
      const isHttpEnv =
        typeof window !== 'undefined' &&
        typeof window.location?.origin === 'string' &&
        window.location.origin.startsWith('http');
      if (isHttpEnv && attempt === 0 && err instanceof TypeError) {
        await new Promise((r) => setTimeout(r, 350));
        if (!signal?.aborted) {
          return fetchDynamicProducts(signal, 1);
        }
        return;
      }
      console.error('Failed to fetch dynamic products:', err);
    }
  };

  useEffect(() => {
    const controller = new AbortController();
    fetchDynamicProducts(controller.signal);
    return () => controller.abort();
  }, [activePage]);

  useEffect(() => {
    const controller = new AbortController();
    const onProductsUpdated = () => {
      fetchDynamicProducts(controller.signal);
    };
    window.addEventListener('products-updated', onProductsUpdated);
    return () => {
      controller.abort();
      window.removeEventListener('products-updated', onProductsUpdated);
    };
  }, []);

  // Cart & Wishlist State (Clean empty default state, loaded strictly from local storage)
  const [cart, setCart] = useState<CartItem[]>(() => loadLocalCart());
  const [wishlistIds, setWishlistIds] = useState<string[]>(() => loadLocalWishlist());

  const { user, isLoading: isAuthLoading, isMailboxOpen, setIsMailboxOpen, devEmails } = useAuth();
  const justSignedOutRef = React.useRef(false);

  // Modals Visibility
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isWishlistOpen, setIsWishlistOpen] = useState(false);
  const [isAuthOpen, setIsAuthOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'signin' | 'register' | 'forgot' | 'reset' | 'verify'>('signin');
  const [authModalToken, setAuthModalToken] = useState<string>('');
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [isDiscussionOpen, setIsDiscussionOpen] = useState(false);
  const [selectedDiscussionPost, setSelectedDiscussionPost] = useState<MarketFeedPost | null>(null);
  const [taxonomyModalType, setTaxonomyModalType] = useState<'categories' | 'brands' | null>(null);
  const [isChatAssistantOpen, setIsChatAssistantOpen] = useState(false);

  // Check URL query parameters for verification or reset tokens
  useEffect(() => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const verifyToken = urlParams.get('verify_token');
      const resetToken = urlParams.get('reset_token');
      if (verifyToken) {
        setAuthModalMode('verify');
        setAuthModalToken(verifyToken);
        setIsAuthOpen(true);
      } else if (resetToken) {
        setAuthModalMode('reset');
        setAuthModalToken(resetToken);
        setIsAuthOpen(true);
      }
    } catch {
      // Ignored
    }
  }, []);

  // Navigate directly to Home Page (/) whenever a user signs out (including from Ban Popup or any protected dashboard)
  useEffect(() => {
    const handleSignedOutNavigation = () => {
      justSignedOutRef.current = true;
      setIsAuthOpen(false);
      setIsCartOpen(false);
      setIsWishlistOpen(false);
      handleNavigatePage('home', '/');
    };
    window.addEventListener('armarket_signed_out', handleSignedOutNavigation);
    return () => {
      window.removeEventListener('armarket_signed_out', handleSignedOutNavigation);
    };
  }, []);

  // Global Auto-Redirect upon Login / Registration success / Session reload
  useEffect(() => {
    if (user) {
      justSignedOutRef.current = false;
      if (user.role === 'seller') {
        // Sellers must strictly land on their Seller Dashboard and never on customer-dashboard
        if (
          activePage === 'login' ||
          activePage === 'register' ||
          activePage === 'verify' ||
          activePage === 'account' ||
          activePage === 'customer-dashboard'
        ) {
          const catKey = (user.business_type || 'Retailer').toLowerCase();
          handleNavigatePage(`seller-${catKey}-dashboard`, `/seller/${catKey}/dashboard`);
        }
      } else if (user.role === 'admin') {
        if (
          activePage === 'login' ||
          activePage === 'register' ||
          activePage === 'verify'
        ) {
          handleNavigatePage('admin', '/admin');
        }
      } else if (user.role === 'buyer') {
        if (
          activePage === 'login' ||
          activePage === 'register' ||
          activePage === 'verify' ||
          activePage === 'account' ||
          activePage.includes('seller-') ||
          activePage === 'seller-dashboard'
        ) {
          handleNavigatePage('customer-dashboard', '/customer-dashboard');
        }
      }
    } else if (!isAuthLoading) {
      if (justSignedOutRef.current) {
        justSignedOutRef.current = false;
        if (activePage !== 'home') {
          handleNavigatePage('home', '/');
        }
        return;
      }
      if (
        activePage === 'customer-dashboard' ||
        activePage === 'account' ||
        activePage.includes('seller-') ||
        activePage === 'seller-dashboard'
      ) {
        handleNavigatePage('login', '/login');
      }
    }
  }, [user, isAuthLoading, activePage]);

  const handleMailboxAction = (type: 'verify' | 'reset', token: string) => {
    setAuthModalMode(type === 'verify' ? 'verify' : 'reset');
    setAuthModalToken(token);
    setIsAuthOpen(true);
  };

  // Shown by <Toaster /> in main.tsx
  const showToast = (msg: string) => {
    toast(msg);
  };

  // Browser Navigation History Handler
  const handleNavigatePage = (pageId: string, urlPath?: string) => {
    setActivePage(pageId);
    if (urlPath) {
      const match = urlPath.match(/\/(special-offers|campaign)\/(.+)/);
      if (match) {
        setSelectedOfferId(match[2]);
      }
      const prodMatch = urlPath.match(/\/(product|products)\/(.+)/);
      if (prodMatch) {
        setSelectedProductId(prodMatch[2]);
      }
      const trackMatch = urlPath.match(/\/(track|order-tracking)\/(.+)/);
      if (trackMatch) {
        setTrackingOrderId(decodeURIComponent(trackMatch[2]));
      }
      const blogMatch = urlPath.match(/^\/blog\/([^/?#]+)/i);
      if (blogMatch) {
        setSelectedBlogSlug(decodeURIComponent(blogMatch[1]));
      }
      const cleanUrlPath = urlPath.split('?')[0];
      if (cleanUrlPath === '/shop') {
        const category = new URL(urlPath, window.location.origin).searchParams.get('category');
        setSelectedFilterCategory(category || null);
      }
      const profileMatch = cleanUrlPath.match(/^\/profile\/([^/?#]+)/i);
      if (profileMatch) {
        setSelectedProfileId(decodeURIComponent(profileMatch[1]));
      } else if (cleanUrlPath === '/profile') {
        setSelectedProfileId('');
      }
    }
    const targetUrl =
      urlPath ||
      (pageId === 'home'
        ? '/'
        : pageId === 'blog'
        ? '/blog'
        : pageId === 'blog-detail'
        ? `/blog/${encodeURIComponent(selectedBlogSlug || '')}`
        : pageId === 'user-profile'
        ? selectedProfileId
          ? `/profile/${encodeURIComponent(selectedProfileId)}`
          : '/profile'
        : pageId === 'categories'
        ? '/categories'
        : pageId === 'brands'
        ? '/brands'
        : pageId === 'trending-products'
        ? '/trending-products'
        : pageId === 'best-products'
        ? '/best-products'
        : pageId === 'shop'
        ? '/shop'
        : pageId === 'retail'
        ? '/retail'
        : pageId === 'wholesale'
        ? '/wholesale'
        : pageId === 'import'
        ? '/import'
        : pageId === 'product-detail'
        ? `/product/${selectedProductId || 'p-1'}`
        : pageId === 'order-tracking'
        ? `/track/${encodeURIComponent(trackingOrderId || '#AR10284759')}`
        : `/${pageId}`);

    try {
      window.history.pushState({ pageId }, '', targetUrl);
    } catch {
      // In constrained iframe environments, pushState is silently handled
    }
    setCurrentPath(targetUrl.split(/[?#]/)[0] || '/');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Listen to popstate (browser back/forward button)
  useEffect(() => {
    const onPopState = () => {
      const path = window.location.pathname;
      const page = getPageFromPath(path);
      const match = path.match(/\/(special-offers|campaign)\/(.+)/);
      if (match) {
        setSelectedOfferId(match[2]);
      }
      const prodMatch = path.match(/\/(product|products)\/(.+)/);
      if (prodMatch) {
        setSelectedProductId(prodMatch[2]);
      }
      const trackMatch = path.match(/\/(track|order-tracking)\/(.+)/);
      if (trackMatch) {
        setTrackingOrderId(decodeURIComponent(trackMatch[2]));
      }
      const blogMatch = path.match(/^\/blog\/([^/?#]+)/i);
      if (blogMatch) {
        setSelectedBlogSlug(decodeURIComponent(blogMatch[1]));
      }
      const profileMatch = path.match(/^\/profile\/([^/?#]+)/i);
      if (profileMatch) {
        setSelectedProfileId(decodeURIComponent(profileMatch[1]));
      } else if (path === '/profile') {
        setSelectedProfileId('');
      }
      setCurrentPath(path || '/');
      setActivePage(page);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (['admin', 'login', 'register', 'verify'].includes(activePage)) return;
    trackAnalyticsEvent({
      event_type: 'page_view',
      page_path: typeof window !== 'undefined' ? window.location.pathname : `/${activePage}`,
    });
    if (activePage === 'checkout') {
      trackAnalyticsEvent({
        event_type: 'checkout_start',
        page_path: '/checkout',
      });
    }
  }, [activePage]);

  const siteBranding = useSiteBranding();
  useEffect(() => {
    applyFaviconAndSiteIcon(siteBranding.faviconUrl);
  }, [siteBranding.faviconUrl]);

  const normalizedCurrentPath = useMemo(() => {
    const clean = (currentPath || '/').split(/[?#]/)[0].replace(/^\/+|\/+$/g, '').toLowerCase();
    return clean ? `/${clean}` : '/';
  }, [currentPath]);

  const findFooterLinkForPath = (targetPath: string) => {
    const norm = targetPath.split(/[?#]/)[0].replace(/^\/+|\/+$/g, '').toLowerCase();
    const slashNorm = norm ? `/${norm}` : '/';
    return (
      siteBranding.footerLegalLinks?.find((item) => {
        const rawUrl = (item.url || '').trim();
        if (rawUrl.startsWith('#')) {
          return rawUrl.slice(1).toLowerCase() === norm;
        }
        if (!rawUrl.startsWith('/')) return false;
        const itemNorm = rawUrl.split(/[?#]/)[0].replace(/^\/+|\/+$/g, '').toLowerCase();
        return (itemNorm ? `/${itemNorm}` : '/') === slashNorm;
      }) || null
    );
  };

  useEffect(() => {
    if (normalizedCurrentPath === '/' || activePage !== 'home') return;
    const matched = findFooterLinkForPath(normalizedCurrentPath);
    if (matched) {
      setActivePage('footer-page');
    }
  }, [normalizedCurrentPath, activePage, siteBranding.footerLegalLinks]);

  const matchedAboutLink = useMemo(
    () => findFooterLinkForPath('/about'),
    [siteBranding.footerLegalLinks]
  );
  const matchedContactLink = useMemo(
    () => findFooterLinkForPath('/contact'),
    [siteBranding.footerLegalLinks]
  );
  const matchedDynamicFooterLink = useMemo(
    () => findFooterLinkForPath(normalizedCurrentPath),
    [normalizedCurrentPath, siteBranding.footerLegalLinks]
  );

  // Cart Handlers
  const handleAddToCart = (
    product: Product,
    quantity = 1,
    attributes?: { selectedColor?: string; selectedSize?: string; selectedShippingMethod?: 'air' | 'sea' }
  ): boolean => {
    const isOutOfStock =
      !product.inStock ||
      product.status === 'out_of_stock' ||
      (typeof product.stock === 'number' && product.stock <= 0);

    if (isOutOfStock) {
      showToast(`"${product.title}" is currently Out of Stock.`);
      return false;
    }

    const prodAttrs = resolveProductAttributes(product);
    const chosenColor = attributes?.selectedColor?.trim() || undefined;
    const chosenSize = attributes?.selectedSize?.trim() || undefined;
    const chosenShippingMethod = attributes?.selectedShippingMethod;

    if (
      (prodAttrs.colors.length > 0 && !chosenColor) ||
      (prodAttrs.sizes.length > 0 && !chosenSize)
    ) {
      showToast(`Please select required options for "${product.title}".`);
      handleNavigatePage('product-detail', `/product/${product.id}`);
      return false;
    }

    const segLower = String(product.segment || '').toLowerCase();
    const vtLower = String((product as any).vendor_type || '').toLowerCase();
    const isImpOrWhs = segLower === 'import' || segLower === 'wholesale' || vtLower.includes('import') || vtLower.includes('wholesal');
    const minMoq = isImpOrWhs
      ? Math.max(1, Math.floor(Number(product.minimum_order_quantity ?? product.moq ?? (segLower === 'wholesale' ? 10 : 1)) || 1))
      : 1;
    const effectiveQty = Math.max(minMoq, Math.floor(Number(quantity) || 1));

    const targetVariantKey = getCartVariantKey(product.id, chosenColor, chosenSize);
    let exceededStock = false;
    let remainingAllowed = typeof product.stock === 'number' ? product.stock : Infinity;

    setCart((prev) => {
      const existing = prev.find((item) => getCartItemMatchKey(item) === targetVariantKey);
      const totalExistingProductQty = prev
        .filter((item) => item.product.id === product.id)
        .reduce((sum, item) => sum + item.quantity, 0);
      const otherVariantsQty = totalExistingProductQty - (existing ? existing.quantity : 0);
      const qtyToAdd = existing ? Math.max(1, Math.floor(Number(quantity) || 1)) : effectiveQty;
      const desiredTotalProductQty = totalExistingProductQty + qtyToAdd;

      if (typeof product.stock === 'number' && desiredTotalProductQty > product.stock) {
        exceededStock = true;
        remainingAllowed = Math.max(0, product.stock - otherVariantsQty);
        if (existing) {
          const clampedVariantQty = Math.max(existing.quantity, remainingAllowed);
          return prev.map((item) =>
            getCartItemMatchKey(item) === targetVariantKey
              ? {
                  ...item,
                  product,
                  quantity: clampedVariantQty,
                  selectedColor: chosenColor,
                  selectedSize: chosenSize,
                  selectedShippingMethod: chosenShippingMethod ?? item.selectedShippingMethod,
                  variantKey: targetVariantKey,
                }
              : item
          );
        }
        return remainingAllowed > 0
          ? [
              ...prev,
              {
                product,
                quantity: remainingAllowed,
                selectedColor: chosenColor,
                selectedSize: chosenSize,
                selectedShippingMethod: chosenShippingMethod,
                variantKey: targetVariantKey,
              },
            ]
          : prev;
      }

      if (existing) {
        return prev.map((item) =>
          getCartItemMatchKey(item) === targetVariantKey
            ? {
                ...item,
                product,
                quantity: item.quantity + qtyToAdd,
                selectedColor: chosenColor,
                selectedSize: chosenSize,
                selectedShippingMethod: chosenShippingMethod ?? item.selectedShippingMethod,
                variantKey: targetVariantKey,
              }
            : item
        );
      }
      return [
        ...prev,
        {
          product,
          quantity: effectiveQty,
          selectedColor: chosenColor,
          selectedSize: chosenSize,
          selectedShippingMethod: chosenShippingMethod,
          variantKey: targetVariantKey,
        },
      ];
    });

    if (exceededStock) {
      showToast(`Only ${typeof product.stock === 'number' ? product.stock : remainingAllowed} unit${product.stock === 1 ? '' : 's'} available for "${product.title}".`);
      return false;
    }

    const attrSummary = [chosenColor, chosenSize].filter(Boolean).join(' · ');
    showToast(
      attrSummary
        ? `Added "${product.title}" (${attrSummary}) to cart`
        : `Added "${product.title}" to cart`
    );
    return true;
  };

  const handleBuyNow = (
    product: Product,
    quantity = 1,
    attributes?: { selectedColor?: string; selectedSize?: string; selectedShippingMethod?: 'air' | 'sea' }
  ) => {
    const isOutOfStock =
      !product.inStock ||
      product.status === 'out_of_stock' ||
      (typeof product.stock === 'number' && product.stock <= 0);

    if (isOutOfStock) {
      showToast(`"${product.title}" is currently Out of Stock.`);
      return;
    }
    if (!user) {
      localStorage.setItem('ar_return_url', '/checkout');
      showToast('⚠️ Please sign in or register to complete your order.');
      setAuthModalMode('signin');
      setIsAuthOpen(true);
      return;
    }
    const added = handleAddToCart(product, quantity, attributes);
    if (added) {
      handleNavigatePage('checkout', '/checkout');
    }
  };

  const handleUpdateCartQuantity = (targetKey: string, quantity: number) => {
    setCart((prev) => {
      const hasExactVariant = prev.some((item) => getCartItemMatchKey(item) === targetKey);
      return prev.map((item) => {
        const itemKey = getCartItemMatchKey(item);
        const matches = hasExactVariant ? itemKey === targetKey : item.product.id === targetKey;
        if (!matches) return item;

        const otherVariantsQty = prev
          .filter((other) => other.product.id === item.product.id && getCartItemMatchKey(other) !== itemKey)
          .reduce((sum, other) => sum + other.quantity, 0);
        const maxStock =
          typeof item.product.stock === 'number' && item.product.stock > 0
            ? Math.max(1, item.product.stock - otherVariantsQty)
            : Infinity;
        const segLower = String(item.product.segment || '').toLowerCase();
        const vtLower = String((item.product as any).vendor_type || '').toLowerCase();
        const minMoq =
          segLower === 'import' || segLower === 'wholesale' || vtLower.includes('import') || vtLower.includes('wholesal')
            ? Math.max(1, Math.floor(Number(item.product.minimum_order_quantity ?? item.product.moq ?? 1) || 1))
            : 1;
        const safeQty = Math.max(minMoq, Math.min(Math.floor(quantity), maxStock));
        return { ...item, quantity: safeQty };
      });
    });
  };

  const handleUpdateCartShippingMethod = (targetKey: string, method: 'air' | 'sea') => {
    setCart((prev) => {
      const hasExactVariant = prev.some((item) => getCartItemMatchKey(item) === targetKey);
      return prev.map((item) => {
        const itemKey = getCartItemMatchKey(item);
        const matches = hasExactVariant ? itemKey === targetKey : item.product.id === targetKey;
        return matches ? { ...item, selectedShippingMethod: method } : item;
      });
    });
  };

  const handleRemoveFromCart = (targetKey: string) => {
    setCart((prev) => {
      const hasExactVariant = prev.some((item) => getCartItemMatchKey(item) === targetKey);
      return prev.filter((item) => {
        const itemKey = getCartItemMatchKey(item);
        return hasExactVariant ? itemKey !== targetKey : item.product.id !== targetKey;
      });
    });
    showToast('Removed item from cart');
  };

  // Wishlist Handlers
  const handleToggleWishlist = (product: Product) => {
    setWishlistIds((prev) => {
      if (prev.includes(product.id)) {
        showToast(`Removed "${product.title}" from wishlist`);
        return prev.filter((id) => id !== product.id);
      } else {
        showToast(`Saved "${product.title}" to wishlist`);
        return [...prev, product.id];
      }
    });
  };

  const wishlistProducts = useMemo(() => {
    return productsList.filter((p) => wishlistIds.includes(p.id));
  }, [wishlistIds, productsList]);

  const isAccountStatusLocked = Boolean(
    user &&
      !isProtectedSuperAdminSubject(user) &&
      (user.is_banned || (user.role === 'admin' && user.admin_type === 'employee' && user.is_suspended))
  );

  // Sync Cart to LocalStorage and Backend (for authenticated user)
  useEffect(() => {
    saveLocalCart(cart);
    if (user && !isAccountStatusLocked) {
      syncServerCart(cart);
    }
  }, [cart, user, isAccountStatusLocked]);

  // Sync Wishlist to LocalStorage and Backend (for authenticated user)
  useEffect(() => {
    saveLocalWishlist(wishlistIds);
    if (user && !isAccountStatusLocked) {
      syncServerWishlist(wishlistIds);
    }
  }, [wishlistIds, user, isAccountStatusLocked]);

  // Hydrate cart and wishlist from server if user logs in
  useEffect(() => {
    if (!user || isAccountStatusLocked) return;
    let isCancelled = false;
    async function hydrateUserCartWishlist() {
      try {
        const [serverCart, serverWishlist] = await Promise.all([
          fetchServerCart(),
          fetchServerWishlist(),
        ]);
        if (isCancelled) return;
        if (serverCart && serverCart.length > 0) {
          setCart((current) => {
            if (current.length === 0) {
              saveLocalCart(serverCart);
              return serverCart;
            }
            return current;
          });
        }
        if (serverWishlist && serverWishlist.length > 0) {
          setWishlistIds((current) => {
            if (current.length === 0) {
              saveLocalWishlist(serverWishlist);
              return serverWishlist;
            }
            return current;
          });
        }
      } catch (err) {
        console.warn('Error hydrating user cart/wishlist:', err);
      }
    }
    hydrateUserCartWishlist();
    return () => {
      isCancelled = true;
    };
  }, [user?.id, isAccountStatusLocked]);

  // If active page is Admin Dashboard, render the dedicated Super Admin Portal layout
  if (activePage === 'admin') {
    return (
      <div className="min-h-screen bg-muted/40 font-sans text-foreground antialiased selection:bg-primary selection:text-primary-foreground">
        <AdminDashboardPage
          onNavigateHome={() => handleNavigatePage('home', '/')}
          onOpenAuth={() => {
            setAuthModalMode('signin');
            setIsAuthOpen(true);
          }}
          onShowToast={showToast}
        />

        <AuthModal
          isOpen={isAuthOpen}
          onClose={() => {
            setIsAuthOpen(false);
            setAuthModalToken('');
          }}
          onSuccess={(user) => {
            showToast(`Welcome back, ${user.name}!`);
            if (user.role === 'admin') {
              handleNavigatePage('admin', '/admin');
            } else {
              handleNavigatePage('customer-dashboard', '/customer-dashboard');
            }
          }}
          onOpenMailbox={() => setIsMailboxOpen(true)}
          initialMode={authModalMode}
          initialToken={authModalToken}
        />

        <DevMailboxModal onSelectAction={handleMailboxAction} />
        <AccountBannedModal />
      </div>
    );
  }

  return (
    <div className={`min-h-screen bg-muted/40 flex flex-col font-sans text-foreground antialiased selection:bg-primary selection:text-primary-foreground max-w-[100vw] overflow-x-clip ${
      activePage !== 'customer-dashboard' && !activePage.includes('seller-') && activePage !== 'seller-dashboard'
        ? 'pb-16 md:pb-0'
        : ''
    }`}>
      {/* Persistent Navbar across all pages, except customer & seller dashboards */}
      {activePage !== 'customer-dashboard' &&
        !activePage.includes('seller-') &&
        activePage !== 'seller-dashboard' && (
        <Navbar
          cartCount={cart.reduce((sum, item) => sum + item.quantity, 0)}
          wishlistCount={wishlistIds.length}
          onOpenCart={() => setIsCartOpen(true)}
          onOpenWishlist={() => setIsWishlistOpen(true)}
          onOpenAuth={(mode = 'signin') => {
            if (mode === 'register') {
              handleNavigatePage('register', '/register');
              return;
            }
            setAuthModalMode(mode);
            setIsAuthOpen(true);
          }}
          onSearch={(query, cat) => {
            setSearchQuery(query);
            if (cat !== 'All') {
              setSelectedFilterCategory(cat);
            } else {
              setSelectedFilterCategory(null);
            }
            if (query.trim() && activePage === 'home') {
              handleNavigatePage('shop', '/shop');
            }
          }}
          activePage={activePage}
          onNavigatePage={handleNavigatePage}
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
        />
      )}

      {/* Main Page Rendering Based on Active Route */}
      <main className="flex-1 pb-16 md:pb-0">
        {activePage === 'product-detail' && (
          <ProductDetailsPage
            productId={selectedProductId}
            allProducts={productsList}
            onAddToCart={handleAddToCart}
            onBuyNow={handleBuyNow}
            onToggleWishlist={handleToggleWishlist}
            wishlistIds={wishlistIds}
            onNavigatePage={handleNavigatePage}
            onShowToast={showToast}
          />
        )}

        {activePage === 'home' && (
          <HomePage
            products={productsList}
            onAddToCart={handleAddToCart}
            onBuyNow={handleBuyNow}
            onToggleWishlist={handleToggleWishlist}
            wishlistIds={wishlistIds}
            onQuickView={(prod) => {
              setSelectedProductId(prod.id);
              handleNavigatePage('product-detail', `/product/${prod.id}`);
            }}
            onNavigatePage={handleNavigatePage}
            onSelectCategory={(catName) => {
              setSelectedFilterCategory(catName);
              setSelectedFilterBrand('');
              handleNavigatePage('shop', '/shop');
            }}
            onSelectBrand={(brandName) => {
              setSelectedFilterBrand(brandName);
              setSelectedFilterCategory(null);
              setSearchQuery('');
              handleNavigatePage('shop', '/shop');
            }}
            onOpenCategoriesModal={() => handleNavigatePage('categories', '/categories')}
            onOpenBrandsModal={() => handleNavigatePage('brands', '/brands')}
            onJoinDiscussion={() => {
              setSelectedDiscussionPost(null);
              setIsDiscussionOpen(true);
            }}
            onViewPost={(post) => {
              setSelectedDiscussionPost(post);
              setIsDiscussionOpen(true);
            }}
            onVisitSeller={(seller) => {
              setSearchQuery(seller.name);
              handleNavigatePage('shop', '/shop');
              showToast(`Showing items from ${seller.name}`);
            }}
          />
        )}

        {activePage === 'special-offer-detail' && (
          <SpecialOfferPage
            offerId={selectedOfferId}
            allProducts={productsList}
            onAddToCart={handleAddToCart}
            onBuyNow={handleBuyNow}
            onToggleWishlist={handleToggleWishlist}
            wishlistIds={wishlistIds}
            onQuickView={(prod) => {
              setSelectedProductId(prod.id);
              handleNavigatePage('product-detail', `/product/${prod.id}`);
            }}
            onNavigatePage={handleNavigatePage}
          />
        )}

        {activePage === 'categories' && (
          <CategoriesPage
            onSelectCategory={(catName) => {
              setSelectedFilterCategory(catName);
              setSelectedFilterBrand('');
              handleNavigatePage('shop', '/shop');
            }}
            onNavigatePage={handleNavigatePage}
          />
        )}

        {activePage === 'brands' && (
          <BrandsPage
            onSelectBrand={(brandName) => {
              setSelectedFilterBrand(brandName);
              setSelectedFilterCategory(null);
              setSearchQuery('');
              handleNavigatePage('shop', '/shop');
            }}
            onNavigatePage={handleNavigatePage}
          />
        )}

        {activePage === 'trending-products' && (
          <TrendingProductsPage
            onAddToCart={handleAddToCart}
            onBuyNow={handleBuyNow}
            onToggleWishlist={handleToggleWishlist}
            wishlistIds={wishlistIds}
            onQuickView={(prod) => {
              setSelectedProductId(prod.id);
              handleNavigatePage('product-detail', `/product/${prod.id}`);
            }}
            onNavigatePage={handleNavigatePage}
            searchQuery={searchQuery}
            selectedCategory={selectedFilterCategory}
            onSelectCategory={setSelectedFilterCategory}
          />
        )}

        {activePage === 'best-products' && (
          <BestProductsPage
            onAddToCart={handleAddToCart}
            onBuyNow={handleBuyNow}
            onToggleWishlist={handleToggleWishlist}
            wishlistIds={wishlistIds}
            onQuickView={(prod) => {
              setSelectedProductId(prod.id);
              handleNavigatePage('product-detail', `/product/${prod.id}`);
            }}
            onNavigatePage={handleNavigatePage}
            searchQuery={searchQuery}
            selectedCategory={selectedFilterCategory}
            onSelectCategory={setSelectedFilterCategory}
          />
        )}

        {activePage === 'shop' && (
          <ShopPage
            products={productsList}
            onAddToCart={handleAddToCart}
            onBuyNow={handleBuyNow}
            onToggleWishlist={handleToggleWishlist}
            wishlistIds={wishlistIds}
            onQuickView={(prod) => {
              setSelectedProductId(prod.id);
              handleNavigatePage('product-detail', `/product/${prod.id}`);
            }}
            searchQuery={searchQuery}
            selectedCategory={selectedFilterCategory}
            onSelectCategory={setSelectedFilterCategory}
            selectedBrand={selectedFilterBrand}
            onSelectBrand={setSelectedFilterBrand}
            initialSegment="all"
          />
        )}

        {activePage === 'retail' && (
          <RetailPage
            products={productsList}
            onAddToCart={handleAddToCart}
            onBuyNow={handleBuyNow}
            onToggleWishlist={handleToggleWishlist}
            wishlistIds={wishlistIds}
            onQuickView={(prod) => {
              setSelectedProductId(prod.id);
              handleNavigatePage('product-detail', `/product/${prod.id}`);
            }}
            searchQuery={searchQuery}
          />
        )}

        {activePage === 'wholesale' && (
          <WholesalePage
            products={productsList}
            onAddToCart={handleAddToCart}
            onBuyNow={handleBuyNow}
            onToggleWishlist={handleToggleWishlist}
            wishlistIds={wishlistIds}
            onQuickView={(prod) => {
              setSelectedProductId(prod.id);
              handleNavigatePage('product-detail', `/product/${prod.id}`);
            }}
            searchQuery={searchQuery}
          />
        )}

        {activePage === 'import' && (
          <ImportPage
            products={productsList}
            onAddToCart={handleAddToCart}
            onBuyNow={handleBuyNow}
            onToggleWishlist={handleToggleWishlist}
            wishlistIds={wishlistIds}
            onQuickView={(prod) => {
              setSelectedProductId(prod.id);
              handleNavigatePage('product-detail', `/product/${prod.id}`);
            }}
            searchQuery={searchQuery}
          />
        )}

        {activePage === 'sellers' && (
          <SellersPage
            onVisitSeller={(seller) => {
              setSearchQuery(seller.name);
              handleNavigatePage('shop', '/shop');
              showToast(`Showing items from ${seller.name}`);
            }}
            onNavigatePage={handleNavigatePage}
          />
        )}

        {activePage === 'become-a-seller' && (
          <BecomeSellerPage
            onNavigatePage={handleNavigatePage}
            onOpenAuthModal={(mode = 'register') => {
              setAuthModalMode(mode);
              setIsAuthOpen(true);
            }}
            onShowToast={showToast}
          />
        )}

        {activePage === 'register-retailer' && (
          <SellerRegisterPage
            category="retailer"
            onNavigatePage={handleNavigatePage}
            onShowToast={showToast}
          />
        )}

        {activePage === 'register-wholesaler' && (
          <SellerRegisterPage
            category="wholesaler"
            onNavigatePage={handleNavigatePage}
            onShowToast={showToast}
          />
        )}

        {activePage === 'register-importer' && (
          <SellerRegisterPage
            category="importer"
            onNavigatePage={handleNavigatePage}
            onShowToast={showToast}
          />
        )}

        {activePage === 'about' && (
          <AboutPage customLink={matchedAboutLink} onNavigatePage={handleNavigatePage} />
        )}

        {activePage === 'contact' && (
          <ContactPage customLink={matchedContactLink} onNavigatePage={handleNavigatePage} />
        )}

        {activePage === 'footer-page' && (
          <FooterInfoPage
            linkItem={matchedDynamicFooterLink}
            requestedPath={normalizedCurrentPath}
            onNavigatePage={handleNavigatePage}
          />
        )}

        {activePage === 'blog' && (
          <BlogListPage onNavigatePage={handleNavigatePage} />
        )}

        {activePage === 'blog-detail' && (
          <BlogDetailPage
            slug={selectedBlogSlug}
            onNavigatePage={handleNavigatePage}
          />
        )}

        {(activePage === 'market-feed' || activePage === 'group') && (
          <MarketFeedPage
            products={productsList}
            onNavigatePage={handleNavigatePage}
            onSelectProfile={(userId: string) => {
              setSelectedProfileId(userId);
              handleNavigatePage('user-profile', `/profile/${encodeURIComponent(userId)}`);
            }}
            onSelectProduct={(product) => {
              setSelectedProductId(product.id);
              handleNavigatePage('product-detail', `/product/${product.id}`);
            }}
            onOpenAuth={() => {
              setAuthModalMode('signin');
              setIsAuthOpen(true);
            }}
            onJoinDiscussion={() => {
              setSelectedDiscussionPost(null);
              setIsDiscussionOpen(true);
            }}
            onViewPost={(post) => {
              setSelectedDiscussionPost(post);
              setIsDiscussionOpen(true);
            }}
          />
        )}

        {activePage === 'user-profile' && (
          <UserProfilePage
            profileId={selectedProfileId}
            onNavigatePage={handleNavigatePage}
            onSelectProduct={(product) => {
              setSelectedProductId(product.id);
              handleNavigatePage('product-detail', `/product/${product.id}`);
            }}
            onToggleWishlist={handleToggleWishlist}
            wishlistIds={wishlistIds}
            onOpenAuth={(mode = 'signin') => {
              setAuthModalMode(mode);
              setIsAuthOpen(true);
            }}
            onShowToast={showToast}
          />
        )}

        {activePage === 'market-feed-search' && (
          <MarketFeedSearchPage
            onNavigatePage={handleNavigatePage}
            onSelectProfile={(userId) => {
              setSelectedProfileId(userId);
              handleNavigatePage('user-profile', `/profile/${encodeURIComponent(userId)}`);
            }}
            onShowToast={showToast}
          />
        )}

        {(activePage === 'login' || activePage === 'register' || activePage === 'verify') && (
          <AuthPage
            initialMode={activePage === 'verify' ? 'verify' : activePage === 'register' ? 'register' : 'login'}
            onNavigateHome={() => handleNavigatePage('home', '/')}
            onNavigateAdmin={() => handleNavigatePage('admin', '/admin')}
            onNavigatePage={handleNavigatePage}
            onShowToast={showToast}
          />
        )}

        {(activePage === 'seller-dashboard' ||
          activePage === 'seller-retailer-dashboard' ||
          activePage === 'seller-wholesaler-dashboard' ||
          activePage === 'seller-importer-dashboard') && (
          <ProtectedRoute
            allowedRoles={['seller', 'admin']}
            onNavigateHome={() => handleNavigatePage('home', '/')}
            onOpenAuth={() => {
              setAuthModalMode('signin');
              setIsAuthOpen(true);
            }}
          >
            <SellerDashboardPage
              onNavigateHome={() => handleNavigatePage('home', '/')}
              onShowToast={showToast}
              onNavigatePage={handleNavigatePage}
            />
          </ProtectedRoute>
        )}

        {activePage === 'seller-add-product' && (
          <ProtectedRoute
            allowedRoles={['seller', 'admin']}
            onNavigateHome={() => handleNavigatePage('home', '/')}
            onOpenAuth={() => {
              setAuthModalMode('signin');
              setIsAuthOpen(true);
            }}
          >
            <AddProductPage
              onBackToDashboard={() => {
                const bType = (user?.business_type || 'Retailer').toLowerCase();
                if (bType.includes('wholesale')) {
                  handleNavigatePage('seller-wholesaler-dashboard', '/seller/wholesaler/dashboard');
                } else if (bType.includes('import')) {
                  handleNavigatePage('seller-importer-dashboard', '/seller/importer/dashboard');
                } else {
                  handleNavigatePage('seller-retailer-dashboard', '/seller/retailer/dashboard');
                }
              }}
              onShowToast={showToast}
            />
          </ProtectedRoute>
        )}

        {activePage === 'customer-dashboard' && (
          <ProtectedRoute
            allowedRoles={['buyer', 'admin']}
            onNavigateHome={() => handleNavigatePage('home', '/')}
            onOpenAuth={() => {
              setAuthModalMode('signin');
              setIsAuthOpen(true);
            }}
          >
            <CustomerDashboardPage
              onNavigateHome={() => handleNavigatePage('home', '/')}
              onNavigatePage={handleNavigatePage}
              onShowToast={showToast}
              cart={cart}
              onUpdateCartQuantity={handleUpdateCartQuantity}
              onRemoveFromCart={handleRemoveFromCart}
              wishlistProducts={wishlistProducts}
              onRemoveFromWishlist={(id) => setWishlistIds((prev) => prev.filter((item) => item !== id))}
              onAddToCart={handleAddToCart}
            />
          </ProtectedRoute>
        )}
        {activePage === 'checkout' && (
          !user ? (
            <div className="min-h-[70vh] flex items-center justify-center p-4">
              <Empty className="w-full bg-card rounded-3xl border border-border">
<EmptyHeader>
<EmptyMedia variant="icon">
<Lock />
</EmptyMedia>
<EmptyTitle>Sign In Required for Checkout</EmptyTitle>
<EmptyDescription>
                  Please sign in or register an account to access secure multi-vendor checkout and complete your retail, wholesale, or import orders.
                </EmptyDescription>
</EmptyHeader>
<EmptyContent>
<div className="pt-2 flex flex-col gap-2">
                  <Button
                    type="button"
                    onClick={() => {
                      localStorage.setItem('ar_return_url', '/checkout');
                      setAuthModalMode('signin');
                      setIsAuthOpen(true);
                    }}
                    size="lg" className="w-full"
                  >
                    Sign In to Checkout
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      localStorage.setItem('ar_return_url', '/checkout');
                      handleNavigatePage('register', '/register');
                    }}
                    variant="secondary" size="lg" className="w-full"
                  >
                    Register New Account
                  </Button>
                  <Button
                    type="button"
                    onClick={() => handleNavigatePage('shop', '/shop')}
                    variant="ghost" size="sm" className="mt-2"
                  >
                    ← Continue Shopping
                  </Button>
                </div>
</EmptyContent>
</Empty>
            </div>
          ) : (
            <CheckoutPage
              cart={cart}
              onClearCart={() => setCart([])}
              onUpdateQuantity={handleUpdateCartQuantity}
              onUpdateShippingMethod={handleUpdateCartShippingMethod}
              onRemoveItem={handleRemoveFromCart}
              onNavigatePage={handleNavigatePage}
              onShowToast={showToast}
            />
          )
        )}
        {activePage === 'order-tracking' && (
          <OrderTrackingPage
            orderId={trackingOrderId}
            onNavigatePage={handleNavigatePage}
            onShowToast={showToast}
          />
        )}
      </main>

      {/* Persistent Footer across all pages, except customer & seller dashboards */}
      {activePage !== 'customer-dashboard' && !activePage.includes('seller-') && activePage !== 'seller-dashboard' && <Footer onNavigatePage={handleNavigatePage} />}

      {/* Drawers & Modals (Available and active across all pages) */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        items={cart}
        onUpdateQuantity={handleUpdateCartQuantity}
        onRemoveItem={handleRemoveFromCart}
        onCheckout={() => {
          if (!user) {
            setIsCartOpen(false);
            localStorage.setItem('ar_return_url', '/checkout');
            showToast('⚠️ Please sign in or register to proceed to checkout.');
            setAuthModalMode('signin');
            setIsAuthOpen(true);
            return;
          }
          setIsCartOpen(false);
          handleNavigatePage('checkout', '/checkout');
        }}
      />

      <WishlistDrawer
        isOpen={isWishlistOpen}
        onClose={() => setIsWishlistOpen(false)}
        items={wishlistProducts}
        onRemoveItem={(id) => {
          setWishlistIds((prev) => prev.filter((item) => item !== id));
        }}
        onAddToCart={handleAddToCart}
      />

      <QuickViewModal
        product={quickViewProduct}
        onClose={() => setQuickViewProduct(null)}
        onAddToCart={handleAddToCart}
        onBuyNow={handleBuyNow}
        onToggleWishlist={handleToggleWishlist}
        isWishlisted={quickViewProduct ? wishlistIds.includes(quickViewProduct.id) : false}
      />

      <JoinDiscussionModal
        isOpen={isDiscussionOpen}
        onClose={() => {
          setIsDiscussionOpen(false);
          setSelectedDiscussionPost(null);
        }}
        selectedPost={selectedDiscussionPost}
        onNewPost={(title) => {
          showToast(`Discussion "${title}" posted successfully!`);
        }}
      />

      <AuthModal
        isOpen={isAuthOpen}
        onClose={() => {
          setIsAuthOpen(false);
          setAuthModalToken('');
        }}
        onSuccess={(loggedInUser) => {
          showToast(`Welcome back, ${loggedInUser.name}!`);
          const returnUrl = localStorage.getItem('ar_return_url');
          if (returnUrl) {
            localStorage.removeItem('ar_return_url');
            if (returnUrl.includes('checkout')) {
              handleNavigatePage('checkout', '/checkout');
              return;
            }
          }
          if (loggedInUser.role === 'admin') {
            handleNavigatePage('admin', '/admin');
          } else if (loggedInUser.role === 'seller') {
            const catKey = (loggedInUser.business_type || 'Retailer').toLowerCase();
            handleNavigatePage(`seller-${catKey}-dashboard`, `/seller/${catKey}/dashboard`);
          } else {
            handleNavigatePage('customer-dashboard', '/customer-dashboard');
          }
        }}
        onOpenMailbox={() => setIsMailboxOpen(true)}
        initialMode={authModalMode}
        initialToken={authModalToken}
      />

      <DevMailboxModal onSelectAction={handleMailboxAction} />

      <AccountBannedModal />

      <TaxonomyModal
        type={taxonomyModalType}
        onClose={() => setTaxonomyModalType(null)}
        onSelectCategory={(catName) => {
          setSelectedFilterCategory(catName);
          setSelectedFilterBrand('');
          handleNavigatePage('shop', '/shop');
        }}
        onSelectBrand={(brandName) => {
          setSelectedFilterBrand(brandName);
          setSelectedFilterCategory(null);
          setSearchQuery('');
          handleNavigatePage('shop', '/shop');
        }}
      />

      <SobaiAIDrawer
        isOpen={isChatAssistantOpen}
        onClose={() => setIsChatAssistantOpen(false)}
        onNavigateShop={(cat) => {
          setIsChatAssistantOpen(false);
          if (cat) setSelectedFilterCategory(cat);
          handleNavigatePage('shop', '/shop');
        }}
      />

      {/* Mobile Fixed Bottom Navigation Bar: Home, Category, Wishlist, Chat */}
      {activePage !== 'customer-dashboard' &&
        !activePage.includes('seller-') &&
        activePage !== 'seller-dashboard' &&
        activePage !== 'admin' && (
        <div
          data-testid="mobile-bottom-nav"
          className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-card/95 backdrop-blur-md border-t border-border shadow-[0_-4px_20px_rgba(0,0,0,0.06)] py-1.5 px-2"
        >
          <div className="grid grid-cols-4 items-center">
            {/* 1. Home */}
            <Button variant="plain" size="plain"
              type="button"
              onClick={() => {
                handleNavigatePage('home', '/');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="flex flex-col items-center justify-center py-1 transition-colors cursor-pointer relative group"
            >
              <Home className={`w-5 h-5 ${activePage === 'home' || activePage === '' ? 'text-primary' : 'text-muted-foreground'}`} />
              <span className={`text-2xs font-semibold mt-1 leading-none ${activePage === 'home' || activePage === '' ? 'text-primary font-bold' : 'text-muted-foreground'}`}>
                Home
              </span>
              {(activePage === 'home' || activePage === '') && (
                <span className="w-7 h-0.5 bg-primary rounded-full mt-1" />
              )}
            </Button>

            {/* 2. Category (replaces previous Wishlist slot) */}
            <Button variant="plain" size="plain"
              type="button"
              onClick={() => handleNavigatePage('categories', '/categories')}
              className="flex flex-col items-center justify-center py-1 border-l border-border transition-colors cursor-pointer relative group"
            >
              <LayoutGrid className={`w-5 h-5 ${activePage === 'categories' ? 'text-primary' : 'text-muted-foreground'}`} />
              <span className={`text-2xs font-semibold mt-1 leading-none ${activePage === 'categories' ? 'text-primary font-bold' : 'text-muted-foreground'}`}>
                Category
              </span>
              {activePage === 'categories' && (
                <span className="w-7 h-0.5 bg-primary rounded-full mt-1" />
              )}
            </Button>

            {/* 3. Wishlist (replaces previous Account slot) */}
            <Button variant="plain" size="plain"
              type="button"
              onClick={() => setIsWishlistOpen(true)}
              className="flex flex-col items-center justify-center py-1 border-l border-border transition-colors cursor-pointer relative group"
            >
              <div className="relative">
                <Heart className={`w-5 h-5 ${isWishlistOpen ? 'text-primary' : 'text-muted-foreground'}`} />
                {wishlistIds.length > 0 && (
                  <span className="absolute -top-1 -right-1.5 w-3.5 h-3.5 bg-destructive text-destructive-foreground text-2xs font-bold rounded-full flex items-center justify-center tabular-nums">
                    {wishlistIds.length}
                  </span>
                )}
              </div>
              <span className={`text-2xs font-semibold mt-1 leading-none ${isWishlistOpen ? 'text-primary font-bold' : 'text-muted-foreground'}`}>
                Wishlist
              </span>
              {isWishlistOpen && (
                <span className="w-7 h-0.5 bg-primary rounded-full mt-1" />
              )}
            </Button>

            {/* 4. Chat */}
            <Button variant="plain" size="plain"
              type="button"
              onClick={() => setIsChatAssistantOpen(true)}
              className="flex flex-col items-center justify-center py-1 border-l border-border transition-colors cursor-pointer relative group"
            >
              <MessageCircle className={`w-5 h-5 ${isChatAssistantOpen ? 'text-primary' : 'text-muted-foreground'}`} />
              <span className={`text-2xs font-semibold mt-1 leading-none ${isChatAssistantOpen ? 'text-primary font-bold' : 'text-muted-foreground'}`}>
                Chat
              </span>
              {isChatAssistantOpen && (
                <span className="w-7 h-0.5 bg-primary rounded-full mt-1" />
              )}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
