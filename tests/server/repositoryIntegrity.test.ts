import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { db } from '../../app/Repositories/db';
import { RowWriter } from '../../app/Repositories/rowWriter';
import { database, initializeDatabase } from '../../database/drizzle';
import { DatabaseError } from '../../database/errors';

let sequence = 0;
const unique = (name: string) => `${name}_${process.pid}_${++sequence}`;
const row = (table: string, id: string) => database.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(id);
const count = async (sql: string, ...values: any[]) => (await database.prepare(`SELECT COUNT(*) AS n FROM ${sql}`).get(...values)).n;

const createUser = (role: 'buyer' | 'seller', extra: object = {}) =>
  db.createUser({
    name: 'Test Person',
    email: `${unique(role)}@example.test`,
    password_hash: 'hash',
    role,
    is_verified: true,
    verification_token: null,
    verification_token_expires: null,
    reset_token_hash: null,
    reset_token_expires: null,
    refresh_token_hash: null,
    two_factor_secret: null,
    two_factor_enabled: false,
    ...extra,
  } as any);
const createProduct = (sellerId: string, stock: number) =>
  db.createProduct({ seller_id: sellerId, seller_name: 'Shop', title: unique('Product'), description: '', price: 100, category: 'Test', stock, status: 'active', image_url: '' } as any);
const orderFor = (buyerId: string, productId: string, quantity = 1, extra: object = {}) =>
  db.createOrderWithInventoryStrict({
    buyer_id: buyerId,
    buyer_name: 'Buyer',
    items: [{ product_id: productId, title: 'P', price: 100, quantity }],
    total_product_price: 100 * quantity,
    total_amount: 100 * quantity,
    status: 'pending',
    ...extra,
  } as any);

beforeAll(async () => {
  await initializeDatabase();
});
afterEach(() => vi.restoreAllMocks());

describe(`repository on ${database.dialect}`, () => {
  it('stores users, products and orders in the database, not only in memory', async () => {
    const seller = await createUser('seller', { store_name: 'দোকান "One"' });
    const product = await createProduct(seller.id, 5);
    const buyer = await createUser('buyer');
    const { order } = await orderFor(buyer.id, product.id, 2);

    expect(await row('users', seller.id)).toMatchObject({ role: 'seller', store_name: 'দোকান "One"' });
    expect(await row('products', product.id)).toMatchObject({ seller_id: seller.id, stock: 3 });
    expect(await row('orders', order.id)).toMatchObject({ buyer_id: buyer.id, total_amount: 200, status: 'pending' });

    await db.updateOrderStatus(order.id, 'cancelled');
    expect(await row('orders', order.id)).toMatchObject({ status: 'cancelled' });
  });

  it('never sells more than the stock when customers order at the same moment', async () => {
    const product = await createProduct((await createUser('seller')).id, 3);
    const buyers = await Promise.all(Array.from({ length: 10 }, () => createUser('buyer')));
    const results = await Promise.allSettled(buyers.map((buyer) => orderFor(buyer.id, product.id)));

    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(3);
    for (const result of results) if (result.status === 'rejected') expect(result.reason.name).toBe('InventoryError');
    expect(await row('products', product.id)).toMatchObject({ stock: 0, status: 'out_of_stock' });
    expect(await count('orders WHERE items LIKE ?', `%${product.id}%`)).toBe(3);
  });

  it('creates one order when the same checkout is sent several times', async () => {
    const product = await createProduct((await createUser('seller')).id, 10);
    const buyer = await createUser('buyer');
    const key = unique('key');
    const results = await Promise.all(Array.from({ length: 5 }, () => orderFor(buyer.id, product.id, 1, { idempotency_key: key })));
    expect(new Set(results.map((result) => result.order.id)).size).toBe(1);
    expect(await row('products', product.id)).toMatchObject({ stock: 9 });
  });

  it('gives the stock back, in memory and in the database, when an order cannot be stored', async () => {
    const product = await createProduct((await createUser('seller')).id, 4);
    const buyer = await createUser('buyer');
    vi.spyOn(db, 'createOrder').mockRejectedValueOnce(new Error('no room'));
    await expect(orderFor(buyer.id, product.id, 2)).rejects.toThrow('no room');
    expect(db.getAllProducts().find((item) => item.id === product.id)).toMatchObject({ stock: 4, status: 'active' });
    expect(await row('products', product.id)).toMatchObject({ stock: 4 });
    // The next save must not think that the undone value is already stored.
    await orderFor(buyer.id, product.id, 2);
    expect(await row('products', product.id)).toMatchObject({ stock: 2 });
  });

  it('never pays out more than the balance when a seller asks many times at once', async () => {
    const seller = await createUser('seller');
    const ask = () =>
      db.executeSellerWithdrawalTransaction({ sellerId: seller.id, amount: 400, availableNetRevenue: 1000, paymentMethod: { provider: 'bKash', number: '0' } });
    const results = await Promise.all(Array.from({ length: 6 }, ask));
    expect(results.filter((result) => result.success)).toHaveLength(2);
    expect(await count('seller_withdrawals WHERE seller_id = ?', seller.id)).toBe(2);
    expect(await row('users', seller.id)).toMatchObject({ withdrawn_amount: 800 });
  });

  it('keeps every change when one list of a user is edited many times at once', async () => {
    const user = await createUser('buyer');
    await Promise.all(Array.from({ length: 12 }, (_, i) => db.changeUserList(user.id, 'saved_addresses' as any, (list) => [...list, { id: String(i) }] as any)));
    expect((db.getAllUsers().find((item) => item.id === user.id) as any).saved_addresses).toHaveLength(12);
  });

  it('undoes both sides when work around a repository call fails', async () => {
    const coupon = unique('CODE').toUpperCase();
    await expect(
      database.transaction(async () => {
        await database.prepare("INSERT INTO brands (id, name, slug) VALUES (?, 'x', ?)").run(coupon, coupon);
        throw new Error('stop');
      })
    ).rejects.toThrow('stop');
    expect(await row('brands', coupon)).toBeUndefined();
  });
});

describe('RowWriter', () => {
  const UPSERT = 'INSERT INTO brands (id, name, slug) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name, slug = excluded.slug';
  const brand = (id: string, name: string | null = id) => ({ id, values: [id, name, id] });

  it('sends only rows that changed', async () => {
    const writer = new RowWriter(UPSERT);
    const ids = Array.from({ length: 250 }, () => unique('row'));
    const prepare = vi.spyOn(database, 'prepare');
    await writer.save(() => ids.map((id) => brand(id)));
    expect(prepare).toHaveBeenCalledTimes(3);
    await writer.save(() => ids.map((id) => brand(id)));
    expect(prepare).toHaveBeenCalledTimes(3);
    await writer.save(() => ids.map((id, i) => brand(id, i === 7 ? 'changed' : id)));
    expect(prepare).toHaveBeenCalledTimes(4);
    expect((await row('brands', ids[7])).name).toBe('changed');
  });

  it('names a refused row and stores the others', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const writer = new RowWriter(UPSERT);
    const [good, bad, alsoGood] = [unique('good'), unique('bad'), unique('good')];
    expect(await writer.save(() => [brand(good), brand(bad, null), brand(alsoGood)])).toEqual([bad]);
    expect(await row('brands', good)).toBeDefined();
    expect(await row('brands', bad)).toBeUndefined();
    expect(await row('brands', alsoGood)).toBeDefined();
  });

  it('writes again after a rollback and does not hide a lost connection', async () => {
    const writer = new RowWriter(UPSERT);
    const id = unique('row');
    await database
      .transaction(async () => {
        await writer.save(() => [brand(id)]);
        throw new Error('stop');
      })
      .catch(() => {});
    expect(await row('brands', id)).toBeUndefined();
    await writer.save(() => [brand(id)]);
    expect(await row('brands', id)).toBeDefined();

    vi.spyOn(database, 'prepare').mockImplementation(() => {
      throw new DatabaseError('connection', 'gone');
    });
    await expect(writer.save(() => [brand(id, 'new')])).rejects.toMatchObject({ kind: 'connection' });
  });
});
