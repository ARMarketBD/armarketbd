import { secureFetch } from './authApi';

export interface DeductionDashboardStats {
  totalDeductionAmount: number;
  totalAutomaticDeductions: number;
  totalManualPenalties: number;
  totalOutstandingAmount: number;
  totalAdjustedAmount: number;
  totalAffectedSellers: number;
  pendingScheduledCount: number;
}

export interface DeductionSellerOption {
  id: string;
  shopId: string;
  name: string;
  storeName: string;
  businessType: string;
  phone: string;
  email: string;
  sellerStatus: string;
  availableBalance: number;
  totalOutstanding: number;
}

export interface AutomaticDeductionSettingDto {
  id: string;
  name: string;
  trigger_type: string;
  duration_value: number;
  duration_unit: 'days' | 'weeks' | 'months';
  amount: number;
  reason: string;
  is_active: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface DeductionScheduleDto {
  id: string;
  setting_id: string;
  setting_name: string;
  order_id: string;
  seller_id: string;
  seller_name: string;
  amount: number;
  reason: string;
  trigger_time: string;
  scheduled_execution_time: string;
  status: 'pending' | 'executed' | 'cancelled' | 'failed';
  executed_deduction_id?: string | null;
  cancellation_reason?: string | null;
  is_held: boolean;
  hold_reason?: string | null;
  retry_count: number;
  max_retries: number;
  last_error?: string | null;
  created_at: string;
}

export interface DeductionRecordDto {
  id: string;
  transaction_id: string;
  seller_id: string;
  seller_shop_id?: string;
  seller_name: string;
  seller_store_name: string;
  seller_type: string;
  seller_phone?: string;
  seller_email?: string;
  deduction_type: 'automatic' | 'manual';
  setting_id?: string | null;
  setting_name?: string | null;
  related_order_id?: string | null;
  category: string;
  total_amount: number;
  deducted_from_balance: number;
  outstanding_amount_created: number;
  adjusted_amount_applied: number;
  previous_balance: number;
  new_balance: number;
  reason: string;
  description?: string | null;
  reference_doc?: string | null;
  deduction_date: string;
  status: 'completed' | 'partially_deducted' | 'outstanding_only' | 'reversed';
  invoice_number: string;
  created_by_user_id: string;
  created_by_name: string;
  reversed_at?: string | null;
  reversed_by_name?: string | null;
  reversed_reason?: string | null;
  created_at: string;
}

export interface SellerDeductionSummaryRow {
  sellerId: string;
  shopId: string;
  sellerName: string;
  businessName: string;
  sellerType: string;
  phone: string;
  email: string;
  totalDeduction: number;
  totalOutstanding: number;
  totalAdjusted: number;
  lastDeductionDate: string;
  currentAvailableBalance: number;
  status: string;
}

export interface DeductionAdjustmentDto {
  id: string;
  adjustment_code: string;
  seller_id: string;
  seller_name: string;
  deduction_record_id?: string | null;
  trigger_type: 'order_earning_credit' | 'manual_settlement';
  source_order_id?: string | null;
  adjusted_amount: number;
  previous_outstanding: number;
  remaining_outstanding: number;
  statement_invoice_number: string;
  note?: string | null;
  created_by_name?: string | null;
  created_at: string;
}

export interface DeductionInvoiceDto {
  id: string;
  invoiceNumber: string;
  deductionId: string;
  sellerId: string;
  sellerShopId?: string;
  sellerName: string;
  invoiceType: 'deduction' | 'adjustment_statement' | 'reversal';
  amount: number;
  details: any;
  createdAt: string;
}

export interface DeductionAuditLogDto {
  id: string;
  action_type: string;
  entity_type: string;
  entity_id?: string | null;
  seller_id?: string | null;
  seller_name?: string | null;
  order_id?: string | null;
  actor_id?: string | null;
  actor_name: string;
  previous_value: any;
  new_value: any;
  reason?: string | null;
  created_at: string;
}

export interface SellerFinancialDetailsDto {
  sellerInfo: {
    id: string;
    shopId: string;
    name: string;
    businessName: string;
    type: string;
    phone: string;
    email: string;
    status: string;
  };
  exemption?: {
    seller_id: string;
    is_exempt: boolean;
    is_held: boolean;
    reason: string;
  };
  financialSummary: {
    currentAvailableBalance: number;
    totalEarnings: number;
    withdrawnAmount: number;
    escrowLockedAmount: number;
    pendingWithdrawalsAmount: number;
    totalAutomaticDeductions: number;
    totalManualPenalties: number;
    totalOutstandingDeduction: number;
    totalAdjustedAmount: number;
  };
  deductionsList: DeductionRecordDto[];
  adjustmentsList: DeductionAdjustmentDto[];
  invoices: DeductionInvoiceDto[];
}

function buildQuery(params?: Record<string, string | number | undefined>): string {
  if (!params) return '';
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      sp.set(k, String(v));
    }
  }
  const str = sp.toString();
  return str ? `?${str}` : '';
}

async function parseJsonSafe(res: Response) {
  try {
    return await res.json();
  } catch {
    return { success: false, error: `HTTP ${res.status}` };
  }
}

export const deductionApi = {
  // Admin Endpoints
  async getDashboard(filters?: {
    dateFrom?: string;
    dateTo?: string;
    sellerId?: string;
    deductionType?: string;
    status?: string;
    search?: string;
  }) {
    const res = await secureFetch(`/api/admin/deductions/dashboard${buildQuery(filters)}`);
    return parseJsonSafe(res);
  },

  async getSellers() {
    const res = await secureFetch('/api/admin/deductions/sellers');
    return parseJsonSafe(res);
  },

  async getSellerPreview(sellerId: string, amount: number) {
    const res = await secureFetch(
      `/api/admin/deductions/seller-preview/${encodeURIComponent(sellerId)}${buildQuery({ amount })}`
    );
    return parseJsonSafe(res);
  },

  async getSettings() {
    const res = await secureFetch('/api/admin/deductions/settings');
    return parseJsonSafe(res);
  },

  async createSetting(payload: {
    name: string;
    trigger_type?: string;
    duration_value: number;
    duration_unit: 'days' | 'weeks' | 'months';
    amount: number;
    reason: string;
  }) {
    const res = await secureFetch('/api/admin/deductions/settings', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return parseJsonSafe(res);
  },

  async updateSetting(
    id: string,
    payload: {
      name: string;
      trigger_type?: string;
      duration_value: number;
      duration_unit: 'days' | 'weeks' | 'months';
      amount: number;
      reason: string;
    }
  ) {
    const res = await secureFetch(`/api/admin/deductions/settings/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return parseJsonSafe(res);
  },

  async toggleSetting(id: string, is_active: boolean) {
    const res = await secureFetch(`/api/admin/deductions/settings/${encodeURIComponent(id)}/toggle`, {
      method: 'PATCH',
      body: JSON.stringify({ is_active }),
    });
    return parseJsonSafe(res);
  },

  async deleteSetting(id: string) {
    const res = await secureFetch(`/api/admin/deductions/settings/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    return parseJsonSafe(res);
  },

  async toggleScheduleHold(scheduleId: string, is_held: boolean, reason?: string) {
    const res = await secureFetch(`/api/admin/deductions/schedules/${encodeURIComponent(scheduleId)}/hold`, {
      method: 'POST',
      body: JSON.stringify({ is_held, reason }),
    });
    return parseJsonSafe(res);
  },

  async processQueueNow() {
    const res = await secureFetch('/api/admin/deductions/process-queue', {
      method: 'POST',
    });
    return parseJsonSafe(res);
  },

  async createManualPenalty(payload: {
    sellerId: string;
    amount: number;
    category: string;
    reason: string;
    description?: string;
    relatedOrderId?: string;
    referenceDoc?: string;
    deductionDate?: string;
    idempotencyKey: string;
  }) {
    const res = await secureFetch('/api/admin/deductions/manual', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return parseJsonSafe(res);
  },

  async getSellerRecords(filters?: { search?: string; status?: string }) {
    const res = await secureFetch(`/api/admin/deductions/records${buildQuery(filters)}`);
    return parseJsonSafe(res);
  },

  async getSellerDetails(sellerId: string) {
    const res = await secureFetch(`/api/admin/deductions/records/${encodeURIComponent(sellerId)}`);
    return parseJsonSafe(res);
  },

  async setSellerExemption(sellerId: string, payload: { isExempt?: boolean; isHeld?: boolean; reason?: string }) {
    const res = await secureFetch(`/api/admin/deductions/records/${encodeURIComponent(sellerId)}/exemption`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return parseJsonSafe(res);
  },

  async manageOutstandingAdjustment(sellerId: string, payload: { amount: number; note?: string }) {
    const res = await secureFetch(`/api/admin/deductions/records/${encodeURIComponent(sellerId)}/adjust`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return parseJsonSafe(res);
  },

  async getHistory(filters?: {
    dateFrom?: string;
    dateTo?: string;
    sellerId?: string;
    deductionType?: string;
    status?: string;
    search?: string;
  }) {
    const res = await secureFetch(`/api/admin/deductions/history${buildQuery(filters)}`);
    return parseJsonSafe(res);
  },

  async getInvoices(filters?: { search?: string; type?: string; sellerId?: string }) {
    const res = await secureFetch(`/api/admin/deductions/invoices${buildQuery(filters)}`);
    return parseJsonSafe(res);
  },

  async getInvoice(invoiceNumber: string) {
    const res = await secureFetch(`/api/admin/deductions/invoices/${encodeURIComponent(invoiceNumber)}`);
    return parseJsonSafe(res);
  },

  async reverseDeduction(deductionId: string, reason: string) {
    const res = await secureFetch(`/api/admin/deductions/${encodeURIComponent(deductionId)}/reverse`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    return parseJsonSafe(res);
  },

  // Seller Dashboard Endpoints
  async getMySellerDeductions() {
    const res = await secureFetch('/api/seller/deductions');
    return parseJsonSafe(res);
  },

  async getMySellerInvoice(invoiceNumber: string) {
    const res = await secureFetch(`/api/seller/deductions/invoices/${encodeURIComponent(invoiceNumber)}`);
    return parseJsonSafe(res);
  },
};
