import { secureFetch } from './authApi';
import heroMarketplaceImg from '../assets/images/hero_marketplace_lifestyle_1790625704312.jpg';
import heroMobileModelImg from '../assets/images/hero_mobile_shopping_model_1790628376818.jpg';
import sobaiAvatarImg from '../assets/images/sobai_ai_robot_avatar_1790625723414.jpg';

export interface MainSliderItem {
  id: string;
  badge: string;
  title: string;
  desktopTitle: string;
  subheading: string;
  description: string;
  imageUrl: string;
  ctaText: string;
  ctaLink?: string;
  themeBg?: string;
  desktopBg?: string;
  isActive: boolean;
  createdAt: string;
}

export interface SideBannerItem {
  id: string;
  badge: string;
  title: string;
  subtitle: string;
  description: string;
  imageUrl: string;
  ctaText: string;
  ctaLink?: string;
  badgeColor?: string;
  isActive: boolean;
  createdAt: string;
}

export interface CategoryBannerItem {
  id: string;
  imageUrl: string;
  isActive: boolean;
  createdAt: string;
}

export const SLIDERS_UPDATED_EVENT = 'armarket_sliders_updated';

const DEFAULT_MAIN_SLIDERS: MainSliderItem[] = [
  {
    id: 'main-1',
    badge: 'AR Market BD',
    title: 'Biggest Deals On Your Favourite Products',
    desktopTitle: 'Your Trusted Multi-Vendor Marketplace',
    subheading: 'Retail • Wholesale • Import',
    description:
      'Connecting retail shoppers, wholesale buyers, and verified importers with guaranteed quality, tiered factory MOQ, and fast dispatch across Bangladesh.',
    imageUrl: heroMarketplaceImg,
    ctaText: 'Shop Now',
    ctaLink: '/shop',
    themeBg: 'from-[#042f24] via-[#064e3b] to-[#0f766e]',
    desktopBg: 'from-[#e6f4f1] via-[#f0fdf4] to-[#ccfbf1]/80',
    isActive: true,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'main-2',
    badge: 'B2B Wholesale Hub',
    title: 'Factory Direct Sourcing & Bulk Tiers',
    desktopTitle: 'Wholesale Bulk Sourcing & Tiered MOQ',
    subheading: 'Direct Factory Prices',
    description:
      'Save up to 45% on bulk lots with verified factory sellers, custom OEM specifications, and transparent freight container booking across Bangladesh.',
    imageUrl: 'https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?auto=format&fit=crop&q=80&w=1200',
    ctaText: 'Shop Wholesale',
    ctaLink: '/wholesale',
    themeBg: 'from-[#042f24] via-[#064e3b] to-[#0f766e]',
    desktopBg: 'from-[#fef3c7] via-[#fffbeb] to-[#f0fdf4]',
    isActive: true,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'main-3',
    badge: 'Worldwide Imports',
    title: 'Curated Direct Imports Pre-Cleared',
    desktopTitle: 'Curated Direct Imports Pre-Cleared',
    subheading: 'Europe • Japan • South Korea',
    description:
      'Certified luxury electronics, precision smartwatches, and beauty skincare with pre-cleared customs and rapid 3–7 business day express delivery.',
    imageUrl: heroMobileModelImg,
    ctaText: 'Browse Imports',
    ctaLink: '/import',
    themeBg: 'from-[#042f24] via-[#064e3b] to-[#0f766e]',
    desktopBg: 'from-[#e0e7ff] via-[#f0fdfa] to-[#ccfbf1]',
    isActive: true,
    createdAt: new Date().toISOString(),
  },
];

const DEFAULT_SIDE_BANNERS: SideBannerItem[] = [
  {
    id: 'side-1',
    badge: 'AI ASSISTANT',
    title: 'Your Smart Shopping Assistant',
    subtitle: 'Meet Sobai AI',
    description: 'Need help finding deals, wholesale bulk pricing, or tracking import parcels?',
    imageUrl: sobaiAvatarImg,
    ctaText: 'Chat Now',
    ctaLink: 'chat-ai',
    badgeColor: '#0f766e',
    isActive: true,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'side-2',
    badge: 'FLASH MEGA DEAL',
    title: 'Up to 50% Off Electronics',
    subtitle: 'Verified Sellers',
    description: 'Top rated studio headphones, road run sneakers & smartwatches on sale now.',
    imageUrl: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&q=80&w=500',
    ctaText: 'Explore Deals',
    ctaLink: '/special-offers',
    badgeColor: '#d97706',
    isActive: true,
    createdAt: new Date().toISOString(),
  },
];

type BannerKind = 'main' | 'side' | 'category';

/** Images bundled with the storefront, named by the default banners in database/drizzle.ts. */
const BUNDLED_IMAGES: Record<string, string> = {
  'default:hero-marketplace': heroMarketplaceImg,
  'default:hero-mobile': heroMobileModelImg,
  'default:sobai-avatar': sobaiAvatarImg,
};

export interface HomepageBanners {
  main: MainSliderItem[];
  side: SideBannerItem[];
  category: CategoryBannerItem[];
}

function fromServer(banners: Record<BannerKind, any[]>): HomepageBanners {
  const image = (url: string) => BUNDLED_IMAGES[url] || url;
  return {
    main: banners.main.map((b) => {
      const original = DEFAULT_MAIN_SLIDERS.find((d) => d.id === b.id);
      return { ...b, imageUrl: image(b.imageUrl), themeBg: original?.themeBg, desktopBg: original?.desktopBg };
    }),
    side: banners.side.map((b) => ({ ...b, subtitle: b.subheading, imageUrl: image(b.imageUrl) })),
    category: banners.category.map((b) => ({ ...b, imageUrl: image(b.imageUrl) })),
  };
}

/** Sends a bundled image back under its stable name, because its built file name changes with each release. */
function toServer(input: Record<string, unknown>): Record<string, unknown> {
  const { subtitle, ...rest } = input;
  const bundled = Object.entries(BUNDLED_IMAGES).find(([, url]) => url === input.imageUrl);
  return {
    ...rest,
    ...(subtitle !== undefined ? { subheading: subtitle } : {}),
    ...(bundled ? { imageUrl: bundled[0] } : {}),
  };
}

async function request(path: string, method = 'GET', body?: Record<string, unknown>): Promise<any> {
  const res = await secureFetch(path, { method, ...(body ? { body: JSON.stringify(toServer(body)) } : {}) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) throw new Error(data.error || 'Could not reach the server. Please try again.');
  return data;
}

class SliderService {
  // Shown until the server answers, and kept if it cannot be reached.
  private banners: HomepageBanners = { main: DEFAULT_MAIN_SLIDERS, side: DEFAULT_SIDE_BANNERS, category: [] };
  private loading: Promise<void> | null = null;

  getMainSliders(): MainSliderItem[] {
    return this.banners.main;
  }

  getSideBanners(): SideBannerItem[] {
    return this.banners.side;
  }

  getCategoryBanners(): CategoryBannerItem[] {
    return this.banners.category;
  }

  /** Loads the active banners once per visit. Homepage sections share the same request. */
  load(refresh = false): Promise<void> {
    if (!this.loading || refresh) {
      this.loading = (async () => {
        try {
          const res = await fetch('/api/homepage-banners');
          const data = await res.json();
          if (!res.ok || !data.success) throw new Error(data.error);
          this.banners = fromServer(data.banners);
          window.dispatchEvent(new Event(SLIDERS_UPDATED_EVENT));
        } catch {
          this.loading = null; // Try again the next time a section is shown.
        }
      })();
    }
    return this.loading;
  }

  /** Every banner, including hidden ones. Admin only. */
  async listAll(): Promise<HomepageBanners> {
    return fromServer((await request('/api/admin/homepage-banners')).banners);
  }

  async add(kind: BannerKind, item: Record<string, unknown>): Promise<void> {
    await request(`/api/admin/homepage-banners/${kind}`, 'POST', item);
    void this.load(true);
  }

  async update(id: string, changes: Record<string, unknown>): Promise<void> {
    await request(`/api/admin/homepage-banners/${encodeURIComponent(id)}`, 'PATCH', changes);
    void this.load(true);
  }

  async remove(id: string): Promise<void> {
    await request(`/api/admin/homepage-banners/${encodeURIComponent(id)}`, 'DELETE');
    void this.load(true);
  }
}

export const sliderService = new SliderService();
