import { secureFetch } from './authApi';

export interface RbacRole {
  id: string;
  name: string;
  description: string;
  is_system_protected: boolean;
  is_template: boolean;
  permissions: string[];
  employee_count: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export type StaffAccountStatus = 'active' | 'suspended' | 'banned';

export interface StaffMember {
  id: string;
  employee_id: string;
  name: string;
  email: string;
  phone: string;
  designation: string;
  nid_number: string;
  admin_type: 'super_admin' | 'general_admin' | 'employee';
  is_super_admin_protected: boolean;
  role_id: string | null;
  role_name: string;
  role_permissions: string[];
  individual_permissions_add: string[];
  individual_permissions_revoke: string[];
  effective_permissions: string[];
  account_status: StaffAccountStatus;
  is_suspended: boolean;
  suspended_at: string | null;
  suspended_until: string | null;
  suspension_reason: string;
  is_banned: boolean;
  ban_reason: string;
  banned_at: string | null;
  nid_front_doc_id: string | null;
  nid_back_doc_id: string | null;
  photo_doc_id: string | null;
  nid_front_url: string | null;
  nid_back_url: string | null;
  photo_url: string | null;
  session_version: number;
  created_at: string;
  updated_at: string;
}

export interface EmployeeAuditLog {
  id: string;
  actor_id: string | null;
  actor_name: string | null;
  actor_email: string | null;
  target_user_id: string | null;
  target_employee_id: string | null;
  target_name: string | null;
  action_type: string;
  previous_value: any;
  new_value: any;
  reason: string | null;
  ip_address: string | null;
  created_at: string;
}

export const staffRbacApi = {
  async listRoles(): Promise<{ success: boolean; roles: RbacRole[]; error?: string }> {
    const res = await secureFetch('/api/admin/roles');
    const data = await res.json();
    if (!res.ok) return { success: false, roles: [], error: data.error || 'Failed to load roles.' };
    return { success: true, roles: data.roles || [] };
  },

  async createRole(payload: {
    name: string;
    description: string;
    permissions: string[];
  }): Promise<{ success: boolean; role?: RbacRole; error?: string; message?: string }> {
    const res = await secureFetch('/api/admin/roles', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  async updateRole(
    roleId: string,
    payload: { name?: string; description?: string; permissions?: string[] }
  ): Promise<{ success: boolean; role?: RbacRole; error?: string; message?: string }> {
    const res = await secureFetch(`/api/admin/roles/${encodeURIComponent(roleId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  async duplicateRole(
    roleId: string,
    name?: string
  ): Promise<{ success: boolean; role?: RbacRole; error?: string; message?: string }> {
    const res = await secureFetch(`/api/admin/roles/${encodeURIComponent(roleId)}/duplicate`, {
      method: 'POST',
      body: JSON.stringify(name ? { name } : {}),
    });
    return res.json();
  },

  async deleteRole(
    roleId: string
  ): Promise<{ success: boolean; error?: string; message?: string }> {
    const res = await secureFetch(`/api/admin/roles/${encodeURIComponent(roleId)}`, {
      method: 'DELETE',
    });
    return res.json();
  },

  async listStaff(): Promise<{
    success: boolean;
    staff: StaffMember[];
    roles: RbacRole[];
    error?: string;
  }> {
    const res = await secureFetch('/api/admin/staff');
    const data = await res.json();
    if (!res.ok) {
      return { success: false, staff: [], roles: [], error: data.error || 'Failed to load staff.' };
    }
    return { success: true, staff: data.staff || [], roles: data.roles || [] };
  },

  async createStaff(formData: FormData): Promise<{
    success: boolean;
    staffMember?: StaffMember;
    error?: string;
    message?: string;
  }> {
    const res = await secureFetch('/api/admin/staff', {
      method: 'POST',
      body: formData,
    });
    return res.json();
  },

  async updateStaff(
    userId: string,
    formData: FormData
  ): Promise<{
    success: boolean;
    staffMember?: StaffMember;
    error?: string;
    message?: string;
  }> {
    const res = await secureFetch(`/api/admin/staff/${encodeURIComponent(userId)}`, {
      method: 'PUT',
      body: formData,
    });
    return res.json();
  },

  async suspendStaff(
    userId: string,
    payload: { duration_preset: string; custom_until?: string; reason: string }
  ): Promise<{ success: boolean; staffMember?: StaffMember; error?: string; message?: string }> {
    const res = await secureFetch(`/api/admin/staff/${encodeURIComponent(userId)}/suspend`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    return res.json();
  },

  async unsuspendStaff(
    userId: string
  ): Promise<{ success: boolean; staffMember?: StaffMember; error?: string; message?: string }> {
    const res = await secureFetch(`/api/admin/staff/${encodeURIComponent(userId)}/unsuspend`, {
      method: 'POST',
    });
    return res.json();
  },

  async banStaff(
    userId: string,
    reason: string
  ): Promise<{ success: boolean; staffMember?: StaffMember; error?: string; message?: string }> {
    const res = await secureFetch(`/api/admin/staff/${encodeURIComponent(userId)}/ban`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    });
    return res.json();
  },

  async unbanStaff(
    userId: string
  ): Promise<{ success: boolean; staffMember?: StaffMember; error?: string; message?: string }> {
    const res = await secureFetch(`/api/admin/staff/${encodeURIComponent(userId)}/unban`, {
      method: 'POST',
    });
    return res.json();
  },

  async deleteStaff(
    userId: string
  ): Promise<{ success: boolean; error?: string; message?: string }> {
    const res = await secureFetch(`/api/admin/staff/${encodeURIComponent(userId)}`, {
      method: 'DELETE',
    });
    return res.json();
  },

  async listAuditLogs(filters?: {
    targetUserId?: string;
    actionType?: string;
    limit?: number;
  }): Promise<{ success: boolean; logs: EmployeeAuditLog[]; error?: string }> {
    const params = new URLSearchParams();
    if (filters?.targetUserId) params.set('targetUserId', filters.targetUserId);
    if (filters?.actionType) params.set('actionType', filters.actionType);
    if (filters?.limit) params.set('limit', String(filters.limit));
    const q = params.toString() ? `?${params.toString()}` : '';
    const res = await secureFetch(`/api/admin/staff/audit-logs${q}`);
    const data = await res.json();
    if (!res.ok) return { success: false, logs: [], error: data.error || 'Failed to load audit logs.' };
    return { success: true, logs: data.logs || [] };
  },

  async fetchProtectedImageObjectUrl(docUrl: string): Promise<string | null> {
    if (!docUrl) return null;
    if (!docUrl.startsWith('/api/admin/staff/')) return docUrl;
    const res = await secureFetch(docUrl, { method: 'GET' });
    if (!res.ok) return null;
    const blob = await res.blob();
    return URL.createObjectURL(blob);
  },
};
