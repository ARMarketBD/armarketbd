import { CartItem, Product } from '../types/marketplace';
import { secureFetch } from './authApi';

const CART_STORAGE_KEY = 'armarket_customer_cart_v1';
const WISHLIST_STORAGE_KEY = 'armarket_customer_wishlist_v1';

/**
 * Validates whether an item is a structurally valid CartItem
 */
function isValidCartItem(item: any): item is CartItem {
  return (
    item &&
    typeof item === 'object' &&
    item.product &&
    typeof item.product === 'object' &&
    typeof item.product.id === 'string' &&
    item.product.id.trim().length > 0 &&
    typeof item.product.price === 'number' &&
    typeof item.quantity === 'number' &&
    item.quantity > 0
  );
}

/**
 * Loads the client-side cart from localStorage.
 * Strict zero mock rule: If no cart exists in storage, returns an empty array [].
 */
export function loadLocalCart(): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isValidCartItem);
  } catch (err) {
    console.warn('[CartService] Error reading local cart:', err);
    return [];
  }
}

/**
 * Persists the client-side cart to localStorage.
 */
export function saveLocalCart(cart: CartItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    const cleanCart = (Array.isArray(cart) ? cart : []).filter(isValidCartItem);
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cleanCart));
  } catch (err) {
    console.warn('[CartService] Error saving local cart:', err);
  }
}

/**
 * Loads the client-side wishlist from localStorage.
 * Strict zero mock rule: If no wishlist exists, returns an empty array [].
 */
export function loadLocalWishlist(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(WISHLIST_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((id) => typeof id === 'string' && id.trim().length > 0);
  } catch (err) {
    console.warn('[WishlistService] Error reading local wishlist:', err);
    return [];
  }
}

/**
 * Persists the client-side wishlist to localStorage.
 */
export function saveLocalWishlist(ids: string[]): void {
  if (typeof window === 'undefined') return;
  try {
    const cleanIds = (Array.isArray(ids) ? ids : []).filter(
      (id) => typeof id === 'string' && id.trim().length > 0
    );
    localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(cleanIds));
  } catch (err) {
    console.warn('[WishlistService] Error saving local wishlist:', err);
  }
}

/**
 * Fetch authenticated customer's cart from backend API
 */
export async function fetchServerCart(): Promise<CartItem[] | null> {
  try {
    const res = await secureFetch('/api/user/cart');
    if (!res.ok) return null;
    const data = await res.json();
    if (data.success && Array.isArray(data.cart)) {
      return data.cart.filter(isValidCartItem);
    }
  } catch (err) {
    console.warn('[CartService] Error fetching user cart from server:', err);
  }
  return null;
}

/**
 * Sync authenticated customer's cart to backend API
 */
export async function syncServerCart(cart: CartItem[]): Promise<boolean> {
  try {
    const cleanCart = (Array.isArray(cart) ? cart : []).filter(isValidCartItem);
    const res = await secureFetch('/api/user/cart', {
      method: 'PUT',
      body: JSON.stringify({ cart: cleanCart }),
    });
    return res.ok;
  } catch (err) {
    console.warn('[CartService] Error syncing user cart with server:', err);
    return false;
  }
}

/**
 * Fetch authenticated customer's wishlist from backend API
 */
export async function fetchServerWishlist(): Promise<string[] | null> {
  try {
    const res = await secureFetch('/api/user/wishlist');
    if (!res.ok) return null;
    const data = await res.json();
    if (data.success && Array.isArray(data.wishlist)) {
      return data.wishlist.filter(
        (id: any) => typeof id === 'string' && id.trim().length > 0
      );
    }
  } catch (err) {
    console.warn('[WishlistService] Error fetching user wishlist from server:', err);
  }
  return null;
}

/**
 * Sync authenticated customer's wishlist to backend API
 */
export async function syncServerWishlist(wishlist: string[]): Promise<boolean> {
  try {
    const cleanWishlist = (Array.isArray(wishlist) ? wishlist : []).filter(
      (id) => typeof id === 'string' && id.trim().length > 0
    );
    const res = await secureFetch('/api/user/wishlist', {
      method: 'PUT',
      body: JSON.stringify({ wishlist: cleanWishlist }),
    });
    return res.ok;
  } catch (err) {
    console.warn('[WishlistService] Error syncing user wishlist with server:', err);
    return false;
  }
}
