import React, { useMemo, useState } from 'react';
import {
  Shirt, Smartphone, Home, Sparkles, Activity, Gamepad2, BookOpen, Car,
  ShoppingBag, Wrench, Boxes, Watch, Grid, Search, ArrowRight, Layers,
  CheckCircle2, ChevronRight, PackageCheck, ShoppingCart, Percent, Baby,
  Dumbbell, Utensils, Gift, Hammer, MoreHorizontal, Laptop, Flower2,
} from 'lucide-react';
import { CATEGORIES } from '../data/mockData';
import { OptimizedImage } from '../components/OptimizedImage';

interface CategoriesPageProps {
  onSelectCategory: (categoryName: string) => void;
  onNavigatePage: (pageId: string, urlPath?: string) => void;
}

const CATEGORY_DETAILS: Record<string, {
  description: string;
  icon: React.ElementType;
  productCount: string;
}> = {
  'Fashion & Apparel': { description: 'Trendy fashion for everyone.', icon: Shirt, productCount: '245+ Products' },
  'Electronics & Tech': { description: 'Latest gadgets & electronics.', icon: Laptop, productCount: '320+ Products' },
  'Home & Living': { description: 'Make your home more beautiful.', icon: Home, productCount: '180+ Products' },
  'Beauty & Health': { description: 'Be beautiful, be healthy.', icon: Flower2, productCount: '210+ Products' },
  'Kids & Baby': { description: 'For your little ones.', icon: Baby, productCount: '130+ Products' },
  'Sports & Outdoors': { description: 'Play more, live healthier.', icon: Dumbbell, productCount: '170+ Products' },
  'Books & Stationery': { description: 'Learn, write & grow.', icon: BookOpen, productCount: '120+ Products' },
  'Kitchen & Dining': { description: 'Cook with joy.', icon: Utensils, productCount: '140+ Products' },
  'Gifts & Occasions': { description: 'Perfect gifts for special moments.', icon: Gift, productCount: '100+ Products' },
  'Tools & Hardware': { description: 'Get the right tools.', icon: Hammer, productCount: '110+ Products' },
  'Mobile & Accessories': { description: 'Stay connected always.', icon: Smartphone, productCount: '90+ Products' },
  'Others': { description: 'More categories for you.', icon: MoreHorizontal, productCount: '75+ Products' },
};

const CATEGORY_IMAGE_FALLBACKS = [
  '/assets/images/category_banner_collage_1790625736844.jpg',
  '/assets/images/gadgets_headphones_product_1790256932369.jpg',
  '/assets/images/category_banner_emerald_leaves_1790626963067.jpg',
  '/assets/images/special_offer_gadgets_1790625751144.jpg',
  '/assets/images/seller_welcome_3d_1793354534831.jpg',
  '/assets/images/fashion_sneakers_product_1790256916173.jpg',
  '/assets/images/hero_marketplace_lifestyle_1790625704312.jpg',
  '/assets/images/wholesale_bulk_supplies_1790256947667.jpg',
  '/assets/images/seller_promo_box_1793354552593.jpg',
  '/assets/images/special_offer_emerald_headphones_1790626974829.jpg',
  '/assets/images/hero_mobile_shopping_model_1790628376818.jpg',
  '/assets/images/hero_marketplace_banner_1790256898548.jpg',
];

export const CategoriesPage: React.FC<CategoriesPageProps> = ({
  onSelectCategory,
  onNavigatePage,
}) => {
  const [searchQuery, setSearchQuery] = useState('');

  const categories = useMemo(() => Object.entries(CATEGORY_DETAILS).map(([name, details], index) => {
    const existing = CATEGORIES.find((category) => category.name.toLowerCase() === name.toLowerCase());
    return {
      name,
      ...details,
      image: existing?.image || CATEGORY_IMAGE_FALLBACKS[index],
      count: existing?.itemCount
        ? `${existing.itemCount.toLocaleString()}+ Products`
        : details.productCount,
    };
  }), []);

  const filteredCategories = categories.filter((category) => {
    const query = searchQuery.trim().toLowerCase();
    return !query || category.name.toLowerCase().includes(query) || category.description.toLowerCase().includes(query);
  });

  const handleCategoryClick = (categoryName: string) => {
    onSelectCategory(categoryName);
    onNavigatePage('shop', '/shop');
  };

  return (
    <div className="min-h-screen bg-white pb-12">
      <section className="relative isolate overflow-hidden bg-gradient-to-r from-[#006b61] via-[#008477] to-[#079b8c] px-4 py-6 text-white sm:px-7 sm:py-8 lg:px-10">
        <div className="pointer-events-none absolute -right-12 -top-32 h-[430px] w-[430px] rounded-full border-[24px] border-teal-200/10" />
        <div className="pointer-events-none absolute right-[23%] top-[-190px] h-[430px] w-[430px] rounded-full border-[9px] border-teal-100/20" />
        <div className="pointer-events-none absolute bottom-0 left-0 h-24 w-full bg-gradient-to-t from-[#004f49]/20 to-transparent" />
        <div className="relative mx-auto max-w-[1720px]">
          <div className="mb-5 flex items-center gap-2 text-xs font-semibold text-teal-100 sm:mb-6">
            <button type="button" onClick={() => onNavigatePage('home', '/')} className="inline-flex items-center gap-2 transition hover:text-white">
              <span className="text-base">⌂</span> Home
            </button>
            <ChevronRight className="h-3.5 w-3.5 opacity-70" />
            <span className="text-white">All Categories</span>
          </div>

          <div className="grid items-center gap-7 lg:grid-cols-[1.15fr_0.8fr_1fr] lg:gap-8">
            <div className="relative z-10">
              <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-teal-200/25 bg-teal-300/20 px-3 py-2 text-[11px] font-bold uppercase tracking-wide text-teal-50 sm:text-xs">
                <Grid className="h-4 w-4" /> Marketplace Category
              </div>
              <h1 className="font-display text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-4xl lg:text-[42px]">
                All Marketplace Categories
              </h1>
              <p className="mt-3 max-w-xl border-l-[3px] border-teal-300 pl-3 text-sm leading-6 text-teal-50 sm:text-base">
                Explore our full spectrum of departments across retail stores, from electronics to fashion, home & living and more.
              </p>
            </div>

            <div className="relative hidden h-44 items-center justify-center lg:flex">
              <div className="absolute h-48 w-48 rounded-full border-[12px] border-teal-200/15" />
              <div className="absolute bottom-1 h-20 w-52 rounded-full bg-teal-950/15 blur-xl" />
              <div className="relative flex h-36 w-44 items-center justify-center rounded-[2rem] border border-white/15 bg-white/10 shadow-2xl backdrop-blur-sm">
                <ShoppingCart className="h-28 w-28 text-white drop-shadow-lg" strokeWidth={1.15} />
                <div className="absolute -right-4 top-0 flex h-16 w-16 rotate-[-12deg] items-center justify-center rounded-2xl bg-teal-100 text-4xl font-black text-[#008477] shadow-xl">
                  <Percent className="h-9 w-9" />
                </div>
                <div className="absolute -left-5 bottom-1 flex h-12 w-12 items-center justify-center rounded-xl bg-white/20 text-teal-50 shadow-lg">
                  <ShoppingBag className="h-7 w-7" />
                </div>
              </div>
              <div className="absolute left-2 top-1 text-2xl text-teal-100/70">✦</div>
              <div className="absolute bottom-0 right-3 text-xl text-teal-100/70">✧</div>
            </div>

            <div className="relative z-10 w-full">
              <div className="flex items-center rounded-full border border-white/40 bg-white/15 px-4 py-3.5 shadow-lg backdrop-blur-md transition focus-within:border-white focus-within:bg-white/20 sm:px-5">
                <Search className="mr-3 h-6 w-6 shrink-0 text-white" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search categories (e.g. Fashion, Electronics, Tools)..."
                  aria-label="Search categories"
                  className="w-full min-w-0 bg-transparent text-xs text-white outline-none placeholder:text-teal-50/90 sm:text-sm"
                />
                {searchQuery && (
                  <button type="button" onClick={() => setSearchQuery('')} className="ml-2 text-xs font-bold text-white hover:text-teal-100">
                    Clear
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      <main className="mx-auto max-w-[1720px] px-4 py-6 sm:px-7 sm:py-7 lg:px-10">
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-3 text-base font-extrabold tracking-tight text-slate-900 sm:text-lg">
            <Layers className="h-7 w-7 text-[#079b8c]" />
            <span>Showing {filteredCategories.length} Categories</span>
          </div>
          <div className="flex flex-wrap items-center gap-2 sm:gap-3">
            <span className="inline-flex items-center gap-2 rounded-full border border-teal-600/30 bg-white px-3 py-2 text-[11px] font-bold text-teal-700 sm:px-4 sm:text-xs">
              <CheckCircle2 className="h-4 w-4 fill-teal-700 text-white" /> Verified Vendors
            </span>
            <span className="inline-flex items-center gap-2 rounded-full border border-teal-600/30 bg-white px-3 py-2 text-[11px] font-bold text-teal-700 sm:px-4 sm:text-xs">
              <PackageCheck className="h-4 w-4 text-teal-600" /> Direct Product Filter
            </span>
          </div>
        </div>

        {filteredCategories.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {filteredCategories.map((category) => {
              const Icon = category.icon;
              return (
                <button
                  key={category.name}
                  type="button"
                  onClick={() => handleCategoryClick(category.name)}
                  className="group relative flex min-h-[190px] w-full items-stretch overflow-hidden rounded-[24px] border border-slate-200/80 bg-white p-0 text-left shadow-[0_5px_18px_rgba(15,118,110,0.09)] transition duration-300 hover:-translate-y-1 hover:border-teal-300 hover:shadow-[0_12px_28px_rgba(15,118,110,0.16)] sm:min-h-[202px]"
                >
                  <div className="relative z-10 flex w-[54%] flex-col items-start justify-between p-4 sm:p-5">
                    <div className="inline-flex items-center gap-2 rounded-full bg-[#e8f7f6] px-2.5 py-1.5 text-[10px] font-bold text-[#075b59] sm:text-[11px]">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#d0f0ed] text-[#008b80]">
                        <Icon className="h-4 w-4" />
                      </span>
                      {category.count}
                    </div>
                    <div className="my-2">
                      <h2 className="font-display text-lg font-extrabold leading-[1.12] tracking-tight text-slate-950 transition-colors group-hover:text-[#008b80] sm:text-[19px]">
                        {category.name}
                      </h2>
                      <p className="mt-2 line-clamp-2 text-xs leading-[1.45] text-slate-600 sm:text-[13px]">
                        {category.description}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-2 rounded-full bg-gradient-to-r from-[#079b8c] to-[#008477] px-4 py-2 text-xs font-extrabold text-white shadow-sm transition group-hover:gap-3 group-hover:shadow-md">
                      Explore <ArrowRight className="h-4 w-4" />
                    </span>
                  </div>
                  <div className="absolute bottom-0 right-0 top-0 w-[49%] overflow-hidden rounded-l-[48%] bg-[#dff5f2]">
                    <div className="absolute inset-0 rounded-l-[48%] bg-gradient-to-br from-[#c9f0eb] via-[#eaf9f7] to-white" />
                    <OptimizedImage
                      src={category.image}
                      alt={category.name}
                      className="absolute inset-0 h-full w-full object-cover mix-blend-multiply transition duration-500 group-hover:scale-105"
                    />
                    <div className="pointer-events-none absolute right-3 top-3 h-2 w-2 rounded-full bg-teal-400/50 shadow-[0_0_0_5px_rgba(45,190,173,0.10)]" />
                    <div className="pointer-events-none absolute right-7 top-7 h-1.5 w-1.5 rounded-full bg-teal-500/40" />
                  </div>
                </button>
              );
            })}
          </div>
        ) : (
          <div className="mx-auto max-w-lg rounded-2xl border border-slate-200 bg-white px-6 py-14 text-center shadow-sm">
            <Search className="mx-auto mb-4 h-10 w-10 text-slate-300" />
            <h3 className="text-lg font-bold text-slate-900">No Categories Found</h3>
            <p className="mt-2 text-sm text-slate-500">No matching categories found for “{searchQuery}”. Try another search.</p>
            <button type="button" onClick={() => setSearchQuery('')} className="mt-5 rounded-full bg-[#008477] px-5 py-2.5 text-sm font-bold text-white hover:bg-[#006b61]">
              Reset Category Search
            </button>
          </div>
        )}
      </main>
    </div>
  );
};
