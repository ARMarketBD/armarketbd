import fs from 'fs';
import path from 'path';
import { DATA_DIR } from '../../config/paths';
import bcrypt from 'bcryptjs';
import { activeSchema, database, drizzleDb, initializeDatabase } from '../drizzle';
import { eq } from 'drizzle-orm';

const { usersTable, productsTable, ordersTable, categoriesTable, couponsTable, commissionSettingsTable } = activeSchema;

/** Adds a row unless it exists. MySQL spells this differently from SQLite and PostgreSQL. */
async function insertNew(table: any, values: Record<string, unknown>): Promise<void> {
  const insert = drizzleDb.insert(table);
  await (database.dialect === 'mysql' ? insert.ignore().values(values) : insert.values(values).onConflictDoNothing());
}

const USERS_FILE = path.join(DATA_DIR, 'users.json');
const PRODUCTS_FILE = path.join(DATA_DIR, 'products.json');
const ORDERS_FILE = path.join(DATA_DIR, 'orders.json');
const COMMISSION_FILE = path.join(DATA_DIR, 'commission_settings.json');

export async function seedDatabase() {
  await initializeDatabase();

  const existingUsers = await drizzleDb.select().from(usersTable).limit(1);

  if (existingUsers.length === 0) {
    console.log('🌱 Seeding database with initial catalog, users, and settings...');

    const defaultPasswordHash = bcrypt.hashSync('Password123!', 12);
    const armarketAdminHash = bcrypt.hashSync('Admin@2026#Secure', 12);
    const now = new Date().toISOString();

    // 1. Seed Users (From disk if available, or defaults)
    let initialUsers: any[] = [];
    if (fs.existsSync(USERS_FILE)) {
      try {
        const fileContent = fs.readFileSync(USERS_FILE, 'utf-8');
        initialUsers = JSON.parse(fileContent);
      } catch {
        initialUsers = [];
      }
    }

    if (!initialUsers.length) {
      initialUsers = [
        {
          id: 'usr_armarket_super_admin',
          name: 'AR Super Admin',
          email: 'admin@armarket.com',
          password_hash: armarketAdminHash,
          role: 'admin',
          is_verified: true,
          phone: '+880 1711-000001',
          avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
          address: 'AR Market BD Headquarters, Dhaka, Bangladesh',
          bio: 'Super Administrator & Chief Marketplace Security Officer for AR Market BD.',
          created_at: now,
          updated_at: now,
        },
        {
          id: 'usr_demo_admin',
          name: 'Super Administrator',
          email: 'admin@armarketbd.com',
          password_hash: defaultPasswordHash,
          role: 'admin',
          is_verified: true,
          phone: '+1 (555) 999-0001',
          avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=150&auto=format&fit=crop&q=80',
          address: 'AR Market BD HQ, Suite 500, Austin, TX',
          bio: 'Chief Platform Security & Marketplace Operations Manager.',
          created_at: now,
          updated_at: now,
        },
        {
          id: 'usr_demo_buyer',
          name: 'Alex Merchant',
          email: 'alex@armarketbd.com',
          customer_id: 'CUST-10001',
          password_hash: defaultPasswordHash,
          role: 'buyer',
          is_verified: true,
          phone: '+1 (555) 234-5678',
          avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
          address: '142 Market Street, San Francisco, CA',
          bio: 'Avid tech enthusiast and conscious organic goods consumer.',
          created_at: now,
          updated_at: now,
        },
        {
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
          created_at: now,
          updated_at: now,
        },
        {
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
          created_at: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString(),
          updated_at: new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString(),
        },
      ];
    }

    // Insert Users via Drizzle
    for (const u of initialUsers) {
      try {
        await insertNew(usersTable, {
          id: u.id,
          name: u.name || 'User',
          email: u.email.toLowerCase(),
          password_hash: u.password_hash || defaultPasswordHash,
          role: u.role || 'buyer',
          is_verified: u.is_verified ? 1 : 0,
          verification_token: u.verification_token || null,
          verification_token_expires: u.verification_token_expires || null,
          reset_token_hash: u.reset_token_hash || null,
          reset_token_expires: u.reset_token_expires || null,
          refresh_token_hash: u.refresh_token_hash || null,
          two_factor_secret: u.two_factor_secret || null,
          two_factor_temp_secret: u.two_factor_temp_secret || null,
          two_factor_enabled: u.two_factor_enabled ? 1 : 0,
          seller_status: u.seller_status || 'unverified',
          business_type: u.business_type || null,
          shop_id: u.shop_id || null,
          customer_id: u.customer_id || null,
          store_name: u.store_name || null,
          store_description: u.store_description || null,
          phone: u.phone || null,
          avatar: u.avatar || null,
          cover_photo: u.cover_photo || null,
          address: u.address || null,
          bio: u.bio || null,
          is_locked: u.is_locked ? 1 : 0,
          lock_reason: u.lock_reason || null,
          admin_type: u.admin_type || null,
          permissions: u.permissions ? JSON.stringify(u.permissions) : null,
          seller_commission_percent: u.seller_commission_percent ?? null,
          seller_commission_active: u.seller_commission_active ? 1 : 0,
          kyc_data: u.kyc_data ? JSON.stringify(u.kyc_data) : null,
          notifications: u.notifications ? JSON.stringify(u.notifications) : null,
          addresses: u.addresses ? JSON.stringify(u.addresses) : null,
          payment_methods: u.payment_methods ? JSON.stringify(u.payment_methods) : null,
          tickets: u.tickets ? JSON.stringify(u.tickets) : null,
          following_sellers: u.following_sellers ? JSON.stringify(u.following_sellers) : null,
          reviews: u.reviews ? JSON.stringify(u.reviews) : null,
          joined_groups: u.joined_groups ? JSON.stringify(u.joined_groups) : null,
          posts: u.posts ? JSON.stringify(u.posts) : null,
          cart: u.cart ? JSON.stringify(u.cart) : null,
          wishlist: u.wishlist ? JSON.stringify(u.wishlist) : null,
          cashback_balance: Number(u.cashback_balance || 0),
          reward_points: Number(u.reward_points || 0),
          created_at: u.created_at || now,
          updated_at: u.updated_at || now,
        });
      } catch (e) {
        console.warn(`Could not seed user ${u.email}:`, e);
      }
    }

    // 2. Seed Products (From disk or defaults)
    let initialProducts: any[] = [];
    if (fs.existsSync(PRODUCTS_FILE)) {
      try {
        const fileContent = fs.readFileSync(PRODUCTS_FILE, 'utf-8');
        initialProducts = JSON.parse(fileContent);
      } catch {
        initialProducts = [];
      }
    }

    if (!initialProducts.length) {
      initialProducts = [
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
    }

    for (const p of initialProducts) {
      try {
        await insertNew(productsTable, {
          id: p.id,
          seller_id: p.seller_id,
          seller_name: p.seller_name || null,
          title: p.title,
          description: p.description,
          price: Number(p.price || 0),
          old_price: p.old_price ? Number(p.old_price) : null,
          category: p.category || 'General',
          stock: Number(p.stock || 0),
          status: p.status || 'active',
          image_url: p.image_url || null,
          video_url: p.video_url || null,
          vendor_type: p.vendor_type || null,
          sku: p.sku || null,
          brand: p.brand || null,
          badge: p.badge || null,
          is_featured: p.is_featured ? 1 : 0,
          special_offer_id: p.special_offer_id || null,
          weight_kg: p.weight_kg ? Number(p.weight_kg) : null,
          moq: p.moq ? Number(p.moq) : null,
          country_source: p.country_source || null,
          import_cost_bdt: p.import_cost_bdt ? Number(p.import_cost_bdt) : null,
          supplier_location: p.supplier_location || null,
          meta_title: p.meta_title || null,
          meta_keywords: p.meta_keywords || null,
          meta_description: p.meta_description || null,
          courier_status: p.courier_status || 'locked',
          created_at: p.created_at || now,
          updated_at: p.updated_at || now,
        });
      } catch (e) {
        console.warn(`Could not seed product ${p.id}:`, e);
      }
    }

    // 3. Seed Orders (From disk or defaults)
    if (fs.existsSync(ORDERS_FILE)) {
      try {
        const fileContent = fs.readFileSync(ORDERS_FILE, 'utf-8');
        const initialOrders = JSON.parse(fileContent);
        for (const o of initialOrders) {
          await insertNew(ordersTable, {
            id: o.id,
            buyer_id: o.buyer_id,
            buyer_name: o.buyer_name || 'Customer',
            buyer_customer_id: o.buyer_customer_id || null,
            buyer_phone: o.buyer_phone || null,
            buyer_address: o.buyer_address || null,
            buyer_district: o.buyer_district || null,
            items: JSON.stringify(o.items || []),
            total_amount: Number(o.total_amount || 0),
            sale_amount: o.sale_amount ? Number(o.sale_amount) : null,
            marketplace_commission_type: o.marketplace_commission_type || null,
            marketplace_commission_percent: o.marketplace_commission_percent ? Number(o.marketplace_commission_percent) : null,
            marketplace_commission_amount: o.marketplace_commission_amount ? Number(o.marketplace_commission_amount) : null,
            cod_fee: o.cod_fee ? Number(o.cod_fee) : null,
            cod_commission_amount: o.cod_commission_amount ? Number(o.cod_commission_amount) : null,
            seller_earnings: o.seller_earnings ? Number(o.seller_earnings) : null,
            is_cod: o.is_cod ? 1 : 0,
            payment_method: o.payment_method || 'bKash Direct',
            payment_gateway: o.payment_gateway || 'bKash Direct',
            is_advance_paid: o.is_advance_paid ? 1 : 0,
            requires_advance: o.requires_advance ? 1 : 0,
            advance_percent: o.advance_percent ? Number(o.advance_percent) : null,
            advance_amount: o.advance_amount ? Number(o.advance_amount) : null,
            paid_amount: o.paid_amount ? Number(o.paid_amount) : null,
            due_amount: o.due_amount ? Number(o.due_amount) : null,
            payment_choice: o.payment_choice || null,
            sender_number: o.sender_number || null,
            payment_sender_account: o.payment_sender_account || null,
            sender_phone: o.sender_phone || null,
            transaction_id: o.transaction_id || null,
            trx_id: o.trx_id || null,
            payment_status: o.payment_status || 'advance_pending',
            payment_verified_at: o.payment_verified_at || null,
            payment_verified_by: o.payment_verified_by || null,
            order_segment: o.order_segment || null,
            coupon_code: o.coupon_code || null,
            coupon_discount: o.coupon_discount ? Number(o.coupon_discount) : null,
            applied_discount: o.applied_discount ? Number(o.applied_discount) : null,
            is_free_shipping: o.is_free_shipping ? 1 : 0,
            coupon_funded_by: o.coupon_funded_by || null,
            commission_rate: o.commission_rate ? Number(o.commission_rate) : null,
            commission_amount: o.commission_amount ? Number(o.commission_amount) : null,
            status: o.status || 'pending',
            status_history: o.status_history ? JSON.stringify(o.status_history) : null,
            invoice_number: o.invoice_number || null,
            invoice_url: o.invoice_url || null,
            delivery_partner: o.delivery_partner || null,
            tracking_code: o.tracking_code || null,
            estimated_delivery: o.estimated_delivery || null,
            shipping_cost: o.shipping_cost ? Number(o.shipping_cost) : null,
            shipping_address: o.shipping_address || null,
            created_at: o.created_at || now,
            updated_at: o.updated_at || now,
          });
        }
      } catch (e) {
        console.warn('Could not seed initial orders:', e);
      }
    }

    // 4. Seed Commission Settings
    let commission: any = null;
    if (fs.existsSync(COMMISSION_FILE)) {
      try {
        commission = JSON.parse(fs.readFileSync(COMMISSION_FILE, 'utf-8'));
      } catch {
        commission = null;
      }
    }

    const defaultCommission = commission || {
      platform_commission_enabled: true,
      category_commission_enabled: true,
      seller_commission_enabled: true,
      retailer_commission_percent: 3.0,
      wholesaler_commission_percent: 2.0,
      importer_commission_percent: 1.5,
      cod_commission_percent: 2.0,
      cod_fee: 0,
      category_commissions: [
        { category_id: 'cat-fashion', category_name: 'Fashion & Apparel', category_commission_percent: 5.0, is_active: true, updated_at: now },
        { category_id: 'cat-electronics', category_name: 'Electronics & Tech', category_commission_percent: 3.0, is_active: true, updated_at: now },
        { category_id: 'cat-beauty', category_name: 'Cosmetics & Beauty', category_commission_percent: 7.0, is_active: true, updated_at: now },
        { category_id: 'cat-home', category_name: 'Home & Living', category_commission_percent: 4.0, is_active: true, updated_at: now },
        { category_id: 'cat-ceramics', category_name: 'Ceramics & Handcrafts', category_commission_percent: 6.0, is_active: true, updated_at: now },
      ],
      seller_commissions: [
        { seller_id: 'usr_demo_seller', seller_name: 'Elena Rostova', shop_id: 'RTL-10024', store_name: 'Artisan Haven Studio', business_type: 'Retailer', seller_commission_percent: 4.0, seller_commission_active: true, updated_at: now },
        { seller_id: 'usr_pending_seller_1', seller_name: 'Marcus Vance', shop_id: 'WHS-10085', store_name: 'GreenWorks Woodcraft', business_type: 'Wholesaler', seller_commission_percent: 2.0, seller_commission_active: true, updated_at: now },
      ],
      updated_at: now,
    };

    
    // 5. Seed Categories
    const existingCategories = await drizzleDb.select().from(categoriesTable).limit(1);
    if (existingCategories.length === 0) {
      const defaultCategories = [
        { id: 'cat_electronics', name: 'Electronics', slug: 'electronics', icon: 'Smartphone', description: 'Gadgets and electronics', is_active: 1, created_at: now, updated_at: now },
        { id: 'cat_fashion', name: 'Fashion & Apparel', slug: 'fashion', icon: 'Shirt', description: 'Apparel and fashion', is_active: 1, created_at: now, updated_at: now },
        { id: 'cat_wholesale', name: 'Wholesale & B2B Bulk', slug: 'wholesale', icon: 'Package', description: 'Wholesale supplies', is_active: 1, created_at: now, updated_at: now },
        { id: 'cat_home', name: 'Home & Living', slug: 'home', icon: 'Home', description: 'Home decor', is_active: 1, created_at: now, updated_at: now },
      ];
      for (const cat of defaultCategories) {
        await insertNew(categoriesTable, cat);
      }
    }

    await insertNew(commissionSettingsTable, {
      id: 'singleton',
      platform_commission_enabled: defaultCommission.platform_commission_enabled ? 1 : 0,
      category_commission_enabled: defaultCommission.category_commission_enabled ? 1 : 0,
      seller_commission_enabled: defaultCommission.seller_commission_enabled ? 1 : 0,
      retailer_commission_percent: Number(defaultCommission.retailer_commission_percent || 3.0),
      wholesaler_commission_percent: Number(defaultCommission.wholesaler_commission_percent || 2.0),
      importer_commission_percent: Number(defaultCommission.importer_commission_percent || 1.5),
      cod_commission_percent: Number(defaultCommission.cod_commission_percent || 2.0),
      cod_fee: Number(defaultCommission.cod_fee || 0),
      category_commissions: JSON.stringify(defaultCommission.category_commissions || []),
      seller_commissions: JSON.stringify(defaultCommission.seller_commissions || []),
      updated_at: defaultCommission.updated_at || now,
    });

    console.log('✅ Database seeded successfully!');
  }
}
