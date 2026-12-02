export type ProductSegment = 'retail' | 'wholesale' | 'import';

export interface ProductColorOption {
  name: string;
  hex: string;
}

export type LevelTierKey = 'unqualified' | 'bronze' | 'silver' | 'gold';

export interface Product {
  id: string;
  title: string;
  segment: ProductSegment;
  category: string;
  price: number;
  originalPrice?: number;
  rating: number;
  reviewsCount: number;
  image: string;
  images?: string[];
  seller: {
    id: string;
    name: string;
    badge: string;
    verified?: boolean;
    location?: string;
    level?: LevelTierKey;
    levelLabel?: string;
    badgeUrl?: string | null;
  };
  moq?: number; // Minimum Order Quantity for wholesale
  originCountry?: string; // For import items
  supplierCity?: string; // For location cascading filters
  supplierCountry?: string; // For supplier location filters
  shippingTime?: string;
  inStock: boolean;
  stock?: number;
  status?: 'active' | 'out_of_stock' | 'draft' | 'archived' | string;
  isTrending?: boolean;
  isBestProduct?: boolean;
  isFeatured?: boolean;
  specialOfferId?: string;
  description: string;
  weight_kg?: number;
  bd_import_cost?: number;
  origin_country?: string;
  packaging_type?: 'per_piece' | 'per_carton';
  unit_weight?: number;
  carton_weight?: number;
  pieces_per_carton?: number;
  unit_cbm?: number;
  carton_cbm?: number;
  cbm_input_mode?: 'direct' | 'dimensions';
  dim_length_cm?: number;
  dim_width_cm?: number;
  dim_height_cm?: number;
  minimum_order_quantity?: number;
  minimum_order_unit?: 'pieces' | 'cartons';
  air_shipping_enabled?: boolean;
  air_calculation_method?: 'kg' | 'cbm' | 'fixed' | null;
  air_rate_per_kg?: number;
  air_rate_per_cbm?: number;
  air_fixed_cost?: number;
  sea_shipping_enabled?: boolean;
  sea_calculation_method?: 'kg' | 'cbm' | 'fixed' | null;
  sea_rate_per_kg?: number;
  sea_rate_per_cbm?: number;
  sea_fixed_cost?: number;
  attributesEnabled?: boolean;
  colors?: ProductColorOption[];
  sizes?: string[];
}

export interface Seller {
  id: string;
  name: string;
  role: string;
  avatar?: string;
  badge: string;
  rating: number;
  totalSales: string;
  responseRate: string;
  joinedYear?: number;
  location: string;
  segment?: ProductSegment;
  productsCount: number;
  salesCount?: number;
  reviewsCount?: number;
  verified?: boolean;
  sellerLevel?: LevelTierKey;
  sellerLevelLabel?: string;
  sellerBadgeUrl?: string | null;
  primaryCategory?: string;
}

export interface Category {
  id: string;
  name: string;
  icon: string;
  image: string;
  itemCount: number;
}

export interface Brand {
  id: string;
  name: string;
  logo: string;
  origin: string;
  productsCount: number;
}

export interface MarketFeedComment {
  id: string;
  userId?: string;
  authorPhone?: string;
  authorEmail?: string;
  status?: 'published' | 'removed' | 'suspended';
  author: {
    id?: string;
    name: string;
    role: string;
    avatar: string;
    sellerLevel?: LevelTierKey;
    sellerLevelLabel?: string;
    sellerBadgeUrl?: string | null;
  };
  content: string;
  timeAgo: string;
}

export interface MarketFeedPost {
  id: string;
  authorId?: string;
  sellerId?: string;
  sellerStatus?: string;
  isLocked?: boolean;
  author: {
    id?: string;
    name: string;
    role: string;
    avatar: string;
    company?: string;
    location?: string;
    sellerLevel?: LevelTierKey;
    sellerLevelLabel?: string;
    sellerBadgeUrl?: string | null;
  };
  title: string;
  preview: string;
  content?: string;
  repliesCount: number;
  likesCount: number;
  timeAgo: string;
  tag: string;
  mediaUrl?: string;
  mediaUrls?: string[];
  mediaType?: 'image' | 'video';
  isLiked?: boolean;
  isFollowing?: boolean;
  isSaved?: boolean;
  sourceType?: 'own' | 'seller' | 'community';
  group?: string; // Optional: The community group where this was originally posted
  status?: 'published' | 'unpublished';
  isPinned?: boolean;
  createdAt?: string;
  comments?: MarketFeedComment[];
}

export type GroupPost = MarketFeedPost;

export interface CartItem {
  product: Product;
  quantity: number;
  selectedColor?: string;
  selectedSize?: string;
  selectedShippingMethod?: 'air' | 'sea';
  variantKey?: string;
}

export interface Review {
  id: string;
  user_id: string;
  user_name?: string;
  product_id: string;
  product_title?: string;
  seller_id?: string;
  seller_name?: string;
  seller_store_name?: string;
  seller_level?: LevelTierKey;
  seller_level_label?: string;
  seller_badge_url?: string | null;
  order_id: string;
  rating: number;
  comment?: string;
  image_urls?: string[];
  status?: 'published' | 'unpublished';
  seller_reply?: string;
  seller_reply_at?: string;
  admin_reply?: string;
  admin_reply_at?: string;
  created_at: string;
  updated_at: string;
}
