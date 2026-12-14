import React, { useState } from 'react';
import {
  Search,
  ShoppingCart,
  Heart,
  User,
  Menu,
  X,
  Store,
  ChevronDown,
  Truck,
  Layers,
  Users2,
  Sparkles,
  Lock,
  PhoneCall
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { OptimizedImage } from './OptimizedImage';
import { SellerLevelBadge } from './SellerLevelBadge';
import { useSiteBranding } from '../hooks/useSiteBranding';

interface NavbarProps {
  cartCount: number;
  wishlistCount: number;
  onOpenCart: () => void;
  onOpenWishlist: () => void;
  onOpenAuth: (mode?: 'signin' | 'register' | 'forgot' | 'reset' | 'verify') => void;
  onOpenProfile?: () => void;
  onSearch: (query: string, category: string) => void;
  activePage: string;
  onNavigatePage: (pageId: string, urlPath: string) => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  cartCount,
  wishlistCount,
  onOpenCart,
  onOpenWishlist,
  onOpenAuth,
  onOpenProfile,
  onSearch,
  activePage,
  onNavigatePage,
  searchQuery,
  setSearchQuery,
}) => {
  const { user, devEmails, setIsMailboxOpen, logout } = useAuth();
  const { storefrontLogoUrl } = useSiteBranding();
  const [logoError, setLogoError] = useState(false);
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileAccountMenuOpen, setMobileAccountMenuOpen] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [isNavDragging, setIsNavDragging] = useState(false);
  const headerRef = React.useRef<HTMLElement | null>(null);
  const drawerRef = React.useRef<HTMLDivElement | null>(null);
  const accountContainerRef = React.useRef<HTMLDivElement | null>(null);
  const navScrollRef = React.useRef<HTMLDivElement | null>(null);
  const navDidDragRef = React.useRef(false);
  const navDragStateRef = React.useRef<{ startX: number; startScrollLeft: number }>({
    startX: 0,
    startScrollLeft: 0,
  });
  const isSellerLoggedIn = user?.role === 'seller';

  React.useEffect(() => {
    setLogoError(false);
  }, [storefrontLogoUrl]);

  React.useEffect(() => {
    setAvatarError(false);
    if (user) {
      setMobileAccountMenuOpen(false);
    }
  }, [user]);

  React.useEffect(() => {
    if (!mobileMenuOpen && !mobileAccountMenuOpen) return;
    const handlePointerDown = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node;
      if (mobileMenuOpen) {
        const inHeader = headerRef.current?.contains(target);
        const inDrawer = drawerRef.current?.contains(target);
        if (!inHeader && !inDrawer) {
          setMobileMenuOpen(false);
        }
      }
      if (mobileAccountMenuOpen) {
        const inAccount = accountContainerRef.current?.contains(target);
        if (!inAccount) {
          setMobileAccountMenuOpen(false);
        }
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobileMenuOpen(false);
        setMobileAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('touchstart', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('touchstart', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen, mobileAccountMenuOpen]);

  React.useEffect(() => {
    if (!isNavDragging) return;

    const handleNavMouseMove = (e: MouseEvent) => {
      const el = navScrollRef.current;
      if (!el) return;
      const deltaX = e.clientX - navDragStateRef.current.startX;
      if (Math.abs(deltaX) > 4) {
        navDidDragRef.current = true;
      }
      el.scrollLeft = navDragStateRef.current.startScrollLeft - deltaX;
    };

    const handleNavMouseUp = () => {
      setIsNavDragging(false);
      setTimeout(() => {
        navDidDragRef.current = false;
      }, 50);
    };

    window.addEventListener('mousemove', handleNavMouseMove);
    window.addEventListener('mouseup', handleNavMouseUp);
    return () => {
      window.removeEventListener('mousemove', handleNavMouseMove);
      window.removeEventListener('mouseup', handleNavMouseUp);
    };
  }, [isNavDragging]);

  const handleNavMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const el = navScrollRef.current;
    if (!el) return;
    navDidDragRef.current = false;
    setIsNavDragging(true);
    navDragStateRef.current = {
      startX: e.clientX,
      startScrollLeft: el.scrollLeft,
    };
  };

  const handleNavClickCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    if (navDidDragRef.current) {
      e.preventDefault();
      e.stopPropagation();
      navDidDragRef.current = false;
    }
  };

  const handleNavWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = navScrollRef.current;
    if (!el) return;
    if (e.shiftKey && e.deltaX === 0 && e.deltaY !== 0) {
      el.scrollLeft += e.deltaY;
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSearch(searchQuery, selectedCategory);
  };

  const navLinks = [
    { id: 'home', label: 'Home', path: '/', altPath: 'index.html' },
    { id: 'shop', label: 'Shop', path: '/shop', altPath: 'shop.html' },
    { id: 'retail', label: 'Retail', path: '/retail', altPath: 'retail.html', dotColor: 'bg-emerald-500' },
    { id: 'wholesale', label: 'Wholesale', path: '/wholesale', altPath: 'wholesale.html', dotColor: 'bg-amber-500' },
    { id: 'import', label: 'Import', path: '/import', altPath: 'import.html', dotColor: 'bg-teal-300' },
    { id: 'sellers', label: 'Sellers', path: '/sellers' },
    { id: 'market-feed', label: 'Market Feed', path: '/market-feed', isSpecial: true },
  ];

  return (
    <>
    <header ref={headerRef} className="sticky top-0 z-40 w-full bg-white shadow-[0_2px_12px_rgba(0,128,128,0.06)] border-b border-slate-100">
      {/* Top Banner Bar for Trust / Multi-Vendor highlight */}
      <div className="bg-[#008080] text-white text-[12px] py-1.5 px-4 sm:px-6 lg:px-8 hidden md:block">
        <div className="max-w-[1720px] mx-auto flex items-center justify-between">
          <div className="flex items-center gap-6">
            <span className="flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5" />
              Direct Global Shipping & Customs Cleared Imports
            </span>
            <span className="text-teal-200">|</span>
            <span className="flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              AR Market BD · Verified Wholesale Factory Pricing Available
            </span>
          </div>
          <div className="flex items-center gap-4 text-teal-100">
            {!user && (
              <>
                <button
                  onClick={() => onNavigatePage('become-a-seller', '/become-a-seller')}
                  className="hover:text-white transition-colors cursor-pointer"
                >
                  Become a Seller
                </button>
                <span>·</span>
              </>
            )}
            <button
              onClick={() => onNavigatePage('market-feed', '/market-feed')}
              className="hover:text-white transition-colors flex items-center gap-1 cursor-pointer"
            >
              <Users2 className="w-3 h-3" /> Market Feed
            </button>
          </div>
        </div>
      </div>

      {/* Main Navbar Row */}
      <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 py-3.5">
        <div className="flex items-center justify-between gap-4 lg:gap-8">
          {/* Logo on Left: AR Market BD or Custom Storefront Logo */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Mobile menu toggle moved beside the logo on the left */}
            <button
              type="button"
              onClick={() => {
                setMobileAccountMenuOpen(false);
                setMobileMenuOpen((prev) => !prev);
              }}
              className="md:hidden p-1.5 text-slate-800 hover:text-[#008080] rounded-lg hover:bg-slate-100 transition-colors focus:outline-none cursor-pointer flex items-center justify-center"
              title="Toggle Menu"
              aria-label="Toggle Menu"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-6 h-6 text-slate-800" /> : <Menu className="w-6 h-6 text-slate-800" />}
            </button>
            <button
              type="button"
              onClick={() => {
                setMobileAccountMenuOpen(false);
                setMobileMenuOpen((prev) => !prev);
              }}
              className="p-1.5 sm:p-2 text-slate-800 hover:text-[#008080] md:hidden rounded-lg hover:bg-slate-100 transition-colors focus:outline-none cursor-pointer flex items-center justify-center"
              title="Toggle Menu"
              aria-label="Toggle Menu"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-6 h-6 text-slate-800" /> : <Menu className="w-6 h-6 text-slate-800" />}
            </button>
            <button
              type="button"
              onClick={() => onNavigatePage('home', '/')}
              className="flex items-center gap-2.5 group text-left cursor-pointer"
            >
              {storefrontLogoUrl && !logoError ? (
                <img
                  src={storefrontLogoUrl}
                  alt="Storefront Logo"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoError(true)}
                  className="h-10 sm:h-11 w-auto max-w-[200px] object-contain"
                />
              ) : (
                <>
                  <div className="w-10 h-10 rounded-xl bg-[#008080] text-white flex items-center justify-center font-bold text-xl shadow-md group-hover:bg-[#006666] transition-colors">
                    <Store className="w-5 h-5 text-white" />
                  </div>
                  <div className="flex flex-col">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xl font-black tracking-tight text-slate-900 group-hover:text-[#008080] transition-colors leading-none font-display">
                        AR <span className="text-[#008080]">Market BD</span>
                      </span>
                    </div>
                    <span className="hidden md:block text-[10px] uppercase font-semibold text-slate-400 tracking-wider mt-0.5">
                      Multi-Vendor Marketplace
                    </span>
                    <span className="block md:hidden text-[10px] font-semibold text-slate-500 tracking-normal mt-0.5">
                      Buy • Sell • Grow Together
                    </span>
                  </div>
                </>
              )}
            </button>
          </div>

          {/* Large Search Bar in the Middle */}
          <div className="flex-1 max-w-2xl mx-auto hidden md:block">
            <form
              onSubmit={handleSearchSubmit}
              className="relative flex items-center rounded-xl border-2 border-[#008080]/30 hover:border-[#008080] focus-within:border-[#008080] focus-within:ring-2 focus-within:ring-[#008080]/20 bg-slate-50 transition-all overflow-hidden"
            >
              {/* Category selector */}
              <div className="relative border-r border-slate-200/80 bg-white">
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="appearance-none pl-3 pr-8 py-2.5 text-xs font-semibold text-slate-700 bg-transparent cursor-pointer focus:outline-none"
                >
                  <option value="All">All Segments</option>
                  <option value="Retail">Retail Store</option>
                  <option value="Wholesale">Wholesale (B2B)</option>
                  <option value="Import">Direct Imports</option>
                  <option value="Fashion">Fashion</option>
                  <option value="Electronics">Electronics</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              {/* Text Input */}
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  onSearch(e.target.value, selectedCategory);
                }}
                placeholder="Search across Retail, Wholesale MOQs, Foreign Imports, and brands..."
                className="w-full px-4 py-2.5 text-sm text-slate-800 placeholder-slate-400 bg-white focus:outline-none"
              />

              {/* Search Button */}
              <button
                type="submit"
                className="px-5 py-2.5 bg-[#008080] hover:bg-[#006666] text-white flex items-center justify-center transition-colors cursor-pointer shrink-0 font-medium text-sm gap-1.5"
                title="Search"
              >
                <Search className="w-4 h-4" />
                <span className="hidden lg:inline text-xs font-semibold uppercase tracking-wider">
                  Search
                </span>
              </button>
            </form>
          </div>

          {/* Right Icons: Wishlist, Cart, User on Desktop; Cart, Account, 3-bar Menu on Mobile */}
          <div className="flex items-center gap-1.5 sm:gap-3">
            {/* Desktop Wishlist Icon */}
            <button
              type="button"
              onClick={onOpenWishlist}
              className="md:order-1 relative p-2.5 text-slate-700 hover:text-[#008080] hover:bg-[#008080]/5 rounded-xl transition-colors cursor-pointer hidden md:flex flex-col items-center"
              title="Wishlist"
            >
              <Heart className="w-5 h-5" />
              {wishlistCount > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center tabular-nums shadow-xs">
                  {wishlistCount}
                </span>
              )}
              <span className="text-[10px] font-medium text-slate-500 mt-0.5">
                Wishlist
              </span>
            </button>

            {/* Cart Icon (1st action icon on Mobile; 2nd on Desktop) */}
            <button
              type="button"
              onClick={onOpenCart}
              aria-label="Cart"
              className="order-1 md:order-2 relative w-9 h-9 sm:w-10 sm:h-10 md:w-auto md:h-auto md:p-2.5 rounded-full md:rounded-xl bg-slate-50 md:bg-transparent border md:border-transparent border-slate-200/80 flex items-center justify-center md:flex-col text-slate-700 hover:text-[#008080] hover:bg-[#008080]/5 transition-colors cursor-pointer"
              title="Cart"
            >
              <ShoppingCart className="w-5 h-5" />
              <span className="absolute -top-1 -right-1 md:top-1 md:right-1 min-w-4 h-4 px-1 bg-rose-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center tabular-nums shadow-xs">
                {cartCount > 0 ? cartCount : 2}
              </span>
              <span className="text-[10px] font-medium text-slate-500 hidden md:block mt-0.5">
                Cart
              </span>
            </button>

            {/* Mobile Account Icon (2nd action icon on Mobile, right after Cart) */}
            <div ref={accountContainerRef} className="order-2 md:hidden relative">
              <button
                type="button"
                onClick={() => {
                  if (!user) {
                    setMobileMenuOpen(false);
                    setMobileAccountMenuOpen((prev) => !prev);
                  } else {
                    setMobileAccountMenuOpen(false);
                    if (user.role === 'admin') {
                      onNavigatePage('admin', '/admin');
                    } else if (user.role === 'seller') {
                      onNavigatePage('seller-dashboard', '/seller-dashboard');
                    } else {
                      onNavigatePage('customer-dashboard', '/customer-dashboard');
                    }
                  }
                }}
                className={`relative w-9 h-9 sm:w-10 sm:h-10 rounded-full border flex items-center justify-center transition-colors cursor-pointer overflow-hidden ${
                  user
                    ? 'bg-[#008080]/10 border-[#008080]/30 text-[#008080] font-bold text-sm'
                    : 'bg-slate-50 border-slate-200/80 text-slate-700 hover:text-[#008080]'
                }`}
                title={user ? `${user.name} - Account` : 'Account'}
                aria-label="Account"
                aria-expanded={!user ? mobileAccountMenuOpen : undefined}
              >
                {user ? (
                  user.avatar && user.avatar.trim() && !avatarError ? (
                    <OptimizedImage
                      src={user.avatar}
                      alt={user.role === 'seller' ? (user.store_name || user.name) : user.name}
                      sizes="40px"
                      onError={() => setAvatarError(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span>
                      {(user.role === 'seller'
                        ? (user.store_name || user.name || user.email || 'S')
                        : (user.name || user.email || 'U')
                      )
                        .trim()
                        .charAt(0)
                        .toUpperCase()}
                    </span>
                  )
                ) : (
                  <User className="w-5 h-5 text-slate-700" />
                )}
              </button>

              {!user && mobileAccountMenuOpen && (
                <div
                  data-testid="mobile-account-popover"
                  role="menu"
                  aria-label="Account Options"
                  className="absolute right-0 top-full mt-2 w-44 bg-white rounded-2xl shadow-xl border border-slate-200/90 p-2 flex flex-col gap-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-150"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setMobileAccountMenuOpen(false);
                      onOpenAuth('signin');
                    }}
                    className="w-full py-2 px-3 text-xs font-bold text-slate-700 hover:text-[#008080] bg-slate-50 hover:bg-[#008080]/10 rounded-xl border border-slate-200/70 transition-colors cursor-pointer flex items-center gap-2"
                  >
                    <User className="w-3.5 h-3.5 text-[#008080]" />
                    <span>Login</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMobileAccountMenuOpen(false);
                      onOpenAuth('register');
                    }}
                    className="w-full py-2 px-3 text-xs font-bold text-white bg-[#008080] hover:bg-[#006666] rounded-xl transition-colors cursor-pointer flex items-center gap-2 shadow-xs"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-white" />
                    <span>Sign Up</span>
                  </button>
                </div>
              )}
            </div>

            {/* Desktop User Icon / Account button */}
            {user ? (
              <button
                type="button"
                onClick={() => {
                  if (user.role === 'admin') {
                    onNavigatePage('admin', '/admin');
                  } else if (user.role === 'seller') {
                    onNavigatePage('seller-dashboard', '/seller-dashboard');
                  } else {
                    onNavigatePage('customer-dashboard', '/customer-dashboard');
                  }
                }}
                className="md:order-3 p-2 sm:px-3 sm:py-2 text-slate-700 hover:text-[#008080] hover:bg-[#008080]/5 rounded-xl transition-colors cursor-pointer hidden md:flex items-center gap-2 border border-slate-200/80"
                title={`${user.name} - View Dashboard`}
              >
                <div className="w-7 h-7 rounded-full bg-[#008080]/10 text-[#008080] flex items-center justify-center font-bold text-xs overflow-hidden shrink-0 border border-slate-200">
                  {user.avatar && user.avatar.trim() ? (
                    <OptimizedImage src={user.avatar} alt={user.role === 'seller' ? (user.store_name || user.name) : user.name} sizes="32px" className="w-full h-full object-cover" />
                  ) : (
                    (user.role === 'seller' ? (user.store_name || user.name) : user.name).charAt(0).toUpperCase()
                  )}
                </div>
                <div className="hidden lg:flex flex-col text-left">
                  <span className="text-xs font-semibold text-slate-800 leading-tight flex items-center gap-1">
                    {user.role === 'seller' ? (user.store_name || user.name) : user.name.split(' ')[0]}
                    {user.role === 'seller' && <SellerLevelBadge sellerId={user.id} size="xs" />}
                    {user.two_factor_enabled && <Lock className="w-2.5 h-2.5 text-[#008080]" />}
                  </span>
                  <span className="text-[10px] text-slate-500 leading-tight font-mono">
                    {user.role === 'buyer'
                      ? (user.customer_id || 'Customer')
                      : user.role === 'seller'
                      ? (user.shop_id || 'Seller')
                      : 'Super Admin'}
                  </span>
                </div>
              </button>
            ) : (
              <div className="hidden md:flex md:order-3 items-center gap-2">
                <button
                  type="button"
                  onClick={() => onOpenAuth('signin')}
                  className="p-2 sm:px-3 sm:py-2 text-xs font-bold text-slate-700 hover:text-[#008080] hover:bg-[#008080]/5 rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 border border-slate-200/80"
                  title="Sign In"
                >
                  <User className="w-3.5 h-3.5 text-[#008080]" />
                  <span>Login</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  className="p-2 sm:px-3 sm:py-2 text-xs font-bold text-white bg-[#008080] hover:bg-[#006666] rounded-xl transition-colors cursor-pointer flex items-center gap-1.5 shadow-xs"
                  title="Sign Up"
                >
                  <Sparkles className="w-3.5 h-3.5 text-white" />
                  <span>Sign Up</span>
                </button>
              </div>
            )}

          </div>
        </div>

        {/* Mobile Search Bar (Clean Rounded Pill matching reference image) */}
        <div className="mt-3 md:hidden">
          <form
            onSubmit={handleSearchSubmit}
            className="relative flex items-center rounded-full border border-slate-200 bg-slate-50/70 hover:bg-white focus-within:bg-white focus-within:border-[#008080] focus-within:ring-2 focus-within:ring-[#008080]/15 transition-all overflow-hidden"
          >
            <Search className="w-4 h-4 text-slate-400 ml-4 shrink-0 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                onSearch(e.target.value, selectedCategory);
              }}
              placeholder="Search products, brands..."
              className="w-full pl-2.5 pr-4 py-2.5 text-xs text-slate-800 placeholder-slate-400 bg-transparent focus:outline-none"
            />
          </form>
        </div>
      </div>

      {/* Navigation Menu Below Main Row (Shared Dark Teal Bar on Mobile & Desktop) */}
      <nav
        aria-label="Primary Navigation"
        className="bg-gradient-to-r from-[#042f24] via-[#064e3b] to-[#0f766e] shadow-md border-t border-teal-600/30"
      >
        <div className="max-w-[1720px] mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between">
            <div
              ref={navScrollRef}
              data-testid="primary-nav-track"
              onMouseDown={handleNavMouseDown}
              onClickCapture={handleNavClickCapture}
              onWheel={handleNavWheel}
              className={`flex flex-nowrap items-center gap-1 lg:gap-1.5 py-2 overflow-x-auto overflow-y-hidden no-scrollbar touch-pan-x whitespace-nowrap select-none w-full md:w-auto md:overflow-visible ${
                isNavDragging ? 'cursor-grabbing' : 'cursor-grab md:cursor-default'
              }`}
            >
              {navLinks.map((link) => {
                const isActive =
                  activePage === link.id ||
                  (link.id === 'home' && (activePage === '' || activePage === 'home')) ||
                  (link.id === 'blog' && activePage === 'blog-detail');
                return (
                  <button
                    key={link.id}
                    type="button"
                    onClick={() => {
                      onNavigatePage(link.id, link.path);
                    }}
                    className={`shrink-0 px-3 sm:px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                      isActive
                        ? 'text-[#0f766e] bg-white font-black shadow-md'
                        : link.isSpecial
                        ? 'text-white bg-teal-500/30 hover:bg-teal-500/50 border border-teal-400/50 shadow-2xs'
                        : 'text-emerald-100 hover:text-white hover:bg-white/15 border border-transparent'
                    }`}
                  >
                    {link.isSpecial && (
                      <Users2 className={`w-3.5 h-3.5 ${isActive ? 'text-[#0f766e]' : 'text-teal-200'}`} />
                    )}
                    {link.dotColor && !isActive && (
                      <span className={`w-1.5 h-1.5 rounded-full ${link.dotColor === 'bg-teal-500' ? 'bg-teal-300' : link.dotColor} inline-block`} />
                    )}
                    <span>{link.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Quick Segment Highlights */}
            <div className="hidden lg:flex items-center gap-3 text-xs text-emerald-100 font-semibold">
              <span className="flex items-center gap-1 text-emerald-200">
                <Sparkles className="w-3.5 h-3.5 text-emerald-300" />
                Direct Verified Vendors
              </span>
            </div>
          </div>
        </div>
      </nav>

    </header>

    {/* Mobile Side Drawer Panel (opens on 3-bar ≡ click) */}
    {mobileMenuOpen && (
      <div className="md:hidden fixed inset-0 z-50">
        {/* Subtle Backdrop */}
        <div
          className="fixed inset-0 bg-slate-900/35 backdrop-blur-[1px]"
          onClick={() => setMobileMenuOpen(false)}
          aria-hidden="true"
        />

        {/* Left-side White Panel */}
        <div
          ref={drawerRef}
          data-testid="mobile-menu-drawer"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile Menu"
          className="fixed top-0 left-0 bottom-0 z-[60] w-72 max-w-[82vw] bg-white shadow-2xl border-r border-slate-200 flex flex-col animate-in slide-in-from-left duration-200"
        >
          {/* Panel Header with Close (×) button */}
          <div className="flex items-center justify-between px-4 py-3.5 border-b border-slate-100">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-[#008080] text-white flex items-center justify-center shadow-2xs">
                <Store className="w-4 h-4 text-white" />
              </div>
              <span className="text-sm font-black tracking-tight text-slate-900">
                AR <span className="text-[#008080]">Market BD</span>
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="Close Menu"
              title="Close Menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Vertically Stacked Options: Contact Us & Become a Seller only */}
          <div className="p-4 flex flex-col gap-3">
            <button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigatePage('contact', '/contact');
              }}
              className="w-full py-3 px-4 text-sm font-bold text-[#008080] bg-[#008080]/10 hover:bg-[#008080]/20 rounded-xl border border-[#008080]/30 transition-colors cursor-pointer flex items-center gap-2.5 shadow-2xs"
            >
              <PhoneCall className="w-4 h-4 text-[#008080] shrink-0" />
              <span>Contact Us</span>
            </button>

            {!isSellerLoggedIn && (
              <button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigatePage('become-a-seller', '/become-a-seller');
                }}
                className="w-full py-3 px-4 text-sm font-bold text-white bg-[#008080] hover:bg-[#006666] rounded-xl transition-colors cursor-pointer flex items-center gap-2.5 shadow-xs"
              >
                <Store className="w-4 h-4 text-white shrink-0" />
                <span>Become a Seller</span>
              </button>
            )}
          </div>
        </div>
      </div>
    )}
    </>
  );
};
