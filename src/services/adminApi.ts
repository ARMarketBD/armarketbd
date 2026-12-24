import { secureFetch } from './authApi';
import type { CommissionFreeDurationUnit, CommissionFreeStatus } from '../utils/commissionFree';

export interface AdminOverviewStats {
  totalSales: number;
  sellerCount: number;
  buyerCount: number;
  pendingVerifications: number;
  breakdown?: {
    approvedSellers: number;
    pendingSellers: number;
    suspendedSellers: number;
    rejectedSellers: number;
    totalOrders: number;
    completedOrders: number;
    pendingOrders: number;
  };
}

export interface SellerRecord {
  id: string;
  name: string;
  email: string;
  role: 'seller';
  seller_status: 'pending' | 'approved' | 'suspended' | 'rejected' | 'unverified' | string;
  business_type?: string;
  shop_id?: string;
  store_name?: string;
  store_description?: string;
  phone?: string;
  avatar?: string;
  address?: string;
  present_address?: string;
  permanent_address?: string;
  bio?: string;
  is_locked?: boolean;
  lock_reason?: string;
  is_verified: boolean;
  two_factor_enabled: boolean;
  productCount: number;
  totalSalesAmount: number;
  kyc_data?: {
    nid_front_url?: string;
    nid_back_url?: string;
    trade_license_url?: string;
    photo_url?: string;
    present_address?: string;
    permanent_address?: string;
    submitted_at?: string;
  };
  commission_free_start_at?: string | null;
  commission_free_end_at?: string | null;
  commission_free_duration_value?: number | null;
  commission_free_duration_unit?: CommissionFreeDurationUnit | null;
  commission_free_status?: CommissionFreeStatus;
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

export interface CustomerRecord {
  id: string;
  name: string;
  email: string;
  role: 'buyer';
  customer_id: string;
  phone?: string;
  avatar?: string;
  address?: string;
  bio?: string;
  is_verified: boolean;
  orderCount: number;
  totalSpent: number;
  created_at: string;
}

export interface CourierDispatchRecord {
  provider: 'steadfast' | 'pathao' | 'paperfly';
  tracking_id: string;
  consignment_id?: string;
  dispatched_at: string;
  courier_status: 'pending' | 'in_transit' | 'delivered' | 'cancelled' | 'failed';
  pickup_requested: boolean;
  raw_payload?: any;
  last_sync_at?: string;
}

export interface OrderRecord {
  id: string;
  buyer_id: string;
  buyer_name: string;
  buyer_customer_id?: string;
  buyer_phone?: string;
  buyer_address?: string;
  buyer_district?: string;
  items: OrderItem[];
  total_amount: number;
  cod_amount?: number;
  total_weight_kg?: number;
  order_segment?: 'retail' | 'wholesale' | 'import';
  payment_choice?: 'advance' | 'full';
  advance_percent?: number;
  advance_amount?: number;
  paid_amount?: number;
  due_amount?: number;
  payment_method?: string;
  payment_gateway?: string;
  paymentGateway?: string;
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
  is_advance_paid?: boolean;
  requires_advance?: boolean;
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
  ivr_status?:
    | 'pending'
    | 'calling'
    | 'confirmed'
    | 'cancelled'
    | 'unanswered'
    | 'busy'
    | 'failed'
    | 'manual_review_needed'
    | 'transferred_to_agent'
    | string;
  ivr_attempts?: number;
  ivr_last_call?: string;
  ivr_next_retry?: string;
  ivr_call_id?: string;
  ivr_notes?: string;
  cancellation_reason?: string;
  courier_dispatch?: CourierDispatchRecord;
  customer_level_summary?: {
    level: string;
    level_label: string;
    completed_orders: number;
    total_purchase: number;
  };
  created_at: string;
  updated_at: string;
}

export interface ActivityLog {
  id: string;
  action: string;
  user: string;
  ip: string;
  timestamp: string;
  status: 'success' | 'warning' | 'pending' | 'danger';
  details: string;
}

export interface AdvancePaymentAccountsInfo {
  bkashNumber: string;
  bkashAccountType: 'Merchant' | 'Personal' | 'Agent' | string;
  nagadNumber: string;
  nagadAccountType: 'Merchant' | 'Personal' | 'Agent' | string;
  rocketNumber: string;
  rocketAccountType: 'Merchant' | 'Personal' | 'Agent' | string;
  bankName: string;
  bankAccountName: string;
  bankAccountNumber: string;
  bankBranch: string;
  bankRoutingNumber: string;
  instructionsBn: string;
  instructionsEn: string;
}

export interface AdvancePaymentSettings {
  minAdvancePercent: number;
  allowFullPayment: boolean;
  accountsInfo: AdvancePaymentAccountsInfo;
  updatedAt?: string;
}

export interface IpNumberApiSettings {
  gatewayUrl: string;
  apiAuthKey: string;
  encryptedAuthKey?: string;
  autoRetryPolicy: boolean;
  maxRetries: number;
  retryInterval: number;
  supportTransferExt: string;
  autoDistribution: boolean;
  lastUpdated?: string;
}

export interface PlatformSettings {
  generalIdentity: {
    siteTitle: string;
    siteTagline: string;
    contactEmail: string;
    supportHotline: string;
    address: string;
    copyright: string;
  };
  seo: {
    metaTitle: string;
    metaDescription: string;
    keywords: string;
    xmlSitemapEnabled: boolean;
    lastSitemapGenerated: string;
    sitemapUrlsCount: number;
    robotsTxt: string;
  };
  paymentTax: {
    currency: string;
    currencySymbol: string;
    vatRatePercent: number;
    advancePaymentRequired: boolean;
    advancePaymentPercent: number;
    codEnabled: boolean;
    bkashEnabled: boolean;
    nagadEnabled: boolean;
    rocketEnabled: boolean;
    stripeEnabled: boolean;
    sslCommerzEnabled: boolean;
  };
  marketplace: {
    sellerCommissionPercent: number;
    minWithdrawalAmount: number;
    autoApproveProducts: boolean;
    maintenanceMode: boolean;
    maintenanceMessage: string;
    aiModerationSensitivity: string;
  };
  advancePayment?: AdvancePaymentSettings;
  ipNumberApi?: IpNumberApiSettings;
}

export const adminApi = {
  /**
   * Fetch Super Admin aggregated metrics
   */
  async getOverviewStats(): Promise<{ success: boolean; data?: AdminOverviewStats; error?: string }> {
    try {
      const res = await secureFetch('/api/admin/overview-stats');
      const json = await res.json();
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to retrieve overview stats' };
      }
      return { success: true, data: json };
    } catch {
      return { success: false, error: 'Network error retrieving admin stats' };
    }
  },

  /**
   * Fetch all registered sellers
   */
  async getSellers(): Promise<{ success: boolean; sellers?: SellerRecord[]; error?: string }> {
    try {
      const res = await secureFetch('/api/admin/sellers');
      const json = await res.json();
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to retrieve sellers' };
      }
      return { success: true, sellers: json.sellers || [] };
    } catch {
      return { success: false, error: 'Network error retrieving sellers' };
    }
  },

  /**
   * Fetch all registered customers
   */
  async getCustomers(): Promise<{ success: boolean; customers?: CustomerRecord[]; error?: string }> {
    try {
      const res = await secureFetch('/api/admin/customers');
      const json = await res.json();
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to retrieve customers' };
      }
      return { success: true, customers: json.customers || [] };
    } catch {
      return { success: false, error: 'Network error retrieving customers' };
    }
  },

  /**
   * Approve, Suspend, or Reject a seller
   */
  async updateSellerStatus(
    id: string,
    status: 'approved' | 'suspended' | 'rejected' | 'pending' | 'need_docs'
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
      const res = await secureFetch(`/api/admin/sellers/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to update seller status' };
      }
      return { success: true, message: json.message };
    } catch {
      return { success: false, error: 'Network error updating seller status' };
    }
  },

  async transferSellerRole(
    id: string,
    businessType: string
  ): Promise<{ success: boolean; message?: string; error?: string; seller?: any }> {
    try {
      const res = await secureFetch(`/api/admin/sellers/${id}/transfer-role`, {
        method: 'PATCH',
        body: JSON.stringify({ business_type: businessType }),
      });
      const json = await res.json();
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to transfer seller role' };
      }
      return { success: true, message: json.message, seller: json.seller };
    } catch {
      return { success: false, error: 'Network error transferring seller role' };
    }
  },

  /**
   * Lock or unlock a seller account
   */
  async lockSeller(
    id: string,
    is_locked: boolean,
    reason?: string
  ): Promise<{ success: boolean; message?: string; is_locked?: boolean; error?: string }> {
    try {
      const res = await secureFetch(`/api/admin/sellers/${id}/lock`, {
        method: 'PATCH',
        body: JSON.stringify({ is_locked, reason }),
      });
      const json = await res.json();
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to update seller lock status' };
      }
      return { success: true, message: json.message, is_locked: json.is_locked };
    } catch {
      return { success: false, error: 'Network error updating seller lock status' };
    }
  },

  /**
   * Update full seller profile by Admin
   */
  async updateSellerAdmin(
    id: string,
    data: Partial<SellerRecord>
  ): Promise<{ success: boolean; message?: string; seller?: any; error?: string }> {
    try {
      const res = await secureFetch(`/api/admin/sellers/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to update seller profile' };
      }
      return { success: true, message: json.message, seller: json.seller };
    } catch {
      return { success: false, error: 'Network error updating seller profile' };
    }
  },

  /**
   * Delete seller account permanently
   */
  async deleteSeller(
    id: string
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
      const res = await secureFetch(`/api/admin/sellers/${id}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to delete seller account' };
      }
      return { success: true, message: json.message };
    } catch {
      return { success: false, error: 'Network error deleting seller account' };
    }
  },

  /**
   * Get all orders
   */
  async getOrders(): Promise<{ success: boolean; orders?: OrderRecord[]; error?: string }> {
    try {
      const res = await secureFetch('/api/admin/orders');
      const json = await res.json();
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to retrieve orders' };
      }
      return { success: true, orders: json.orders || [] };
    } catch {
      return { success: false, error: 'Network error retrieving orders' };
    }
  },

  /**
   * Update order status
   */
  async updateOrderStatus(
    orderId: string,
    status: OrderRecord['status'],
    courier_dispatch?: any
  ): Promise<{ success: boolean; order?: OrderRecord; message?: string; error?: string }> {
    try {
      const cleanOrderId = String(orderId || '').trim();
      const encodedId = encodeURIComponent(cleanOrderId);

      // Primary endpoint with encoded ID
      const res = await secureFetch(`/api/admin/orders/${encodedId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          courier_dispatch,
          order_id: cleanOrderId,
          id: cleanOrderId,
        }),
      });

      const json = await res.json().catch(() => null);

      if (res.ok && json && json.success) {
        return {
          success: true,
          order: json.order,
          message: json.message,
        };
      }

      // Secondary fallback endpoint
      const fallbackRes = await secureFetch('/api/admin/orders/status', {
        method: 'POST',
        body: JSON.stringify({
          status,
          courier_dispatch,
          order_id: cleanOrderId,
          id: cleanOrderId,
        }),
      });

      const fallbackJson = await fallbackRes.json().catch(() => null);
      if (fallbackRes.ok && fallbackJson && fallbackJson.success) {
        return {
          success: true,
          order: fallbackJson.order,
          message: fallbackJson.message,
        };
      }

      return {
        success: false,
        error:
          json?.error ||
          fallbackJson?.error ||
          `Failed to update order status (HTTP ${res.status || fallbackRes.status})`,
      };
    } catch (err: any) {
      console.error('adminApi.updateOrderStatus error:', err);
      return { success: false, error: err?.message || 'Network error updating order status' };
    }
  },

  /**
   * Get activity logs
   */
  async getActivityLogs(): Promise<{ success: boolean; logs?: ActivityLog[]; error?: string }> {
    try {
      const res = await secureFetch('/api/admin/activity-logs');
      const json = await res.json();
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to retrieve logs' };
      }
      return { success: true, logs: json.logs || [] };
    } catch {
      return { success: false, error: 'Network error retrieving activity logs' };
    }
  },

  /**
   * Get platform settings
   */
  async getPlatformSettings(): Promise<{ success: boolean; settings?: PlatformSettings; error?: string }> {
    try {
      const res = await secureFetch('/api/admin/platform-settings');
      const json = await res.json();
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to retrieve settings' };
      }
      return { success: true, settings: json.settings };
    } catch {
      return { success: false, error: 'Network error retrieving settings' };
    }
  },

  /**
   * Save platform settings
   */
  async savePlatformSettings(
    section: string,
    data: any
  ): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
      const res = await secureFetch('/api/admin/platform-settings', {
        method: 'POST',
        body: JSON.stringify({ section, data }),
      });
      const json = await res.json();
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to save settings' };
      }
      return { success: true, message: json.message };
    } catch {
      return { success: false, error: 'Network error saving settings' };
    }
  },

  /**
   * Update Profile Details (Name, Email, Phone, Bio, etc.)
   */
  async updateProfile(data: {
    name?: string;
    email?: string;
    phone?: string;
    avatar?: string;
    cover_photo?: string;
    bio?: string;
    address?: string;
    store_name?: string;
    store_description?: string;
  }): Promise<{ success: boolean; user?: any; message?: string; error?: string }> {
    try {
      const res = await secureFetch('/api/user/profile', {
        method: 'PUT',
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to update profile' };
      }
      return { success: true, user: json.user, message: json.message };
    } catch {
      return { success: false, error: 'Network error updating profile' };
    }
  },

  /**
   * Update Security Credentials (Email & Password change)
   */
  async updateSecurity(data: {
    email?: string;
    current_password?: string;
    new_password?: string;
  }): Promise<{ success: boolean; user?: any; message?: string; error?: string }> {
    try {
      const res = await secureFetch('/api/user/security', {
        method: 'PUT',
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to update security credentials' };
      }
      return { success: true, user: json.user, message: json.message };
    } catch {
      return { success: false, error: 'Network error updating security credentials' };
    }
  },

  /**
   * Fetch Live Admin Notifications
   */
  async getNotifications(): Promise<{ success: boolean; notifications?: any[]; error?: string }> {
    try {
      const res = await secureFetch('/api/admin/notifications');
      const json = await res.json();
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to fetch notifications' };
      }
      return { success: true, notifications: json.notifications || [] };
    } catch {
      return { success: false, error: 'Network error fetching notifications' };
    }
  },

  /**
   * Mark Admin Notifications as Read
   */
  async markNotificationsRead(notificationId?: string, targetView?: string): Promise<{ success: boolean }> {
    try {
      const res = await secureFetch('/api/admin/notifications/mark-read', {
        method: 'PATCH',
        body: JSON.stringify({ notificationId, targetView }),
      });
      return { success: res.ok };
    } catch {
      return { success: false };
    }
  },

  /**
   * Get all products (Admin)
   */
  async getProducts(): Promise<{ success: boolean; products?: any[]; count?: number; error?: string }> {
    try {
      const res = await secureFetch('/api/admin/products');
      const json = await res.json();
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to fetch products' };
      }
      return { success: true, products: json.products || [], count: json.count || 0 };
    } catch {
      return { success: false, error: 'Network error fetching products' };
    }
  },

  /**
   * Create Product (Admin)
   */
  async createProduct(data: any): Promise<{ success: boolean; product?: any; message?: string; error?: string }> {
    try {
      const res = await secureFetch('/api/admin/products', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to create product' };
      }
      return { success: true, product: json.product, message: json.message };
    } catch {
      return { success: false, error: 'Network error creating product' };
    }
  },

  /**
   * Update Product (Admin)
   */
  async updateProduct(id: string, data: any): Promise<{ success: boolean; product?: any; message?: string; error?: string }> {
    try {
      const res = await secureFetch(`/api/admin/products/${id}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to update product' };
      }
      return { success: true, product: json.product, message: json.message };
    } catch {
      return { success: false, error: 'Network error updating product' };
    }
  },

  /**
   * Update Courier Shipment Status
   */
  async updateCourierStatus(id: string, status: string): Promise<{ success: boolean; product?: any; trackingId?: string; message?: string; error?: string }> {
    try {
      const res = await secureFetch(`/api/admin/products/${id}/courier-status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to update courier status' };
      }
      return { success: true, product: json.product, trackingId: json.trackingId, message: json.message };
    } catch {
      return { success: false, error: 'Network error updating courier status' };
    }
  },

  /**
   * Delete Product (Admin)
   */
  async deleteProduct(id: string): Promise<{ success: boolean; message?: string; error?: string }> {
    try {
      const res = await secureFetch(`/api/admin/products/${id}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to delete product' };
      }
      return { success: true, message: json.message };
    } catch {
      return { success: false, error: 'Network error deleting product' };
    }
  },

  /**
   * Generate Native AI Meta Data (SEO Title, Description 4 steps, Keywords, Meta Desc)
   */
  async generateProductMeta(data: {
    title: string;
    category?: string;
    vendor_type?: string;
    brand?: string;
    image_url?: string;
    extra_context?: string;
  }): Promise<{
    success: boolean;
    data?: {
      description: string;
      meta_title: string;
      meta_keywords: string;
      meta_description: string;
    };
    memoryToken?: string;
    error?: string;
  }> {
    try {
      const res = await secureFetch('/api/admin/generate-product-meta', {
        method: 'POST',
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) {
        return { success: false, error: json.error || 'Failed to generate AI Meta data' };
      }
      return { success: true, data: json.data, memoryToken: json.memoryToken };
    } catch {
      return { success: false, error: 'Network error generating AI Meta data' };
    }
  },

  /**
   * Trigger Test IVR Call to verify PBX gateway connectivity
   */
  async triggerIvrTestCall(phone?: string, testOrderId?: string): Promise<{
    success: boolean;
    httpStatus: number;
    latencyMs: number;
    gatewayUrl: string;
    status: string;
    message: string;
    payloadSent?: any;
    responseBody?: any;
    error?: string;
  }> {
    try {
      const res = await secureFetch('/api/admin/ivr/test-call', {
        method: 'POST',
        body: JSON.stringify({ phone, test_order_id: testOrderId }),
      });
      const data = await res.json();
      return data;
    } catch (err: any) {
      return {
        success: false,
        httpStatus: 500,
        latencyMs: 0,
        gatewayUrl: '',
        status: 'failed',
        message: 'Failed to communicate with IVR gateway server',
        error: err.message,
      };
    }
  },

  /**
   * Dispatch Outbound IVR Call for an existing order
   */
  async dispatchIvrCall(orderId: string, phone?: string): Promise<{
    success: boolean;
    callId?: string;
    latencyMs?: number;
    message?: string;
    error?: string;
  }> {
    try {
      const res = await secureFetch('/api/admin/ivr/dispatch-call', {
        method: 'POST',
        body: JSON.stringify({ order_id: orderId, phone }),
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err.message || 'Network error dispatching IVR call' };
    }
  },

  /**
   * Simulate a DTMF keypress (1: Confirm, 2: Cancel, 9: Support, unanswered, busy)
   */
  async simulateIvrKeypress(
    orderId: string,
    keypress: '1' | '2' | '9' | 'unanswered' | 'busy'
  ): Promise<{
    success: boolean;
    action?: string;
    order?: OrderRecord;
    message?: string;
    error?: string;
  }> {
    try {
      const res = await secureFetch('/api/admin/ivr/simulate-keypress', {
        method: 'POST',
        body: JSON.stringify({ order_id: orderId, keypress }),
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err.message || 'Network error simulating keypress' };
    }
  },

  /**
   * Get Live Confirmation Calls & Queue Monitor Snapshot
   */
  async getLiveIvrMonitor(): Promise<LiveMonitorResponse> {
    try {
      const res = await secureFetch('/api/admin/ivr/live-monitor');
      const data = await res.json();
      return data;
    } catch (err: any) {
      return {
        success: false,
        stats: {
          activeCount: 0,
          queuedCount: 0,
          failedCount: 0,
          confirmedCount: 0,
          totalChannels: 2,
          availableChannels: 2,
        },
        activeCalls: [],
        queuedCalls: [],
        failedCalls: [],
        confirmedCalls: [],
        gateway: {
          connected: false,
          provider: 'AR Market BD IP PBX Gateway',
          audioCodec: 'G.711u',
          concurrentLimit: 2,
        },
      };
    }
  },

  /**
   * Manual Action Button 1: Confirmed
   * Manually confirm an order and update its status
   */
  async manualConfirmIvrOrder(orderId: string): Promise<{
    success: boolean;
    action?: string;
    order?: OrderRecord;
    message?: string;
    error?: string;
  }> {
    try {
      const res = await secureFetch('/api/admin/ivr/manual-confirm', {
        method: 'POST',
        body: JSON.stringify({ order_id: orderId }),
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to confirm order manually' };
    }
  },

  /**
   * Manual Action Button 2: Cancelled
   * Manually cancel an order
   */
  async manualCancelIvrOrder(orderId: string, reason?: string): Promise<{
    success: boolean;
    action?: string;
    order?: OrderRecord;
    message?: string;
    error?: string;
  }> {
    try {
      const res = await secureFetch('/api/admin/ivr/manual-cancel', {
        method: 'POST',
        body: JSON.stringify({ order_id: orderId, reason }),
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to cancel order manually' };
    }
  },

  /**
   * Manual Action Button 2b: Mark Unanswered / No Answer
   * Moves order to Failed Calls & Unanswered and frees channel slot for next queued order
   */
  async manualUnansweredIvrOrder(orderId: string, reason?: string): Promise<{
    success: boolean;
    action?: string;
    order?: OrderRecord;
    message?: string;
    error?: string;
  }> {
    try {
      const res = await secureFetch('/api/admin/ivr/manual-unanswered', {
        method: 'POST',
        body: JSON.stringify({ order_id: orderId, reason }),
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to mark order as unanswered' };
    }
  },

  /**
   * Manual Action Button 3: Retry Call
   * Manually redial an order immediately
   */
  async manualRetryIvrOrder(orderId: string, phone?: string): Promise<{
    success: boolean;
    action?: string;
    status?: string;
    order?: OrderRecord;
    message?: string;
    error?: string;
  }> {
    try {
      const res = await secureFetch('/api/admin/ivr/manual-retry', {
        method: 'POST',
        body: JSON.stringify({ order_id: orderId, phone }),
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to retry calling order' };
    }
  },

  /**
   * Verify or Reject Order Advance / Full Payment
   */
  async verifyOrderPayment(
    orderId: string,
    action: 'approve' | 'reject' = 'approve',
    notes?: string
  ): Promise<{
    success: boolean;
    message?: string;
    order?: OrderRecord;
    error?: string;
  }> {
    try {
      const cleanId = String(orderId || '').trim();
      const res = await secureFetch('/api/admin/verify-payment', {
        method: 'POST',
        body: JSON.stringify({
          order_id: cleanId,
          orderId: cleanId,
          id: cleanId,
          action,
          notes,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.success) {
        // Fallback to path-based endpoint with properly encoded ID
        const fallbackRes = await secureFetch(
          `/api/admin/orders/${encodeURIComponent(cleanId)}/verify-payment`,
          {
            method: 'POST',
            body: JSON.stringify({
              order_id: cleanId,
              orderId: cleanId,
              action,
              notes,
            }),
          }
        );
        const fallbackData = await fallbackRes.json().catch(() => ({}));
        return fallbackData;
      }
      return data;
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to verify payment' };
    }
  },

  /**
   * Get Advance Payment settings (for admin or checkout)
   */
  async getAdvancePaymentSettings(): Promise<{
    success: boolean;
    settings?: AdvancePaymentSettings;
    error?: string;
  }> {
    try {
      const res = await fetch('/api/advance-payment/settings');
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to fetch advance payment settings' };
    }
  },

  /**
   * Save Advance Payment settings
   */
  async saveAdvancePaymentSettings(settings: AdvancePaymentSettings): Promise<{
    success: boolean;
    settings?: any;
    error?: string;
  }> {
    return this.savePlatformSettings('advancePayment', settings);
  },

  /**
   * Fetch all seller withdrawal requests and pending/ready/paid summary aggregates
   */
  async getSellerWithdrawals(): Promise<{
    success: boolean;
    withdrawals?: AdminWithdrawalRecord[];
    pendingAmount?: number;
    pendingCount?: number;
    awaitingReviewAmount?: number;
    awaitingReviewCount?: number;
    readyAmount?: number;
    readyCount?: number;
    paidAmount?: number;
    paidCount?: number;
    error?: string;
  }> {
    try {
      const res = await secureFetch('/api/admin/withdrawals');
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to load seller withdrawal requests' };
    }
  },

  /**
   * Update seller payment request status across Pending, Ready, Paid (completed), or Rejected
   */
  async updateSellerWithdrawalStatus(
    id: string,
    status: 'pending' | 'ready' | 'completed' | 'rejected',
    adminNote?: string
  ): Promise<{
    success: boolean;
    message?: string;
    withdrawal?: AdminWithdrawalRecord;
    withdrawals?: AdminWithdrawalRecord[];
    error?: string;
  }> {
    try {
      const res = await secureFetch(`/api/admin/withdrawals/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, adminNote }),
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err.message || 'Failed to update withdrawal status' };
    }
  },

  /**
   * Permanently disabled: Mock order simulation
   */
  async simulateBulkIvrOrders(_count: number = 3): Promise<{
    success: boolean;
    count?: number;
    orders?: any[];
    message?: string;
    error?: string;
  }> {
    return {
      success: false,
      error: 'Creating simulated or dummy orders is permanently disabled.',
    };
  },

  /**
   * Fetch all community/seller feed posts for Admin moderation with optional status & search filters
   */
  async getFeedPosts(params?: {
    status?: 'all' | 'published' | 'unpublished';
    q?: string;
  }): Promise<{
    success: boolean;
    posts?: AdminFeedPostItem[];
    stats?: AdminFeedPostStats;
    error?: string;
  }> {
    try {
      const qs = new URLSearchParams();
      if (params?.status && params.status !== 'all') qs.append('status', params.status);
      if (params?.q && params.q.trim()) qs.append('q', params.q.trim());
      const queryStr = qs.toString();
      const res = await secureFetch(`/api/admin/posts${queryStr ? `?${queryStr}` : ''}`);
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to load feed posts' };
    }
  },

  /**
   * Publish or Unpublish (Hide) a feed post
   */
  async updateFeedPostStatus(
    id: string,
    status: 'published' | 'unpublished'
  ): Promise<{
    success: boolean;
    message?: string;
    post?: AdminFeedPostItem;
    error?: string;
  }> {
    try {
      const res = await secureFetch(`/api/admin/posts/${encodeURIComponent(id)}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to update feed post status' };
    }
  },

  /**
   * Pin or Unpin a feed post
   */
  async toggleFeedPostPin(
    id: string,
    is_pinned: boolean
  ): Promise<{
    success: boolean;
    message?: string;
    post?: AdminFeedPostItem;
    error?: string;
  }> {
    try {
      const res = await secureFetch(`/api/admin/posts/${encodeURIComponent(id)}/pin`, {
        method: 'PATCH',
        body: JSON.stringify({ is_pinned }),
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to update feed post pin state' };
    }
  },

  /**
   * Permanently delete a feed post
   */
  async deleteFeedPost(id: string): Promise<{
    success: boolean;
    message?: string;
    error?: string;
  }> {
    try {
      const res = await secureFetch(`/api/admin/posts/${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to delete feed post' };
    }
  },

  async getLowStockProducts(): Promise<{
    success: boolean;
    threshold?: number;
    products?: LowStockProductRecord[];
    summary?: {
      lowStockCount: number;
      criticalCount: number;
      outOfStockCount: number;
    };
    error?: string;
  }> {
    try {
      const res = await secureFetch('/api/admin/products/low-stock');
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to load low stock products' };
    }
  },

  async sendLowStockNotification(productId: string): Promise<{
    success: boolean;
    message?: string;
    product?: any;
    meta?: {
      product_id: string;
      seller_id: string;
      last_notified_stock: number;
      last_notified_at: string;
      last_notified_by: string | null;
      last_source: string;
      notification_count: number;
      updated_at: string;
    } | null;
    error?: string;
  }> {
    try {
      const res = await secureFetch(
        `/api/admin/products/${encodeURIComponent(productId)}/low-stock-notify`,
        {
          method: 'POST',
        }
      );
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to send low stock notification' };
    }
  },

  async getCommunicationSettings(): Promise<{
    success: boolean;
    settings?: CommunicationSettingsMasked;
    queueStats?: CommunicationQueueStats;
    error?: string;
  }> {
    try {
      const res = await secureFetch('/api/admin/communication/settings');
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to fetch communication settings.' };
    }
  },

  async saveSmsSettings(payload: Record<string, any>): Promise<{
    success: boolean;
    settings?: CommunicationSettingsMasked;
    message?: string;
    error?: string;
  }> {
    try {
      const res = await secureFetch('/api/admin/communication/sms', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to save SMS Gateway settings.' };
    }
  },

  async saveEmailSettings(payload: Record<string, any>): Promise<{
    success: boolean;
    settings?: CommunicationSettingsMasked;
    message?: string;
    error?: string;
  }> {
    try {
      const res = await secureFetch('/api/admin/communication/email', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to save Email Gateway settings.' };
    }
  },

  async refreshSmsBalance(): Promise<{ success: boolean; settings?: CommunicationSettingsMasked; error?: string }> {
    try {
      const res = await secureFetch('/api/admin/communication/sms/balance', { method: 'POST' });
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to check the SMS balance.' };
    }
  },

  async testSmsConnection(testPhone: string): Promise<{
    success: boolean;
    status?: string;
    provider?: string;
    message?: string;
    error?: string;
    settings?: CommunicationSettingsMasked;
  }> {
    try {
      const res = await secureFetch('/api/admin/communication/sms/test', {
        method: 'POST',
        body: JSON.stringify({ testPhone }),
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, status: 'error', error: err?.message || 'Failed to test SMS connection.' };
    }
  },

  async testEmailConnection(testEmail: string): Promise<{
    success: boolean;
    status?: string;
    provider?: string;
    message?: string;
    error?: string;
    settings?: CommunicationSettingsMasked;
  }> {
    try {
      const res = await secureFetch('/api/admin/communication/email/test', {
        method: 'POST',
        body: JSON.stringify({ testEmail }),
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, status: 'error', error: err?.message || 'Failed to test Email connection.' };
    }
  },

  async getCommunicationLogs(params?: {
    channel?: string;
    category?: string;
    status?: string;
    search?: string;
    limit?: number;
    offset?: number;
  }): Promise<{
    success: boolean;
    logs?: CommunicationLogItem[];
    total?: number;
    queueStats?: CommunicationQueueStats;
    error?: string;
  }> {
    try {
      const qs = new URLSearchParams();
      if (params?.channel && params.channel !== 'all') qs.set('channel', params.channel);
      if (params?.category && params.category !== 'all') qs.set('category', params.category);
      if (params?.status && params.status !== 'all') qs.set('status', params.status);
      if (params?.search) qs.set('search', params.search);
      if (params?.limit) qs.set('limit', String(params.limit));
      if (params?.offset) qs.set('offset', String(params.offset));
      const res = await secureFetch(`/api/admin/communication/logs?${qs.toString()}`);
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to load communication logs.' };
    }
  },

  async flushNotificationQueue(): Promise<{
    success: boolean;
    processed?: number;
    sent?: number;
    failed?: number;
    queueStats?: CommunicationQueueStats;
    error?: string;
  }> {
    try {
      const res = await secureFetch('/api/admin/communication/queue/flush', {
        method: 'POST',
        body: JSON.stringify({}),
      });
      return await res.json();
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to flush notification queue.' };
    }
  },
};

export interface LowStockProductRecord {
  id: string;
  title: string;
  sku: string;
  category: string;
  brand: string;
  vendor_type: string;
  price: number;
  stock: number;
  status: string;
  image_url: string;
  updated_at: string;
  created_at: string;
  seller_id: string;
  seller_name: string;
  store_name: string;
  business_type: string;
  shop_id: string;
  seller_phone: string;
  seller_email: string;
  seller_status: string;
  last_notified_at: string | null;
  last_notified_by: string | null;
  last_source: string | null;
  notification_count: number;
  seller_notification_unread: boolean;
}

export interface AdminFeedPostItem {
  id: string;
  author_id: string;
  author_name: string;
  author_email?: string;
  author_avatar?: string;
  author_role?: string;
  author_store_name?: string;
  author_seller_status?: string;
  author_is_locked?: boolean;
  group?: string;
  tag?: string;
  article_title?: string;
  content: string;
  image_url?: string;
  image_urls?: string[];
  video_url?: string;
  status: 'published' | 'unpublished';
  is_pinned: boolean;
  created_at: string;
  updated_at?: string;
  moderated_at?: string;
}

export interface AdminFeedPostStats {
  total: number;
  published: number;
  unpublished: number;
  pinned: number;
}

export interface AdminWithdrawalRecord {
  id: string;
  request_code?: string;
  seller_id: string;
  store_name?: string;
  seller_name?: string;
  seller_email?: string;
  shop_id?: string;
  amount: number;
  status: 'pending' | 'ready' | 'approved' | 'completed' | 'rejected';
  payment_method_id: string;
  payment_provider: string;
  account_type?: string;
  account_number: string;
  account_holder_name?: string;
  bank_name?: string;
  branch_name?: string;
  routing_code?: string;
  note?: string;
  admin_note?: string;
  paid_at?: string;
  processed_at?: string;
  created_at: string;
  updated_at: string;
}

export interface ActiveCallItem {
  callId: string;
  orderId: string;
  phone: string;
  customerName: string;
  amount: number;
  startedAt: number;
  durationSeconds: number;
  trunk: string;
  attempts: number;
}

export interface QueuedCallItem {
  orderId: string;
  phone: string;
  customerName: string;
  amount: number;
  enqueuedAt: number;
  queuePosition: number;
  attempts: number;
}

export interface FailedCallItem {
  orderId: string;
  phone: string;
  customerName: string;
  amount: number;
  status: string;
  ivr_status: string;
  attempts: number;
  lastCallAt?: string;
  nextRetryAt?: string;
  notes?: string;
}

export interface ConfirmedCallItem {
  orderId: string;
  phone: string;
  customerName: string;
  amount: number;
  status: string;
  ivr_status: string;
  confirmedAt?: string;
  notes?: string;
}

export interface LiveMonitorResponse {
  success: boolean;
  stats: {
    activeCount: number;
    queuedCount: number;
    failedCount: number;
    confirmedCount: number;
    totalChannels: number;
    availableChannels: number;
  };
  activeCalls: ActiveCallItem[];
  queuedCalls: QueuedCallItem[];
  failedCalls: FailedCallItem[];
  confirmedCalls: ConfirmedCallItem[];
  gateway: {
    connected: boolean;
    provider: string;
    audioCodec: string;
    concurrentLimit: number;
  };
}

export interface CommunicationQueueStats {
  pending: number;
  failed: number;
  permanent_failure: number;
  sent: number;
}

export interface CommunicationSettingsMasked {
  sms_enabled: boolean;
  sms_provider: 'ssl_wireless' | 'bulksmsbd' | 'mimsms' | 'twilio' | 'custom_http';
  sms_api_url: string;
  has_sms_api_key: boolean;
  sms_api_key_masked: string;
  has_sms_api_secret: boolean;
  sms_api_secret_masked: string;
  sms_username: string;
  sms_order_updates_enabled: boolean;
  sms_balance: number | null;
  sms_balance_expires_at: string | null;
  sms_balance_checked_at: string | null;
  sms_sender_id: string;
  sms_sandbox_mode: boolean;
  sms_connection_status: string;
  sms_last_tested_at: string | null;
  sms_last_error: string | null;
  email_enabled: boolean;
  email_provider: 'custom_smtp' | 'sendgrid' | 'mailgun' | 'resend';
  email_smtp_host: string;
  email_smtp_port: number;
  email_smtp_secure: boolean;
  email_smtp_user: string;
  has_email_smtp_pass: boolean;
  email_smtp_pass_masked: string;
  email_api_url: string;
  has_email_api_key: boolean;
  email_api_key_masked: string;
  email_domain: string;
  email_sender_address: string;
  email_sender_name: string;
  email_sandbox_mode: boolean;
  email_connection_status: string;
  email_last_tested_at: string | null;
  email_last_error: string | null;
  updated_by: string | null;
  updated_at: string;
}

export interface CommunicationLogItem {
  id: string;
  channel: 'sms' | 'email' | 'in_app';
  category: string;
  provider: string;
  recipient_masked: string;
  status: string;
  error_message: string | null;
  retry_count: number;
  metadata_json: string | null;
  created_at: string;
}
