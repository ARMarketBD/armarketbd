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
import { ThemeToggle } from './ThemeToggle';
import { Button } from './ui/button';
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from './ui/input-group';
import { Sheet, SheetContent, SheetTitle } from './ui/sheet';
import { NativeSelect, NativeSelectOption } from './ui/native-select';
import { Input } from './ui/input';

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
    { id: 'retail', label: 'Retail', path: '/retail', altPath: 'retail.html', dotColor: 'bg-success' },
    { id: 'wholesale', label: 'Wholesale', path: '/wholesale', altPath: 'wholesale.html', dotColor: 'bg-warning' },
    { id: 'import', label: 'Import', path: '/import', altPath: 'import.html', dotColor: 'bg-brand-foreground/70' },
    { id: 'sellers', label: 'Sellers', path: '/sellers' },
    { id: 'market-feed', label: 'Market Feed', path: '/market-feed', isSpecial: true },
  ];

  return (
    <>
    <header ref={headerRef} className="sticky top-0 z-40 w-full bg-card shadow-[0_2px_12px_rgba(0,128,128,0.06)] border-b border-border">
      {/* Top Banner Bar for Trust / Multi-Vendor highlight */}
      <div className="bg-brand-accent text-brand-foreground text-xs py-1.5 px-4 sm:px-6 lg:px-8 hidden md:block">
        <div className="max-w-[1720px] mx-auto flex items-center justify-between">
          <div className="flex items-center gap-6">
            <span className="flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5" />
              Direct Global Shipping & Customs Cleared Imports
            </span>
            <span className="text-brand-foreground/80">|</span>
            <span className="flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" />
              AR Market BD · Verified Wholesale Factory Pricing Available
            </span>
          </div>
          <div className="flex items-center gap-4 text-brand-foreground/90">
            {!user && (
              <>
                <Button
                  onClick={() => onNavigatePage('become-a-seller', '/become-a-seller')}
                  variant="ghost" size="sm"
                >
                  Become a Seller
                </Button>
                <span>·</span>
              </>
            )}
            <Button
              onClick={() => onNavigatePage('market-feed', '/market-feed')}
              variant="ghost" size="sm"
            >
              <Users2 data-icon="inline-start" /> Market Feed
            </Button>
          </div>
        </div>
      </div>

      {/* Main Navbar Row */}
      <div className="max-w-[1720px] mx-auto px-4 sm:px-6 lg:px-8 py-3.5">
        <div className="flex items-center justify-between gap-4 lg:gap-8">
          {/* Logo on Left: AR Market BD or Custom Storefront Logo */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Mobile menu toggle moved beside the logo on the left */}
            <Button
              type="button"
              onClick={() => {
                setMobileAccountMenuOpen(false);
                setMobileMenuOpen((prev) => !prev);
              }}
              variant="ghost" size="icon-sm" className="md:hidden"
              title="Toggle Menu"
              aria-label="Toggle Menu"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X /> : <Menu />}
            </Button>
            <Button variant="plain" size="plain"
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
                  <div className="w-10 h-10 rounded-xl bg-primary text-primary-foreground flex items-center justify-center font-bold text-xl shadow-md group-hover:bg-primary/90 transition-colors">
                    <Store className="w-5 h-5 text-primary-foreground" />
                  </div>
                  <div className="flex flex-col">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xl font-bold tracking-tight text-foreground group-hover:text-primary transition-colors leading-none font-display">
                        AR <span className="text-primary">Market BD</span>
                      </span>
                    </div>
                    <span className="hidden md:block text-2xs uppercase font-semibold text-muted-foreground tracking-wider mt-0.5">
                      Multi-Vendor Marketplace
                    </span>
                    <span className="block md:hidden text-2xs font-semibold text-muted-foreground tracking-normal mt-0.5">
                      Buy • Sell • Grow Together
                    </span>
                  </div>
                </>
              )}
            </Button>
          </div>

          {/* Large Search Bar in the Middle */}
          <div className="flex-1 max-w-2xl mx-auto hidden md:block">
            <form onSubmit={handleSearchSubmit}>
              <InputGroup className="h-11">
                <InputGroupAddon className="self-stretch border-r border-border py-0 pr-0">
                  <NativeSelect
                    aria-label="Search in"
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    size="sm"
                  >
                    <NativeSelectOption value="All">All Segments</NativeSelectOption>
                    <NativeSelectOption value="Retail">Retail Store</NativeSelectOption>
                    <NativeSelectOption value="Wholesale">Wholesale (B2B)</NativeSelectOption>
                    <NativeSelectOption value="Import">Direct Imports</NativeSelectOption>
                    <NativeSelectOption value="Fashion">Fashion</NativeSelectOption>
                    <NativeSelectOption value="Electronics">Electronics</NativeSelectOption>
                  </NativeSelect>
                </InputGroupAddon>
                <InputGroupInput
                  type="text"
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    onSearch(e.target.value, selectedCategory);
                  }}
                  placeholder="Search across Retail, Wholesale MOQs, Foreign Imports, and brands..."
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton type="submit" variant="default" size="sm" title="Search">
                    <Search data-icon="inline-start" />
                    <span className="hidden lg:inline">Search</span>
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
            </form>
          </div>

          {/* Right Icons: Wishlist, Cart, User on Desktop; Cart, Account, 3-bar Menu on Mobile */}
          <div className="flex items-center gap-1.5 sm:gap-3">
            {/* Desktop Wishlist Icon */}
            <Button variant="plain" size="plain"
              type="button"
              onClick={onOpenWishlist}
              className="md:order-1 relative p-2.5 text-foreground hover:text-primary hover:bg-primary/5 rounded-xl transition-colors cursor-pointer hidden md:flex flex-col items-center"
              title="Wishlist"
            >
              <Heart className="w-5 h-5" />
              {wishlistCount > 0 && (
                <span className="absolute top-1 right-1 w-4 h-4 bg-destructive text-destructive-foreground text-2xs font-bold rounded-full flex items-center justify-center tabular-nums shadow-xs">
                  {wishlistCount}
                </span>
              )}
              <span className="text-2xs font-medium text-muted-foreground mt-0.5">
                Wishlist
              </span>
            </Button>

            {/* Cart Icon (1st action icon on Mobile; 2nd on Desktop) */}
            <Button variant="plain" size="plain"
              type="button"
              onClick={onOpenCart}
              aria-label="Cart"
              className="order-1 md:order-2 relative flex flex-col items-center rounded-xl p-2 text-foreground transition-colors hover:bg-primary/5 hover:text-primary md:p-2.5"
              title="Cart"
            >
              <ShoppingCart className="size-5" />
              <span className="absolute -top-1 -right-1 md:top-1 md:right-1 min-w-4 h-4 px-1 bg-destructive text-destructive-foreground text-2xs font-bold rounded-full flex items-center justify-center tabular-nums shadow-xs">
                {cartCount > 0 ? cartCount : 2}
              </span>
              <span className="text-2xs font-medium text-muted-foreground hidden md:block mt-0.5">
                Cart
              </span>
            </Button>

            <ThemeToggle className="order-1 md:order-2" />

            {/* Mobile Account Icon (2nd action icon on Mobile, right after Cart) */}
            <div ref={accountContainerRef} className="order-2 md:hidden relative">
              <Button variant="plain" size="plain"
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
                    ? 'bg-primary/10 border-primary/30 text-primary font-bold text-sm'
                    : 'bg-muted border-border text-foreground hover:text-primary'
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
                  <User className="w-5 h-5 text-foreground" />
                )}
              </Button>

              {!user && mobileAccountMenuOpen && (
                <div
                  data-testid="mobile-account-popover"
                  role="menu"
                  aria-label="Account Options"
                  className="absolute right-0 top-full mt-2 w-44 bg-card rounded-2xl shadow-xl border border-border p-2 flex flex-col gap-1.5 z-50 animate-in fade-in slide-in-from-top-1 duration-150"
                >
                  <Button
                    type="button"
                    onClick={() => {
                      setMobileAccountMenuOpen(false);
                      onOpenAuth('signin');
                    }}
                    variant="outline" className="w-full"
                  >
                    <User data-icon="inline-start" />
                    <span>Login</span>
                  </Button>
                  <Button
                    type="button"
                    onClick={() => {
                      setMobileAccountMenuOpen(false);
                      onOpenAuth('register');
                    }}
                    className="w-full"
                  >
                    <Sparkles data-icon="inline-start" />
                    <span>Sign Up</span>
                  </Button>
                </div>
              )}
            </div>

            {/* Desktop User Icon / Account button */}
            {user ? (
              <Button variant="plain" size="plain"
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
                className="md:order-3 p-2 sm:px-3 sm:py-2 text-foreground hover:text-primary hover:bg-primary/5 rounded-xl transition-colors cursor-pointer hidden md:flex items-center gap-2 border border-border"
                title={`${user.name} - View Dashboard`}
              >
                <div className="w-7 h-7 rounded-full bg-primary/10 text-primary flex items-center justify-center font-bold text-xs overflow-hidden shrink-0 border border-border">
                  {user.avatar && user.avatar.trim() ? (
                    <OptimizedImage src={user.avatar} alt={user.role === 'seller' ? (user.store_name || user.name) : user.name} sizes="32px" className="w-full h-full object-cover" />
                  ) : (
                    (user.role === 'seller' ? (user.store_name || user.name) : user.name).charAt(0).toUpperCase()
                  )}
                </div>
                <div className="hidden lg:flex flex-col text-left">
                  <span className="text-xs font-semibold text-foreground leading-tight flex items-center gap-1">
                    {user.role === 'seller' ? (user.store_name || user.name) : user.name.split(' ')[0]}
                    {user.role === 'seller' && <SellerLevelBadge sellerId={user.id} size="xs" />}
                    {user.two_factor_enabled && <Lock className="w-2.5 h-2.5 text-primary" />}
                  </span>
                  <span className="text-2xs text-muted-foreground leading-tight font-mono">
                    {user.role === 'buyer'
                      ? (user.customer_id || 'Customer')
                      : user.role === 'seller'
                      ? (user.shop_id || 'Seller')
                      : 'Super Admin'}
                  </span>
                </div>
              </Button>
            ) : (
              <div className="hidden md:flex md:order-3 items-center gap-2">
                <Button
                  type="button"
                  onClick={() => onOpenAuth('signin')}
                  variant="outline"
                  title="Sign In"
                >
                  <User data-icon="inline-start" />
                  <span>Login</span>
                </Button>
                <Button
                  type="button"
                  onClick={() => onOpenAuth('register')}
                  title="Sign Up"
                >
                  <Sparkles data-icon="inline-start" />
                  <span>Sign Up</span>
                </Button>
              </div>
            )}

          </div>
        </div>

        {/* Mobile Search Bar (Clean Rounded Pill matching reference image) */}
        <div className="mt-3 md:hidden">
          <form
            onSubmit={handleSearchSubmit}
            className="relative flex items-center rounded-full border border-border bg-muted hover:bg-card focus-within:bg-card focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/15 transition-all overflow-hidden"
          >
            <Search className="w-4 h-4 text-muted-foreground ml-4 shrink-0 pointer-events-none" />
            <Input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                onSearch(e.target.value, selectedCategory);
              }}
              placeholder="Search products, brands..."
              className="h-auto border-0 px-0 shadow-none focus-visible:ring-0 dark:bg-transparent w-full pl-2.5 pr-4 py-2.5 text-xs text-foreground placeholder:text-muted-foreground bg-transparent focus:outline-none"
            />
          </form>
        </div>
      </div>

      {/* Navigation Menu Below Main Row (Shared Dark Teal Bar on Mobile & Desktop) */}
      <nav
        aria-label="Primary Navigation"
        className="bg-gradient-to-r from-brand via-brand to-brand-accent shadow-md border-t border-primary/30"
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
                  <Button variant="plain" size="plain"
                    key={link.id}
                    type="button"
                    onClick={() => {
                      onNavigatePage(link.id, link.path);
                    }}
                    className={`shrink-0 px-3 sm:px-3.5 py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                      isActive
                        ? 'text-primary bg-card font-bold shadow-md'
                        : link.isSpecial
                        ? 'text-brand-foreground bg-primary/30 hover:bg-primary/50 border border-brand-foreground/30 shadow-2xs'
                        : 'text-brand-foreground/90 hover:text-brand-foreground hover:bg-brand-foreground/15 border border-transparent'
                    }`}
                  >
                    {link.isSpecial && (
                      <Users2 className={`w-3.5 h-3.5 ${isActive ? 'text-primary' : 'text-brand-foreground/80'}`} />
                    )}
                    {link.dotColor && !isActive && (
                      <span className={`w-1.5 h-1.5 rounded-full ${link.dotColor === 'bg-primary' ? 'bg-brand-foreground/70' : link.dotColor} inline-block`} />
                    )}
                    <span>{link.label}</span>
                  </Button>
                );
              })}
            </div>

            {/* Quick Segment Highlights */}
            <div className="hidden lg:flex items-center gap-3 text-xs text-brand-foreground/90 font-semibold">
              <span className="flex items-center gap-1 text-brand-foreground/80">
                <Sparkles className="w-3.5 h-3.5 text-brand-foreground/80" />
                Direct Verified Vendors
              </span>
            </div>
          </div>
        </div>
      </nav>

    </header>

    {/* Mobile Side Drawer Panel (opens on 3-bar ≡ click) */}
    {mobileMenuOpen && (
      <Sheet open onOpenChange={(open) => !open && setMobileMenuOpen(false)}>
        <SheetContent
          ref={drawerRef}
          data-testid="mobile-menu-drawer"
          aria-label="Mobile Menu"
          side="left"
          showCloseButton={false}
          aria-describedby={undefined}
          className="p-0 top-0 bottom-0 data-[side=left]:w-72 data-[side=left]:sm:max-w-[82vw] border-r gap-0 overflow-y-auto md:hidden"
        >
          <SheetTitle className="sr-only">Mobile Menu</SheetTitle>
          {/* Panel Header with Close (×) button */}
          <div className="flex items-center justify-between px-4 py-3.5 border-b border-border">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-primary text-primary-foreground flex items-center justify-center shadow-2xs">
                <Store className="w-4 h-4 text-primary-foreground" />
              </div>
              <span className="text-sm font-bold tracking-tight text-foreground">
                AR <span className="text-primary">Market BD</span>
              </span>
            </div>
            <Button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              variant="ghost" size="icon-sm"
              aria-label="Close Menu"
              title="Close Menu"
            >
              <X />
            </Button>
          </div>

          {/* Vertically Stacked Options: Contact Us & Become a Seller only */}
          <div className="p-4 flex flex-col gap-3">
            <Button
              type="button"
              onClick={() => {
                setMobileMenuOpen(false);
                onNavigatePage('contact', '/contact');
              }}
              variant="outline" size="lg" className="w-full"
            >
              <PhoneCall data-icon="inline-start" />
              <span>Contact Us</span>
            </Button>

            {!isSellerLoggedIn && (
              <Button
                type="button"
                onClick={() => {
                  setMobileMenuOpen(false);
                  onNavigatePage('become-a-seller', '/become-a-seller');
                }}
                size="lg" className="w-full"
              >
                <Store data-icon="inline-start" />
                <span>Become a Seller</span>
              </Button>
            )}
          </div>
        </SheetContent>
      </Sheet>
    )}
    </>
  );
};
