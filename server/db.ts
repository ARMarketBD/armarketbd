import fs from 'fs';
import path from 'path';
import bcrypt from 'bcryptjs';

export interface KycData {
  nid_front_url?: string;
  nid_back_url?: string;
  trade_license_url?: string;
  photo_url?: string;
  present_address?: string;
  permanent_address?: string;
  submitted_at?: string;
  updated_at?: string;
}

export interface NotificationItem {
  id: string;
  title?: string;
  message: string;
  type: 'info' | 'success' | 'warning' | 'error';
  read: boolean;
  created_at: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: 'buyer' | 'seller' | 'admin';
  is_verified: boolean;
  verification_token: string | null;
  verification_token_expires: string | null;
  reset_token_hash: string | null;
  reset_token_expires: string | null;
  refresh_token_hash: string | null;
  two_factor_secret: string | null;
  two_factor_temp_secret?: string | null;
  two_factor_enabled: boolean;
  seller_status?: 'unverified' | 'pending' | 'approved' | 'suspended' | 'rejected' | 'need_docs';
  business_type?: 'Retailer' | 'Wholesaler' | 'Importer' | string;
  shop_id?: string;
  customer_id?: string;
  kyc_data?: KycData;
  store_name?: string;
  store_description?: string;
  phone?: string;
  avatar?: string;
  cover_photo?: string;
  address?: string;
  bio?: string;
  is_locked?: boolean;
  lock_reason?: string;
  notifications?: NotificationItem[];
  admin_type?: 'super_admin' | 'employee' | 'general_admin';
  permissions?: string[];
  seller_commission_percent?: number;
  seller_commission_active?: boolean;
  cart?: any[];
  wishlist?: string[];
  addresses?: any[];
  payment_methods?: any[];
  tickets?: any[];
  following_sellers?: any[];
  reviews?: any[];
  joined_groups?: any[];
  posts?: any[];
  cashback_balance?: number;
  reward_points?: number;
  created_at: string;
  updated_at: string;
}

export interface Product {
  id: string;
  seller_id: string;
  seller_name?: string;
  title: string;
  description: string;
  price: number;
  old_price?: number;
  category: string;
  stock: number;
  status: 'active' | 'draft' | 'archived';
  image_url?: string;
  video_url?: string;
  vendor_type?: 'Retailer' | 'Wholesaler' | 'Importer';
  sku?: string;
  brand?: string;
  badge?: string;
  is_featured?: boolean;
  special_offer_id?: string;
  weight_kg?: number;
  moq?: number;
  country_source?: string;
  import_cost_bdt?: number;
  supplier_location?: string;
  meta_title?: string;
  meta_keywords?: string;
  meta_description?: string;
  courier_status?: 'locked' | 'ready_for_delivery' | 'shipped';
  created_at: string;
  updated_at: string;
}

export interface OrderItem {
  product_id: string;
  title: string;
  quantity: number;
  price: number;
  seller_id: string;
  shop_id?: string;
}

export interface Order {
  id: string;
  buyer_id: string;
  buyer_name: string;
  buyer_customer_id?: string;
  buyer_phone?: string;
  buyer_address?: string;
  buyer_district?: string;
  items: OrderItem[];
  total_amount: number;
  sale_amount?: number;
  marketplace_commission_type?: 'seller' | 'category' | 'platform' | 'none';
  marketplace_commission_percent?: number;
  marketplace_commission_amount?: number;
  cod_fee?: number;
  cod_commission_amount?: number;
  seller_earnings?: number;
  is_cod?: boolean;
  payment_method?: string;
  paymentMethod?: string;
  payment_gateway?: string;
  paymentGateway?: string;
  is_advance_paid?: boolean;
  requires_advance?: boolean;
  advance_percent?: number;
  advance_amount?: number;
  advanceAmount?: number;
  paid_amount?: number;
  paidAmount?: number;
  due_amount?: number;
  dueAmount?: number;
  payment_choice?: 'advance' | 'full' | string;
  paymentChoice?: 'advance' | 'full' | string;
  sender_number?: string;
  senderNumber?: string;
  payment_sender_account?: string;
  paymentSenderAccount?: string;
  sender_phone?: string;
  senderPhone?: string;
  transaction_id?: string;
  transactionId?: string;
  trx_id?: string;
  trxId?: string;
  payment_status?:
    | 'advance_pending'
    | 'advance_verified'
    | 'full_verified'
    | 'rejected'
    | 'cod_pending'
    | string;
  payment_verified_at?: string;
  payment_verified_by?: string;
  order_segment?: 'retail' | 'wholesale' | 'import' | string;
  coupon_code?: string;
  couponCode?: string;
  coupon_discount?: number;
  couponDiscount?: number;
  applied_discount?: number;
  is_free_shipping?: boolean;
  isFreeShipping?: boolean;
  coupon_funded_by?: string;
  courier_dispatch?: any;
  ivr_status?:
    | 'pending'
    | 'calling'
    | 'confirmed'
    | 'cancelled'
    | 'unanswered'
    | 'busy'
    | 'failed'
    | 'manual_review_needed'
    | string;
  ivr_attempts?: number;
  ivr_last_call?: string;
  ivr_next_retry?: string;
  ivr_call_id?: string;
  ivr_notes?: string;
  cancellation_reason?: string;
  status_history?: {
    ordered_at?: string;
    confirmed_at?: string;
    processing_at?: string;
    shipped_at?: string;
    delivered_at?: string;
    cancelled_at?: string;
    [key: string]: string | undefined;
  };
  status:
    | 'pending'
    | 'confirmed'
    | 'processing'
    | 'packing'
    | 'import_processing'
    | 'awaiting_bangladesh_shipment'
    | 'ready_for_shipment'
    | 'ready_for_bangladesh_delivery'
    | 'shipped'
    | 'delivered'
    | 'completed'
    | 'cancelled'
    | 'manual_review_needed'
    | string;
  created_at: string;
  updated_at: string;
}

const DATA_DIR = path.resolve(process.cwd(), 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const PRODUCTS_FILE = path.join(DATA_DIR, 'products.json');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');
const COMMISSION_FILE = path.join(DATA_DIR, 'commission_settings.json');

// In-memory caches synced to disk
let users: User[] = [];
let products: Product[] = [];
let orders: Order[] = [];
let commissionSettings: any = null;

function saveCommissionToDisk() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(COMMISSION_FILE, JSON.stringify(commissionSettings, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error saving commission settings to disk:', err);
  }
}

/**
 * Generate a sequential auto-increment Customer ID:
 * Format: CUST-10001, CUST-10002, CUST-10003, CUST-10004 ...
 */
export function generateCustomerId(): string {
  let highestNum = 10000;
  for (const u of users) {
    if (u.customer_id && u.customer_id.startsWith('CUST-')) {
      const parts = u.customer_id.split('-');
      if (parts.length === 2) {
        const num = parseInt(parts[1], 10);
        if (!isNaN(num) && num > highestNum) {
          highestNum = num;
        }
      }
    }
  }
  const nextNum = highestNum + 1;
  return `CUST-${nextNum}`;
}

/**
 * Generate a unique Sequential Role-Based Shop ID:
 * - Retailer: RTL-10001, RTL-10002...
 * - Wholesaler: WHS-10001, WHS-10002...
 * - Importer: IMP-10001, IMP-10002...
 */
export function generateShopId(businessType?: string): string {
  let prefix = 'RTL';
  const type = (businessType || '').toLowerCase();
  if (type.includes('wholesal')) {
    prefix = 'WHS';
  } else if (type.includes('import')) {
    prefix = 'IMP';
  } else {
    prefix = 'RTL';
  }

  let highestNum = 10000;
  for (const u of users) {
    if (u.shop_id && u.shop_id.startsWith(`${prefix}-`)) {
      const parts = u.shop_id.split('-');
      if (parts.length === 2) {
        const num = parseInt(parts[1], 10);
        if (!isNaN(num) && num > highestNum) {
          highestNum = num;
        }
      }
    }
  }
  return `${prefix}-${highestNum + 1}`;
}

function saveUsersToDisk() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(USERS_FILE, JSON.stringify(users, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error saving users to disk:', err);
  }
}

function saveProductsToDisk() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(PRODUCTS_FILE, JSON.stringify(products, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error saving products to disk:', err);
  }
}

function saveOrdersToDisk() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(ORDERS_FILE, JSON.stringify(orders, null, 2), 'utf-8');
  } catch (err) {
    console.error('Error saving orders to disk:', err);
  }
}

function ensureStorage() {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }

    // 1. Users Initialization
    if (fs.existsSync(USERS_FILE)) {
      const data = fs.readFileSync(USERS_FILE, 'utf-8');
      users = JSON.parse(data);
    } else {
      users = [];
    }

    const defaultPasswordHash = bcrypt.hashSync('Password123!', 12);
    const now = new Date().toISOString();

    // Ensure demo buyer exists
    const existingDemoBuyer = users.find((u) => u.email === 'alex@armarketbd.com');
    if (!existingDemoBuyer) {
      users.push({
        id: 'usr_demo_buyer',
        name: 'Alex Merchant',
        email: 'alex@armarketbd.com',
        customer_id: 'CUST-10001',
        password_hash: defaultPasswordHash,
        role: 'buyer',
        is_verified: true,
        verification_token: null,
        verification_token_expires: null,
        reset_token_hash: null,
        reset_token_expires: null,
        refresh_token_hash: null,
        two_factor_secret: null,
        two_factor_enabled: false,
        phone: '+1 (555) 234-5678',
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
        address: '142 Market Street, San Francisco, CA',
        bio: 'Avid tech enthusiast and conscious organic goods consumer.',
        created_at: now,
        updated_at: now,
      });
    } else {
      if (!existingDemoBuyer.customer_id) existingDemoBuyer.customer_id = 'CUST-10001';
    }

    // Ensure armarket super admin exists (Requirement: admin@armarket.com / Admin@2026#Secure)
    const armarketAdminHash = bcrypt.hashSync('Admin@2026#Secure', 12);
    const existingArmarketAdmin = users.find((u) => u.email.toLowerCase() === 'admin@armarket.com');
    if (!existingArmarketAdmin) {
      users.push({
        id: 'usr_armarket_super_admin',
        name: 'AR Super Admin',
        email: 'admin@armarket.com',
        password_hash: armarketAdminHash,
        role: 'admin',
        is_verified: true,
        verification_token: null,
        verification_token_expires: null,
        reset_token_hash: null,
        reset_token_expires: null,
        refresh_token_hash: null,
        two_factor_secret: null,
        two_factor_enabled: false,
        phone: '+880 1711-000001',
        avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
        address: 'AR Market BD Headquarters, Dhaka, Bangladesh',
        bio: 'Super Administrator & Chief Marketplace Security Officer for AR Market BD.',
        created_at: now,
        updated_at: now,
      });
    } else {
      existingArmarketAdmin.role = 'admin';
      existingArmarketAdmin.is_verified = true;
      if (!existingArmarketAdmin.password_hash || !bcrypt.compareSync('Admin@2026#Secure', existingArmarketAdmin.password_hash)) {
        existingArmarketAdmin.password_hash = armarketAdminHash;
      }
    }

    // Ensure legacy super admin exists as fallback
    if (!users.some((u) => u.email === 'admin@armarketbd.com')) {
      users.push({
        id: 'usr_demo_admin',
        name: 'Super Administrator',
        email: 'admin@armarketbd.com',
        password_hash: defaultPasswordHash,
        role: 'admin',
        is_verified: true,
        verification_token: null,
        verification_token_expires: null,
        reset_token_hash: null,
        reset_token_expires: null,
        refresh_token_hash: null,
        two_factor_secret: null,
        two_factor_enabled: false,
        phone: '+1 (555) 999-0001',
        avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80',
        address: 'AR Market BD HQ, Suite 500, Austin, TX',
        bio: 'Chief Platform Security & Marketplace Operations Manager.',
        created_at: now,
        updated_at: now,
      });
    }

    // Ensure demo seller exists
    const existingDemoSeller = users.find((u) => u.email === 'seller@armarketbd.com');
    if (!existingDemoSeller) {
      users.push({
        id: 'usr_demo_seller',
        name: 'Elena Rostova',
        email: 'seller@armarketbd.com',
        password_hash: defaultPasswordHash,
        role: 'seller',
        seller_status: 'approved',
        business_type: 'Retailer',
        shop_id: 'RTL-10024',
        store_name: 'Artisan Haven Studio',
        store_description: 'Handcrafted luxury ceramic and wooden homeware sustainably sourced.',
        phone: '+1 (555) 789-0123',
        avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&auto=format&fit=crop&q=80',
        address: '742 Craft Lane, Portland, OR',
        bio: 'Ceramist and eco-friendly home goods artisan with 10+ years experience.',
        is_verified: true,
        verification_token: null,
        verification_token_expires: null,
        reset_token_hash: null,
        reset_token_expires: null,
        refresh_token_hash: null,
        two_factor_secret: null,
        two_factor_enabled: false,
        created_at: now,
        updated_at: now,
      });
    } else {
      if (!existingDemoSeller.business_type) existingDemoSeller.business_type = 'Retailer';
      if (!existingDemoSeller.shop_id) existingDemoSeller.shop_id = 'RTL-10024';
    }

    // Ensure pending seller exists for realistic super admin verification tests
    const existingPendingSeller = users.find((u) => u.email === 'craftsman@greenworks.io');
    if (!existingPendingSeller) {
      users.push({
        id: 'usr_pending_seller_1',
        name: 'Marcus Vance',
        email: 'craftsman@greenworks.io',
        password_hash: defaultPasswordHash,
        role: 'seller',
        seller_status: 'pending',
        business_type: 'Wholesaler',
        shop_id: 'WHS-10085',
        store_name: 'GreenWorks Woodcraft',
        store_description: 'Reclaimed teak and bamboo minimalist kitchen accessories.',
        phone: '+1 (555) 456-7890',
        avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&auto=format&fit=crop&q=80',
        address: '89 Timber Ridge, Seattle, WA',
        bio: 'Sustainable woodturner and furniture designer awaiting merchant certification.',
        is_verified: true,
        verification_token: null,
        verification_token_expires: null,
        reset_token_hash: null,
        reset_token_expires: null,
        refresh_token_hash: null,
        two_factor_secret: null,
        two_factor_enabled: false,
        created_at: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString(),
        updated_at: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString(),
      });
    } else {
      if (!existingPendingSeller.business_type) existingPendingSeller.business_type = 'Wholesaler';
      if (!existingPendingSeller.shop_id) existingPendingSeller.shop_id = 'WHS-10085';
    }

    // Ensure all sellers have a unique Shop ID assigned
    for (const u of users) {
      if (u.role === 'seller' && !u.shop_id) {
        u.shop_id = generateShopId(u.business_type || 'Retailer');
      }
    }

    // Ensure all customers/buyers have a sequential Customer ID assigned (CUST-10001, CUST-10002, ...)
    let highestCustSeq = 10000;
    for (const u of users) {
      if (u.role === 'buyer' && u.customer_id && u.customer_id.startsWith('CUST-')) {
        const parts = u.customer_id.split('-');
        if (parts.length === 2) {
          const num = parseInt(parts[1], 10);
          if (!isNaN(num) && num > highestCustSeq) {
            highestCustSeq = num;
          }
        }
      }
    }

    for (const u of users) {
      if (u.role === 'buyer' && !u.customer_id) {
        highestCustSeq++;
        u.customer_id = `CUST-${highestCustSeq}`;
      }
    }

    // Save updated users
    saveUsersToDisk();

    // 2. Products Initialization
    if (fs.existsSync(PRODUCTS_FILE)) {
      const data = fs.readFileSync(PRODUCTS_FILE, 'utf-8');
      products = JSON.parse(data);
    } else {
      products = [
        {
          id: 'prod_101',
          seller_id: 'usr_demo_seller',
          seller_name: 'Artisan Haven Studio',
          title: 'Handcrafted Ceramic Teapot Set',
          description: 'Matte teal ceramic teapot with 4 companion cups and bamboo serving tray.',
          price: 89.99,
          category: 'Home & Kitchen',
          stock: 24,
          status: 'active',
          image_url: 'https://images.unsplash.com/photo-1578749556568-bc2c40e68b61?w=600&auto=format&fit=crop&q=80',
          created_at: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString(),
          updated_at: new Date(Date.now() - 5 * 24 * 3600 * 1000).toISOString(),
        },
        {
          id: 'prod_102',
          seller_id: 'usr_demo_seller',
          seller_name: 'Artisan Haven Studio',
          title: 'Handmade Stoneware Pour-Over Dripper',
          description: 'Custom ribbed interior designed for balanced coffee extraction with walnut base ring.',
          price: 45.0,
          category: 'Coffee & Tea',
          stock: 15,
          status: 'active',
          image_url: 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?w=600&auto=format&fit=crop&q=80',
          created_at: new Date(Date.now() - 4 * 24 * 3600 * 1000).toISOString(),
          updated_at: new Date(Date.now() - 4 * 24 * 3600 * 1000).toISOString(),
        },
        {
          id: 'prod_103',
          seller_id: 'usr_demo_seller',
          seller_name: 'Artisan Haven Studio',
          title: 'Glazed Terracotta Planter with Saucer',
          description: 'Breathable natural clay planter with drainage hole and matching glazed saucer.',
          price: 34.5,
          category: 'Garden & Living',
          stock: 40,
          status: 'active',
          image_url: 'https://images.unsplash.com/photo-1485955900006-10f4d324d411?w=600&auto=format&fit=crop&q=80',
          created_at: new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString(),
          updated_at: new Date(Date.now() - 3 * 24 * 3600 * 1000).toISOString(),
        },
      ];
      saveProductsToDisk();
    }

    // 3. Orders Initialization
    if (fs.existsSync(ORDERS_FILE)) {
      const data = fs.readFileSync(ORDERS_FILE, 'utf-8');
      orders = JSON.parse(data);
      let ordersDirty = false;
      orders.forEach((o) => {
        // Normalize any hardcoded 'bKash Escrow Advance'
        if (o.payment_method === 'bKash Escrow Advance' || o.payment_method === 'bKash Escrow') {
          o.payment_method = 'bKash Direct';
          ordersDirty = true;
        }
        if (!o.payment_gateway) {
          o.payment_gateway = o.payment_method || (o.requires_advance ? 'bKash Direct' : 'Cash on Delivery');
          ordersDirty = true;
        }
        // Recover TrxID from ivr_notes if missing
        if (!o.transaction_id && o.ivr_notes) {
          const match = o.ivr_notes.match(/TrxID:\s*([A-Za-z0-9_-]+)/i);
          if (match && match[1]) {
            o.transaction_id = match[1].trim().toUpperCase();
            ordersDirty = true;
          }
        }
        // Recover sender_number if missing
        if (!o.sender_number && o.requires_advance && (o as any).buyer_phone) {
          o.sender_number = (o as any).buyer_phone;
          ordersDirty = true;
        }
        // Ensure paid_amount is set
        if (o.paid_amount === undefined && o.advance_amount !== undefined) {
          o.paid_amount = o.advance_amount;
          ordersDirty = true;
        }
        // Normalize wholesale orders with legacy status
        if (o.order_segment === 'wholesale' && (o.status === 'processing' || o.status === 'pending')) {
          o.status = 'confirmed';
          if (!o.status_history) o.status_history = {};
          if (!o.status_history.confirmed_at) o.status_history.confirmed_at = new Date().toISOString();
          ordersDirty = true;
        }
      });
      if (ordersDirty) {
        saveOrdersToDisk();
      }
    } else {
      orders = [
        {
          id: 'ord_901',
          buyer_id: 'usr_demo_buyer',
          buyer_name: 'Alex Merchant',
          items: [
            {
              product_id: 'prod_101',
              title: 'Handcrafted Ceramic Teapot Set',
              quantity: 1,
              price: 89.99,
              seller_id: 'usr_demo_seller',
            },
          ],
          total_amount: 89.99,
          status: 'completed',
          created_at: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString(),
          updated_at: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString(),
        },
        {
          id: 'ord_902',
          buyer_id: 'usr_demo_buyer',
          buyer_name: 'Alex Merchant',
          items: [
            {
              product_id: 'prod_102',
              title: 'Handmade Stoneware Pour-Over Dripper',
              quantity: 2,
              price: 45.0,
              seller_id: 'usr_demo_seller',
            },
          ],
          total_amount: 90.0,
          status: 'completed',
          created_at: new Date(Date.now() - 1 * 24 * 3600 * 1000).toISOString(),
          updated_at: new Date(Date.now() - 1 * 24 * 3600 * 1000).toISOString(),
        },
      ];
      saveOrdersToDisk();
    }

    // 4. Commission Settings Initialization
    if (fs.existsSync(COMMISSION_FILE)) {
      try {
        const commData = fs.readFileSync(COMMISSION_FILE, 'utf-8');
        commissionSettings = JSON.parse(commData);
      } catch (_) {
        commissionSettings = null;
      }
    }
  } catch (err) {
    console.error('Error initializing data storage:', err);
  }
}

// Initialize on module load
ensureStorage();

export const db = {
  // User queries
  findUserByEmail(email: string): User | undefined {
    const normalized = email.trim().toLowerCase();
    return users.find((u) => u.email.toLowerCase() === normalized);
  },

  findUserByEmailAndRole(email: string, role: string): User | undefined {
    const normalized = email.trim().toLowerCase();
    return users.find((u) => u.email.toLowerCase() === normalized && u.role === role);
  },

  findUserByPhone(phone: string): User | undefined {
    const cleanPhone = phone.replace(/[\s\-\(\)]/g, '').trim();
    return users.find((u) => u.phone && u.phone.replace(/[\s\-\(\)]/g, '').trim() === cleanPhone);
  },

  findUserByPhoneAndRole(phone: string, role: string): User | undefined {
    const cleanPhone = phone.replace(/[\s\-\(\)]/g, '').trim();
    return users.find(
      (u) => u.role === role && u.phone && u.phone.replace(/[\s\-\(\)]/g, '').trim() === cleanPhone
    );
  },

  findUserById(id: string): User | undefined {
    return users.find((u) => u.id === id);
  },

  findUserByVerificationToken(token: string): User | undefined {
    return users.find((u) => u.verification_token === token);
  },

  findUserByResetTokenHash(tokenHash: string): User | undefined {
    return users.find((u) => u.reset_token_hash === tokenHash);
  },

  createUser(userData: Omit<User, 'id' | 'created_at' | 'updated_at'>): User {
    const id = `usr_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const now = new Date().toISOString();
    
    // Auto-generate unique Shop ID for seller accounts
    let shop_id = userData.shop_id;
    if (userData.role === 'seller' && !shop_id) {
      shop_id = generateShopId(userData.business_type || 'Retailer');
    }

    // Auto-generate sequential Customer ID for buyer accounts (CUST-10001, CUST-10002, ...)
    let customer_id = userData.customer_id;
    if (userData.role === 'buyer' && !customer_id) {
      customer_id = generateCustomerId();
    }

    const newUser: User = {
      ...userData,
      email: userData.email.trim().toLowerCase(),
      id,
      shop_id,
      customer_id,
      seller_status: userData.role === 'seller' ? (userData.seller_status || 'pending') : undefined,
      created_at: now,
      updated_at: now,
    };
    users.push(newUser);
    saveUsersToDisk();
    return newUser;
  },

  updateUser(id: string, updates: Partial<User>): User | undefined {
    const index = users.findIndex((u) => u.id === id);
    if (index === -1) return undefined;

    const existing = users[index];
    let shop_id = updates.shop_id !== undefined ? updates.shop_id : existing.shop_id;
    if ((updates.role === 'seller' || existing.role === 'seller') && !shop_id) {
      shop_id = generateShopId(updates.business_type || existing.business_type || 'Retailer');
    }

    let customer_id = updates.customer_id !== undefined ? updates.customer_id : existing.customer_id;
    if ((updates.role === 'buyer' || existing.role === 'buyer') && !customer_id) {
      customer_id = generateCustomerId();
    }

    users[index] = {
      ...existing,
      ...updates,
      shop_id,
      customer_id,
      updated_at: new Date().toISOString(),
    };
    saveUsersToDisk();
    return users[index];
  },

  getAllUsers(): User[] {
    return [...users];
  },

  // Customer specific queries
  getAllCustomers(): Array<
    Omit<User, 'password_hash' | 'two_factor_secret' | 'two_factor_temp_secret' | 'reset_token_hash'> & {
      orderCount: number;
      totalSpent: number;
    }
  > {
    const buyers = users.filter((u) => u.role === 'buyer');
    return buyers.map((buyer) => {
      const buyerOrders = orders.filter((o) => o.buyer_id === buyer.id);
      const totalSpent = buyerOrders
        .filter((o) => o.status === 'completed')
        .reduce((sum, o) => sum + o.total_amount, 0);

      const { password_hash, two_factor_secret, two_factor_temp_secret, reset_token_hash, ...safeBuyer } = buyer;
      return {
        ...safeBuyer,
        customer_id: buyer.customer_id || 'CUST-10001',
        orderCount: buyerOrders.length,
        totalSpent: Number(totalSpent.toFixed(2)),
      };
    });
  },

  // Seller specific queries
  getAllSellers(): Array<
    Omit<User, 'password_hash' | 'two_factor_secret' | 'two_factor_temp_secret' | 'reset_token_hash'> & {
      productCount: number;
      totalSalesAmount: number;
    }
  > {
    const sellers = users.filter((u) => u.role === 'seller');
    return sellers.map((seller) => {
      const sellerProducts = products.filter((p) => p.seller_id === seller.id);
      
      // Calculate total sales amount for seller
      let totalSales = 0;
      for (const order of orders) {
        if (order.status === 'completed') {
          for (const item of order.items) {
            if (item.seller_id === seller.id) {
              totalSales += item.price * item.quantity;
            }
          }
        }
      }

      const { password_hash, two_factor_secret, two_factor_temp_secret, reset_token_hash, ...safeSeller } = seller;
      return {
        ...safeSeller,
        seller_status: seller.seller_status || 'pending',
        productCount: sellerProducts.length,
        totalSalesAmount: Number(totalSales.toFixed(2)),
      };
    });
  },

  updateSellerStatus(id: string, status: 'approved' | 'suspended' | 'rejected' | 'pending' | 'unverified' | 'need_docs'): User | undefined {
    const seller = users.find((u) => u.id === id && u.role === 'seller');
    if (!seller) return undefined;

    seller.seller_status = status;
    seller.updated_at = new Date().toISOString();
    saveUsersToDisk();
    return seller;
  },

  transferSellerRole(id: string, newBusinessType: 'Retailer' | 'Wholesaler' | 'Importer' | string): User | undefined {
    const seller = users.find((u) => u.id === id && u.role === 'seller');
    if (!seller) return undefined;

    seller.business_type = newBusinessType;
    seller.shop_id = generateShopId(newBusinessType);
    seller.updated_at = new Date().toISOString();
    saveUsersToDisk();
    return seller;
  },

  lockSellerAccount(id: string, is_locked: boolean, reason?: string): User | undefined {
    const seller = users.find((u) => u.id === id && u.role === 'seller');
    if (!seller) return undefined;

    seller.is_locked = is_locked;
    if (reason !== undefined) seller.lock_reason = reason;
    seller.updated_at = new Date().toISOString();
    saveUsersToDisk();
    return seller;
  },

  updateSellerAdmin(id: string, data: Partial<User> & { present_address?: string; permanent_address?: string }): User | undefined {
    const seller = users.find((u) => u.id === id && u.role === 'seller');
    if (!seller) return undefined;

    if (data.name !== undefined) seller.name = data.name;
    if (data.store_name !== undefined) seller.store_name = data.store_name;
    if (data.email !== undefined) seller.email = data.email.toLowerCase().trim();
    if (data.phone !== undefined) seller.phone = data.phone;
    if (data.address !== undefined) seller.address = data.address;
    if (data.bio !== undefined) seller.bio = data.bio;
    if (data.store_description !== undefined) seller.store_description = data.store_description;
    if (data.seller_status !== undefined) seller.seller_status = data.seller_status;
    if (data.is_locked !== undefined) seller.is_locked = data.is_locked;
    if (data.lock_reason !== undefined) seller.lock_reason = data.lock_reason;

    if (data.present_address !== undefined || data.permanent_address !== undefined) {
      if (!seller.kyc_data) {
        seller.kyc_data = {};
      }
      if (data.present_address !== undefined) {
        seller.kyc_data.present_address = data.present_address;
        seller.address = data.present_address;
      }
      if (data.permanent_address !== undefined) {
        seller.kyc_data.permanent_address = data.permanent_address;
      }
    }

    if (data.business_type !== undefined && data.business_type !== seller.business_type) {
      seller.business_type = data.business_type;
      if (!data.shop_id) {
        seller.shop_id = generateShopId(data.business_type);
      }
    }
    if (data.shop_id !== undefined && data.shop_id.trim()) {
      seller.shop_id = data.shop_id.trim();
    }

    seller.updated_at = new Date().toISOString();
    saveUsersToDisk();
    return seller;
  },

  deleteSellerAccount(id: string): boolean {
    const index = users.findIndex((u) => u.id === id && u.role === 'seller');
    if (index === -1) return false;
    users.splice(index, 1);
    saveUsersToDisk();
    return true;
  },

  addUserNotification(
    userId: string,
    message: string,
    type: 'info' | 'success' | 'warning' | 'error' = 'info',
    title?: string
  ) {
    const user = users.find((u) => u.id === userId);
    if (!user) return;
    if (!user.notifications) user.notifications = [];
    user.notifications.unshift({
      id: `notif_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      title,
      message,
      type,
      read: false,
      created_at: new Date().toISOString(),
    });
    saveUsersToDisk();
  },

  notifyAdmins(
    title: string,
    message: string,
    category: 'verification' | 'order' | 'alert' | 'payment' = 'order',
    targetView: string = 'orders'
  ) {
    const adminUsers = users.filter((u) => u.role === 'admin' || (u.role as string) === 'super_admin');
    const now = new Date().toISOString();
    adminUsers.forEach((admin) => {
      if (!admin.notifications) admin.notifications = [];
      admin.notifications.unshift({
        id: `notif_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
        title,
        description: message,
        message,
        time: 'Just now',
        unread: true,
        read: false,
        category,
        targetView,
        created_at: now,
      } as any);
    });
    saveUsersToDisk();
  },

  updateUserKyc(id: string, kycData: KycData): User | undefined {
    const user = users.find((u) => u.id === id);
    if (!user) return undefined;

    user.kyc_data = {
      ...(user.kyc_data || {}),
      ...kycData,
      submitted_at: kycData.submitted_at || new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };
    user.seller_status = 'pending';
    user.updated_at = new Date().toISOString();
    saveUsersToDisk();
    return user;
  },

  // Admin stats
  getAdminOverviewStats() {
    const sellerCount = users.filter((u) => u.role === 'seller').length;
    const buyerCount = users.filter((u) => u.role === 'buyer').length;

    // Count pending verifications: unverified users or sellers with pending status
    const pendingSellers = users.filter((u) => u.role === 'seller' && (u.seller_status === 'pending' || !u.seller_status)).length;
    const unverifiedUsers = users.filter((u) => !u.is_verified).length;
    const pendingVerifications = pendingSellers + unverifiedUsers;

    // Total sales across completed orders
    const totalSales = orders
      .filter((o) => o.status === 'completed')
      .reduce((sum, o) => sum + o.total_amount, 0);

    return {
      totalSales: Number(totalSales.toFixed(2)),
      sellerCount,
      buyerCount,
      pendingVerifications,
      breakdown: {
        pendingSellers,
        unverifiedUsers,
        approvedSellers: users.filter((u) => u.role === 'seller' && u.seller_status === 'approved').length,
        suspendedSellers: users.filter((u) => u.role === 'seller' && u.seller_status === 'suspended').length,
        totalProducts: products.length,
        totalOrders: orders.length,
      },
    };
  },

  // Seller products & stats
  getAllProducts(): Product[] {
    return [...products];
  },

  getProductsBySellerId(sellerId: string): Product[] {
    return products.filter((p) => p.seller_id === sellerId);
  },

  createProduct(productData: Omit<Product, 'id' | 'created_at' | 'updated_at'>): Product {
    const id = `prod_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const now = new Date().toISOString();
    const newProduct: Product = {
      ...productData,
      id,
      created_at: now,
      updated_at: now,
    };
    products.unshift(newProduct);
    saveProductsToDisk();
    return newProduct;
  },

  updateProduct(id: string, updates: Partial<Product>): Product | undefined {
    const index = products.findIndex((p) => p.id === id);
    if (index === -1) return undefined;
    products[index] = {
      ...products[index],
      ...updates,
      updated_at: new Date().toISOString(),
    };
    saveProductsToDisk();
    return products[index];
  },

  deleteProduct(id: string, sellerId: string): boolean {
    const index = products.findIndex((p) => p.id === id && p.seller_id === sellerId);
    if (index === -1) return false;
    products.splice(index, 1);
    saveProductsToDisk();
    return true;
  },

  deleteProductAdmin(id: string): boolean {
    const index = products.findIndex((p) => p.id === id);
    if (index === -1) return false;
    products.splice(index, 1);
    saveProductsToDisk();
    return true;
  },

  getSellerOverviewStats(sellerId: string) {
    const sellerProducts = products.filter((p) => p.seller_id === sellerId);
    const activeProducts = sellerProducts.filter((p) => p.status === 'active').length;
    const totalProducts = sellerProducts.length;

    let totalSales = 0;
    let netRevenue = 0;
    let totalOrdersCount = 0;
    let confirmedOrdersCount = 0;
    let deliveredOrdersCount = 0;
    let pendingOrdersCount = 0;

    const recentOrders: Array<{
      orderId: string;
      date: string;
      buyerName: string;
      itemsCount: number;
      amount: number;
      status: string;
    }> = [];

    // Exclude unconfirmed, advance-pending, and cancelled/rejected orders
    const unconfirmedStatuses = [
      'pending',
      'pending_for_advance',
      'advance_pending',
      'paid_advance',
      'rejected',
      'cancelled',
    ];

    const commSettings = this.getCommissionSettings();
    const sellerUser = users.find((u) => u.id === sellerId);

    // Calculate commission rate for net revenue calculation
    let commissionPercent = 0;
    if (commSettings?.seller_commission_enabled) {
      const customSellerComm = commSettings.seller_commissions?.find((s: any) => s.seller_id === sellerId);
      if (customSellerComm && customSellerComm.seller_commission_active) {
        commissionPercent = customSellerComm.seller_commission_percent || 0;
      } else if (commSettings.platform_commission_enabled) {
        const bType = (sellerUser?.business_type || '').toLowerCase();
        if (bType.includes('whole')) commissionPercent = commSettings.wholesaler_commission_percent || 2.0;
        else if (bType.includes('import')) commissionPercent = commSettings.importer_commission_percent || 1.5;
        else commissionPercent = commSettings.retailer_commission_percent || 3.0;
      }
    }

    for (const order of orders) {
      // Check if order belongs to this seller
      const isDirectSeller = (order as any).seller_id === sellerId;
      const sellerItems = order.items.filter((item) => {
        if (item.seller_id === sellerId) return true;
        const prod = products.find((p) => p.id === item.product_id);
        return prod?.seller_id === sellerId || (isDirectSeller && !item.seller_id);
      });

      if (!isDirectSeller && sellerItems.length === 0) {
        continue;
      }

      // Check if order is confirmed/delivered
      if (unconfirmedStatuses.includes(order.status)) {
        pendingOrdersCount++;
        continue;
      }

      // Count this confirmed or delivered order
      totalOrdersCount++;

      if (order.status === 'delivered' || order.status === 'completed') {
        deliveredOrdersCount++;
      } else {
        confirmedOrdersCount++;
      }

      const sellerOrderTotal = sellerItems.length > 0
        ? sellerItems.reduce((acc, it) => acc + (Number(it.price) || 0) * (Number(it.quantity) || 1), 0)
        : (Number(order.total_amount) || 0);

      totalSales += sellerOrderTotal;

      // Calculate Net Revenue
      let orderCommission = 0;
      if (order.marketplace_commission_amount !== undefined && order.marketplace_commission_amount > 0) {
        orderCommission = order.marketplace_commission_amount;
      } else if (commissionPercent > 0) {
        orderCommission = (sellerOrderTotal * commissionPercent) / 100;
      }

      const orderNet = Math.max(0, sellerOrderTotal - orderCommission);
      netRevenue += orderNet;

      recentOrders.push({
        orderId: order.id,
        date: order.created_at,
        buyerName: order.buyer_name,
        itemsCount: sellerItems.length > 0 ? sellerItems.reduce((acc, it) => acc + (it.quantity || 1), 0) : order.items.length,
        amount: Number(sellerOrderTotal.toFixed(2)),
        status: order.status,
      });
    }

    return {
      totalSales: Number(totalSales.toFixed(2)),
      totalEarnings: Number(totalSales.toFixed(2)),
      netRevenue: Number(netRevenue.toFixed(2)),
      totalOrders: totalOrdersCount,
      confirmedOrdersCount,
      deliveredOrdersCount,
      activeProducts,
      totalProducts,
      pendingOrders: pendingOrdersCount,
      sellerStatus: sellerUser?.seller_status || 'pending',
      storeName: sellerUser?.store_name || sellerUser?.name,
      shopId: sellerUser?.shop_id,
      businessType: sellerUser?.business_type,
      recentOrders: recentOrders.slice(0, 10),
    };
  },

  getAllOrders(): Order[] {
    return orders.map((o) => {
      const buyer = users.find((u) => u.id === o.buyer_id);
      return {
        ...o,
        buyer_customer_id: o.buyer_customer_id || buyer?.customer_id || 'CUST-10001',
      };
    });
  },

  findOrderById(orderId: string): Order | undefined {
    if (!orderId) return undefined;
    const cleanId = String(orderId).trim();
    const withHash = cleanId.startsWith('#') ? cleanId : `#${cleanId}`;
    const withoutHash = cleanId.replace(/^#/, '');
    const decodedId = decodeURIComponent(cleanId);
    return orders.find(
      (o) =>
        o.id === cleanId ||
        o.id === withHash ||
        o.id === withoutHash ||
        o.id === decodedId ||
        o.id === `#${decodedId.replace(/^#/, '')}`
    );
  },

  createOrder(orderData: Partial<Order>): Order {
    const random8 = Math.floor(10000000 + Math.random() * 90000000);
    const id = orderData.id || `#AR${random8}`;
    const now = new Date().toISOString();

    const resolvedTrxId =
      orderData.transaction_id ||
      (orderData as any).transactionId ||
      (orderData as any).trx_id ||
      (orderData as any).trxId ||
      (orderData.ivr_notes ? orderData.ivr_notes.match(/TrxID:\s*([A-Za-z0-9_-]+)/i)?.[1]?.trim().toUpperCase() : undefined);

    const resolvedSender =
      orderData.sender_number ||
      (orderData as any).senderNumber ||
      (orderData as any).payment_sender_account ||
      (orderData as any).paymentSenderAccount ||
      (orderData as any).sender_phone ||
      (orderData as any).senderPhone ||
      (orderData.requires_advance ? orderData.buyer_phone : undefined);

    const rawMethod =
      orderData.payment_method ||
      (orderData as any).paymentMethod ||
      orderData.payment_gateway ||
      (orderData as any).paymentGateway ||
      (orderData.requires_advance ? 'bKash Direct' : 'Cash on Delivery');

    const cleanMethod =
      rawMethod === 'bKash Escrow Advance' || rawMethod === 'bKash Escrow'
        ? 'bKash Direct'
        : rawMethod;

    const newOrder: Order = {
      ...orderData,
      id,
      buyer_id: orderData.buyer_id || 'usr_demo_buyer',
      buyer_name: orderData.buyer_name || 'Customer',
      buyer_customer_id: orderData.buyer_customer_id || 'CUST-10001',
      buyer_phone: orderData.buyer_phone || '',
      buyer_address: orderData.buyer_address || '',
      buyer_district: orderData.buyer_district || 'Dhaka',
      items: orderData.items || [],
      total_amount: orderData.total_amount || 0,
      payment_method: cleanMethod,
      paymentMethod: cleanMethod,
      payment_gateway: cleanMethod,
      paymentGateway: cleanMethod,
      is_advance_paid: orderData.is_advance_paid || false,
      requires_advance: orderData.requires_advance || false,
      advance_percent: orderData.advance_percent || 0,
      advance_amount: orderData.advance_amount || 0,
      advanceAmount: orderData.advance_amount || 0,
      paid_amount: orderData.paid_amount ?? (orderData as any).paidAmount ?? orderData.advance_amount ?? 0,
      paidAmount: orderData.paid_amount ?? (orderData as any).paidAmount ?? orderData.advance_amount ?? 0,
      due_amount: orderData.due_amount ?? (orderData as any).dueAmount ?? 0,
      dueAmount: orderData.due_amount ?? (orderData as any).dueAmount ?? 0,
      payment_choice: orderData.payment_choice || (orderData.requires_advance ? 'advance' : 'cod'),
      paymentChoice: orderData.payment_choice || (orderData.requires_advance ? 'advance' : 'cod'),
      sender_number: resolvedSender,
      senderNumber: resolvedSender,
      payment_sender_account: resolvedSender,
      paymentSenderAccount: resolvedSender,
      sender_phone: resolvedSender,
      senderPhone: resolvedSender,
      transaction_id: resolvedTrxId,
      transactionId: resolvedTrxId,
      trx_id: resolvedTrxId,
      trxId: resolvedTrxId,
      payment_status: orderData.payment_status || (orderData.requires_advance ? 'advance_pending' : 'pending'),
      order_segment: orderData.order_segment || 'retail',
      courier_dispatch: orderData.courier_dispatch || undefined,
      ivr_status: orderData.ivr_status || 'pending',
      ivr_attempts: orderData.ivr_attempts || 0,
      ivr_last_call: orderData.ivr_last_call || undefined,
      ivr_next_retry: orderData.ivr_next_retry || undefined,
      ivr_call_id: orderData.ivr_call_id || undefined,
      ivr_notes: orderData.ivr_notes || 'Pending initial IVR call verification',
      cancellation_reason: orderData.cancellation_reason || undefined,
      status_history: {
        ordered_at: orderData.created_at || now,
        confirmed_at: undefined,
        processing_at: undefined,
        shipped_at: undefined,
        delivered_at: undefined,
        ...(orderData.status_history || {}),
      },
      status: orderData.status || 'pending',
      created_at: orderData.created_at || now,
      updated_at: now,
    };
    orders.unshift(newOrder);
    saveOrdersToDisk();
    return newOrder;
  },

  updateOrder(orderId: string, updates: Partial<Order>): Order | undefined {
    if (!orderId) return undefined;
    const cleanId = String(orderId).trim();
    const withHash = cleanId.startsWith('#') ? cleanId : `#${cleanId}`;
    const withoutHash = cleanId.replace(/^#/, '');
    const decodedId = decodeURIComponent(cleanId);
    const order = orders.find(
      (o) =>
        o.id === cleanId ||
        o.id === withHash ||
        o.id === withoutHash ||
        o.id === decodedId ||
        o.id === `#${decodedId.replace(/^#/, '')}`
    );
    if (!order) return undefined;
    Object.assign(order, updates);
    order.updated_at = new Date().toISOString();
    saveOrdersToDisk();
    return order;
  },

  updateOrderStatus(orderId: string, status: Order['status']): Order | undefined {
    const order = this.findOrderById(orderId);
    if (!order) return undefined;
    order.status = status;
    const now = new Date().toISOString();
    order.updated_at = now;
    if (!order.status_history) {
      order.status_history = { ordered_at: order.created_at || now };
    }
    const s = String(status || '').toLowerCase();
    order.status_history[`${s}_at`] = now;
    if (s === 'confirmed') {
      order.status_history.confirmed_at = now;
    } else if (s === 'processing' || s === 'packing' || s === 'import_processing') {
      order.status_history.processing_at = now;
      if (s === 'packing') order.status_history.packing_at = now;
      if (s === 'import_processing') order.status_history.import_processing_at = now;
    } else if (s === 'shipped' || s === 'ready_for_shipment' || s === 'ready_for_bangladesh_delivery' || s === 'awaiting_bangladesh_shipment') {
      order.status_history.shipped_at = now;
      if (s === 'ready_for_shipment') order.status_history.ready_for_shipment_at = now;
      if (s === 'ready_for_bangladesh_delivery') order.status_history.ready_for_bangladesh_delivery_at = now;
      if (s === 'awaiting_bangladesh_shipment') order.status_history.awaiting_bangladesh_shipment_at = now;
    } else if (s === 'delivered' || s === 'completed') {
      order.status_history.delivered_at = now;
    } else if (s === 'cancelled') {
      order.status_history.cancelled_at = now;
    }
    saveOrdersToDisk();
    return order;
  },

  getCommissionSettings() {
    if (!commissionSettings) {
      commissionSettings = {
        platform_commission_enabled: true,
        category_commission_enabled: true,
        seller_commission_enabled: true,
        retailer_commission_percent: 3.0,
        wholesaler_commission_percent: 2.0,
        importer_commission_percent: 1.5,
        cod_commission_percent: 2.0,
        cod_fee: 0,
        category_commissions: [
          { category_id: 'cat-fashion', category_name: 'Fashion & Apparel', category_commission_percent: 5.0, is_active: true, updated_at: new Date().toISOString() },
          { category_id: 'cat-electronics', category_name: 'Electronics & Tech', category_commission_percent: 3.0, is_active: true, updated_at: new Date().toISOString() },
          { category_id: 'cat-beauty', category_name: 'Cosmetics & Beauty', category_commission_percent: 7.0, is_active: true, updated_at: new Date().toISOString() },
          { category_id: 'cat-home', category_name: 'Home & Living', category_commission_percent: 4.0, is_active: true, updated_at: new Date().toISOString() },
          { category_id: 'cat-ceramics', category_name: 'Ceramics & Handcrafts', category_commission_percent: 6.0, is_active: true, updated_at: new Date().toISOString() },
        ],
        seller_commissions: [
          { seller_id: 'usr_demo_seller', seller_name: 'Elena Rostova', shop_id: 'RTL-10024', store_name: 'Artisan Haven Studio', business_type: 'Retailer', seller_commission_percent: 4.0, seller_commission_active: true, updated_at: new Date().toISOString() },
          { seller_id: 'usr_pending_seller_1', seller_name: 'Marcus Vance', shop_id: 'WHS-10085', store_name: 'GreenWorks Woodcraft', business_type: 'Wholesaler', seller_commission_percent: 2.0, seller_commission_active: true, updated_at: new Date().toISOString() },
        ],
        updated_at: new Date().toISOString(),
      };
      saveCommissionToDisk();
    }
    return commissionSettings;
  },

  updateCommissionSettings(newSettings: any) {
    commissionSettings = {
      ...this.getCommissionSettings(),
      ...newSettings,
      updated_at: new Date().toISOString(),
    };
    saveCommissionToDisk();
    return commissionSettings;
  },
};
