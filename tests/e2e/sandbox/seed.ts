// Test accounts and orders for the sandbox end-to-end tests. Runs before the app starts.
import bcrypt from 'bcryptjs';
import { db } from '../../../app/Repositories/db';
import { E2E } from './accounts';

if (!process.env.DATA_DIR || process.env.INTEGRATION_SANDBOX !== 'true') throw new Error('Run this only through the unified Playwright configuration.');

const password_hash = bcrypt.hashSync(E2E.password, 10);
const add = (name: string, email: string, role: string, extra = {}) =>
  db.createUser({ name, email, password_hash, role, is_verified: true, mobile_verified: true, account_active: true, two_factor_enabled: false, ...extra } as any);

await add('E2E Admin', E2E.admin, 'admin', { admin_type: 'super_admin' });
const seller = await add('E2E Seller', E2E.seller, 'seller', { seller_status: 'approved', business_type: 'Retailer', store_name: 'E2E Shop' });
const buyer = await add('E2E Buyer', 'buyer@example.test', 'buyer');
for (const id of [E2E.order, E2E.cancelledOrder]) {
  await db.createOrder({
    id,
    buyer_id: buyer.id,
    buyer_name: 'E2E Buyer',
    buyer_phone: '01812345678',
    buyer_address: 'House 2',
    buyer_district: 'Dhaka',
    buyer_thana: 'Dhanmondi',
    items: [{ product_id: 'e2e', title: 'Blue shirt', quantity: 1, price: 900, seller_id: seller.id }],
    total_amount: 1000,
    grand_total: 1000,
    due_amount: 1000,
    payment_choice: 'cod',
    status: 'packing',
  } as any);
}
process.exit(0);
