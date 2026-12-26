import { secureFetch } from './authApi';

export interface CourierSettingsView {
  is_enabled: boolean;
  api_base_url: string;
  merchant_code: string;
  has_username: boolean;
  username_masked: string;
  has_password: boolean;
  password_masked: string;
  has_api_key: boolean;
  api_key_masked: string;
  has_payout_account_number: boolean;
  payout_account_number_masked: string;
  payout_mode: string;
  payout_account_name: string;
  payout_bank_name: string;
  payout_bank_branch: string;
  payout_routing_number: string;
  warehouse_contact_name: string;
  warehouse_phone: string;
  warehouse_address: string;
  warehouse_district: string;
  warehouse_thana: string;
  connection_status: string;
  last_tested_at: string | null;
  last_error: string | null;
}

export interface PickupDetails {
  contact_name: string;
  contact_phone: string;
  pickup_address: string;
  pickup_district: string;
  pickup_thana: string;
  product_nature: string;
  is_complete?: boolean;
}

export interface CentralWarehouse {
  name: string;
  phone: string;
  address: string;
  district: string;
  thana: string;
}

export interface CourierSeller extends PickupDetails {
  seller_id: string;
  seller_name: string;
  seller_status?: string;
  merchant_code: string | null;
  status: 'pending' | 'registered' | 'failed' | 'needs_code';
  last_error: string | null;
}

export interface CourierShipmentView {
  id: string;
  order_id: string;
  seller_name: string;
  merchant_order_ref: string;
  tracking_number: string | null;
  pickup_type: 'seller' | 'warehouse';
  cod_amount: number;
  status: string;
  last_error: string | null;
  submitted_at: string | null;
  cancel_state: 'requested' | 'failed' | null;
  review_status: 'pending' | 'resolved' | null;
  review_outcome: string | null;
  review_note: string | null;
  created_at: string;
}

export interface CourierThana {
  thana_id: string;
  thana: string;
  district: string;
  courier_thana: string | null;
  courier_district: string | null;
}

/** Throws with the server's message, so screens can show the real reason. */
async function request<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await secureFetch(path, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.success) throw new Error(data.error || 'Could not reach the server. Please try again.');
  return data as T;
}

const admin = '/api/admin/courier';
const id = encodeURIComponent;

export const courierApi = {
  getSettings: () => request<{ settings: CourierSettingsView }>(`${admin}/settings`),
  saveSettings: (changes: Record<string, unknown>) =>
    request<{ settings: CourierSettingsView }>(`${admin}/settings`, 'PUT', changes),
  testConnection: () =>
    request<{ result: { success: boolean; message: string }; settings: CourierSettingsView }>(`${admin}/settings/test`, 'POST'),

  getThanas: () => request<{ thanas: CourierThana[]; areas: Array<{ district: string; thana: string }> }>(`${admin}/thanas`),
  importThanas: (text: string) =>
    request<{ result: { imported: number; matched: number; unmatched: number } }>(`${admin}/thanas/import`, 'POST', { text }),
  matchThana: (thanaId: string, area: { district: string; thana: string }) =>
    request<object>(`${admin}/thanas/${id(thanaId)}`, 'PUT', area),

  getSellers: (status = '') =>
    request<{ merchants: CourierSeller[]; missing_details: Array<{ seller_id: string; seller_name: string }> }>(
      `${admin}/sellers?status=${id(status)}`
    ),
  saveSellerPickup: (sellerId: string, details: PickupDetails) =>
    request<object>(`${admin}/sellers/${id(sellerId)}/pickup`, 'PUT', details),
  setSellerCode: (sellerId: string, code: string) =>
    request<object>(`${admin}/sellers/${id(sellerId)}/merchant-code`, 'PUT', { merchant_code: code }),
  retrySeller: (sellerId: string) => request<object>(`${admin}/sellers/${id(sellerId)}/retry`, 'POST'),

  getShipments: (filter: { status: string; search: string; page: number; pageSize: number }) =>
    request<{ shipments: CourierShipmentView[]; total: number }>(
      `${admin}/shipments?status=${id(filter.status)}&search=${id(filter.search)}&page=${filter.page}&page_size=${filter.pageSize}`
    ),
  sendOrder: (orderId: string) => request<object>(`${admin}/orders/${id(orderId)}/shipments`, 'POST'),
  retryShipment: (shipmentId: string) => request<object>(`${admin}/shipments/${id(shipmentId)}/retry`, 'POST'),
  checkShipment: (shipmentId: string) => request<object>(`${admin}/shipments/${id(shipmentId)}/check`, 'POST'),
  retryCancel: (shipmentId: string) => request<object>(`${admin}/shipments/${id(shipmentId)}/retry-cancel`, 'POST'),
  setTrackingNumber: (shipmentId: string, trackingNumber: string) =>
    request<object>(`${admin}/shipments/${id(shipmentId)}/tracking-number`, 'POST', { tracking_number: trackingNumber }),
  reviewShipment: (shipmentId: string, outcome: string, note: string) =>
    request<object>(`${admin}/shipments/${id(shipmentId)}/review`, 'POST', { outcome, note }),

  getCentralWarehouse: () => request<{ warehouse: CentralWarehouse | null }>('/api/seller/courier/warehouse'),
};
