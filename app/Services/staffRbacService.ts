import { mapAsync } from '../Support/asyncCollections';
import fs from 'fs';
import path from 'path';
import { UPLOADS_DIR } from '../../config/paths';
import crypto from 'crypto';
import sharp from 'sharp';
import bcrypt from 'bcryptjs';
import { database } from '../../database/drizzle';
import { db, User } from '../Repositories/db';
import {
  ALL_GRANULAR_PERMISSION_KEYS,
  PROTECTED_SUPER_ADMIN_EMAIL,
  PROTECTED_SUPER_ADMIN_ID,
  STARTER_ROLE_TEMPLATES,
  hasModuleActionPermission,
  isProtectedSuperAdminSubject,
  resolveEffectivePermissions,
} from '../../src/utils/rbacCatalog';
import { publishUserStatusEvent } from './marketFeedReportService';

export type StaffAccountStatus = 'active' | 'suspended' | 'banned';
export type StaffDocumentType = 'nid_front' | 'nid_back' | 'photo';

export interface RbacRoleRecord {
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

export interface EmployeeAuditLogRecord {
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

export interface StaffMemberView {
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

export class StaffRbacError extends Error {
  status: number;
  code: string;
  constructor(message: string, status = 400, code = 'STAFF_RBAC_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

const PRIVATE_STAFF_ROOT = path.resolve(UPLOADS_DIR, 'private', 'staff');

function ensurePrivateStaffRoot() {
  if (!fs.existsSync(PRIVATE_STAFF_ROOT)) {
    fs.mkdirSync(PRIVATE_STAFF_ROOT, { recursive: true });
  }
}

export function resolvePrivateStaffFilePath(relPath: string | null | undefined): string | null {
  if (!relPath) return null;
  ensurePrivateStaffRoot();
  const normalized = path.resolve(PRIVATE_STAFF_ROOT, relPath);
  if (!normalized.startsWith(PRIVATE_STAFF_ROOT + path.sep)) {
    return null;
  }
  return normalized;
}

export function buildEmployeeDocumentUrl(userId: string, docType: StaffDocumentType): string {
  return `/api/admin/staff/${encodeURIComponent(userId)}/document/${encodeURIComponent(docType)}`;
}

function safeJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string') return (raw as T) ?? fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function sanitizePermissionsList(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const validSet = new Set([...ALL_GRANULAR_PERMISSION_KEYS, 'all', 'super_admin_access']);
  const out = new Set<string>();
  for (const item of input) {
    const k = String(item || '').trim().toLowerCase();
    if (!k) continue;
    // Allow all catalog keys plus existing legacy keys (level:*, location:*, etc.)
    if (
      validSet.has(k) ||
      k.startsWith('level:') ||
      k.startsWith('location:') ||
      k.startsWith('module:') ||
      k.startsWith('overview:') ||
      k.startsWith('analytics:') ||
      k.startsWith('deduction:') ||
      [
        'overview',
        'analytics-reports',
        'analytics-financial',
        'order-management',
        'seller-verification',
        'manage-sellers',
        'manage-customers',
        'manage-product',
        'low-stock-products',
        'manage-market-feed',
        'payment-requests',
        'commission-settings',
        'marketplace-settings',
        'live-chat',
        'chat-settings',
      ].includes(k)
    ) {
      out.add(k);
    }
  }
  return Array.from(out);
}

export function assertTargetNotProtectedSuperAdmin(target: User | null | undefined): void {
  if (target && isProtectedSuperAdminSubject(target)) {
    throw new StaffRbacError(
      'Protected Super Admin account cannot be modified, suspended, banned, downgraded, or deleted.',
      403,
      'SUPER_ADMIN_IMMUTABLE'
    );
  }
}

export async function recordEmployeeAuditLog(params: {
  actor?: User | null;
  targetUserId?: string | null;
  targetEmployeeId?: string | null;
  targetName?: string | null;
  actionType: string;
  previousValue?: unknown;
  newValue?: unknown;
  reason?: string | null;
  ipAddress?: string | null;
}): Promise<EmployeeAuditLogRecord> {
  const id = `aud_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
  const createdAt = new Date().toISOString();
  const prevJson = params.previousValue !== undefined ? JSON.stringify(params.previousValue) : null;
  const nextJson = params.newValue !== undefined ? JSON.stringify(params.newValue) : null;

  await database
    .prepare(
      `INSERT INTO employee_audit_logs (
        id, actor_id, actor_name, actor_email, target_user_id, target_employee_id,
        target_name, action_type, previous_value_json, new_value_json, reason, ip_address, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      params.actor?.id || null,
      params.actor?.name || 'System',
      params.actor?.email || null,
      params.targetUserId || null,
      params.targetEmployeeId || null,
      params.targetName || null,
      params.actionType,
      prevJson,
      nextJson,
      params.reason || null,
      params.ipAddress || null,
      createdAt
    );

  return {
    id,
    actor_id: params.actor?.id || null,
    actor_name: params.actor?.name || 'System',
    actor_email: params.actor?.email || null,
    target_user_id: params.targetUserId || null,
    target_employee_id: params.targetEmployeeId || null,
    target_name: params.targetName || null,
    action_type: params.actionType,
    previous_value: params.previousValue ?? null,
    new_value: params.newValue ?? null,
    reason: params.reason || null,
    ip_address: params.ipAddress || null,
    created_at: createdAt,
  };
}

export async function listEmployeeAuditLogs(filters?: {
  targetUserId?: string;
  actionType?: string;
  limit?: number;
}): Promise<EmployeeAuditLogRecord[]> {
  const limit = Math.min(250, Math.max(1, Number(filters?.limit || 100)));
  const rows = await database
    .prepare('SELECT * FROM employee_audit_logs ORDER BY created_at DESC LIMIT ?')
    .all(limit) as any[];

  return rows
    .filter((r) => {
      if (filters?.targetUserId && r.target_user_id !== filters.targetUserId) return false;
      if (filters?.actionType && r.action_type !== filters.actionType) return false;
      return true;
    })
    .map((r) => ({
      id: r.id,
      actor_id: r.actor_id,
      actor_name: r.actor_name,
      actor_email: r.actor_email,
      target_user_id: r.target_user_id,
      target_employee_id: r.target_employee_id,
      target_name: r.target_name,
      action_type: r.action_type,
      previous_value: safeJson(r.previous_value_json, null),
      new_value: safeJson(r.new_value_json, null),
      reason: r.reason || null,
      ip_address: r.ip_address || null,
      created_at: r.created_at,
    }));
}

export async function generateNextEmployeeId(): Promise<string> {
  const nowIso = new Date().toISOString();
  return await database.transaction(async () => {
    await database
      .prepare("INSERT OR IGNORE INTO employee_id_sequence (id, last_seq, updated_at) VALUES ('employee', 0, ?)")
      .run(nowIso);
    const seqRow = await database
      .prepare("SELECT last_seq FROM employee_id_sequence WHERE id = 'employee'")
      .get() as { last_seq?: number } | undefined;

    // Also inspect existing employee_profiles/users so counter never collides with seeded entries
    const existingProfiles = await database
      .prepare('SELECT employee_id FROM employee_profiles')
      .all() as Array<{ employee_id?: string }>;
    let maxExisting = Number(seqRow?.last_seq || 0);
    for (const row of existingProfiles) {
      const m = String(row.employee_id || '').match(/^AR-EMP-(\d+)$/i);
      if (m) {
        const num = parseInt(m[1], 10);
        if (!Number.isNaN(num) && num > maxExisting) {
          maxExisting = num;
        }
      }
    }

    const nextSeq = maxExisting + 1;
    await database
      .prepare("UPDATE employee_id_sequence SET last_seq = ?, updated_at = ? WHERE id = 'employee'")
      .run(nextSeq, nowIso);
    return `AR-EMP-${String(nextSeq).padStart(4, '0')}`;
  });
}

export async function getRoleById(roleId: string | null | undefined): Promise<RbacRoleRecord | null> {
  if (!roleId) return null;
  const row = await database.prepare('SELECT * FROM rbac_roles WHERE id = ?').get(roleId) as any;
  if (!row) return null;
  const countRow = await database
    .prepare('SELECT COUNT(*) AS cnt FROM employee_profiles WHERE role_id = ?')
    .get(row.id) as { cnt?: number } | undefined;
  return {
    id: row.id,
    name: row.name,
    description: row.description || '',
    is_system_protected: Boolean(row.is_system_protected),
    is_template: Boolean(row.is_template),
    permissions: safeJson<string[]>(row.permissions_json, []),
    employee_count: Number(countRow?.cnt || 0),
    created_by: row.created_by || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export async function listRbacRoles(): Promise<RbacRoleRecord[]> {
  const rows = await database
    .prepare('SELECT * FROM rbac_roles WHERE id != ? ORDER BY is_system_protected DESC, created_at ASC')
    .all('role_super_admin') as any[];

  const profileCounts = new Map<string, number>();
  const countRows = await database
    .prepare('SELECT role_id, COUNT(*) AS cnt FROM employee_profiles WHERE role_id IS NOT NULL GROUP BY role_id')
    .all() as Array<{ role_id: string; cnt: number }>;
  for (const r of countRows) {
    profileCounts.set(r.role_id, Number(r.cnt || 0));
  }

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    description: row.description || '',
    is_system_protected: Boolean(row.is_system_protected),
    is_template: Boolean(row.is_template),
    permissions: safeJson<string[]>(row.permissions_json, []),
    employee_count: profileCounts.get(row.id) || 0,
    created_by: row.created_by || null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }));
}

export async function syncEmployeesForRole(roleId: string): Promise<void> {
  return database.transaction(async () => {
    const role = await getRoleById(roleId);
    if (!role) return;
    const affectedUsers = db
      .getAllUsersSnapshot()
      .filter((u) => u.role === 'admin' && u.admin_type === 'employee' && u.role_id === roleId);

    for (const emp of affectedUsers) {
      const effective = resolveEffectivePermissions({
        ...emp,
        role_permissions: role.permissions,
      });
      await db.updateUser(emp.id, { permissions: effective });
    }
  });
}

export async function createRbacRole(params: {
  name: string;
  description?: string;
  permissions: unknown;
  actor: User;
  ipAddress?: string;
}): Promise<RbacRoleRecord> {
  return database.transaction(async () => {
    const name = String(params.name || '').replace(/[<>]/g, '').trim().slice(0, 80);
    if (!name || name.length < 2) {
      throw new StaffRbacError('Role name must be at least 2 characters.', 400, 'INVALID_ROLE_NAME');
    }
    const existing = await database
      .prepare('SELECT id FROM rbac_roles WHERE LOWER(name) = LOWER(?)')
      .get(name);
    if (existing) {
      throw new StaffRbacError(`A role named "${name}" already exists.`, 409, 'DUPLICATE_ROLE_NAME');
    }

    const permissions = sanitizePermissionsList(params.permissions);
    const description = String(params.description || '').replace(/[<>]/g, '').trim().slice(0, 300);
    const id = `role_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const nowIso = new Date().toISOString();

    await database
      .prepare(
        `INSERT INTO rbac_roles (
        id, name, description, is_system_protected, is_template, permissions_json, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, 0, 0, ?, ?, ?, ?)`
      )
      .run(id, name, description, JSON.stringify(permissions), params.actor.id, nowIso, nowIso);

    const created = (await getRoleById(id))!;
    await recordEmployeeAuditLog({
      actor: params.actor,
      targetName: created.name,
      actionType: 'role_created',
      newValue: { id: created.id, name: created.name, permissions_count: permissions.length },
      ipAddress: params.ipAddress,
    });
    return created;
  });
}

export async function updateRbacRole(params: {
  roleId: string;
  name?: string;
  description?: string;
  permissions?: unknown;
  actor: User;
  ipAddress?: string;
}): Promise<RbacRoleRecord> {
  return database.transaction(async () => {
    const existing = await getRoleById(params.roleId);
    if (!existing) {
      throw new StaffRbacError('Role not found.', 404, 'ROLE_NOT_FOUND');
    }
    if (existing.is_system_protected || existing.id === 'role_super_admin') {
      throw new StaffRbacError('Super Admin system role cannot be modified.', 403, 'ROLE_PROTECTED');
    }

    const nextName =
      params.name !== undefined
        ? String(params.name).replace(/[<>]/g, '').trim().slice(0, 80)
        : existing.name;
    if (!nextName || nextName.length < 2) {
      throw new StaffRbacError('Role name must be at least 2 characters.', 400, 'INVALID_ROLE_NAME');
    }
    const conflict = await database
      .prepare('SELECT id FROM rbac_roles WHERE LOWER(name) = LOWER(?) AND id != ?')
      .get(nextName, existing.id);
    if (conflict) {
      throw new StaffRbacError(`A role named "${nextName}" already exists.`, 409, 'DUPLICATE_ROLE_NAME');
    }

    const nextDesc =
      params.description !== undefined
        ? String(params.description).replace(/[<>]/g, '').trim().slice(0, 300)
        : existing.description;
    const nextPerms =
      params.permissions !== undefined ? sanitizePermissionsList(params.permissions) : existing.permissions;

    const nowIso = new Date().toISOString();
    await database
      .prepare(
        `UPDATE rbac_roles SET name = ?, description = ?, permissions_json = ?, updated_at = ? WHERE id = ?`
      )
      .run(nextName, nextDesc, JSON.stringify(nextPerms), nowIso, existing.id);

    await syncEmployeesForRole(existing.id);

    const updated = (await getRoleById(existing.id))!;
    await recordEmployeeAuditLog({
      actor: params.actor,
      targetName: updated.name,
      actionType: 'role_updated',
      previousValue: { name: existing.name, permissions_count: existing.permissions.length },
      newValue: { name: updated.name, permissions_count: updated.permissions.length },
      ipAddress: params.ipAddress,
    });
    return updated;
  });
}

export async function duplicateRbacRole(params: {
  roleId: string;
  newName?: string;
  actor: User;
  ipAddress?: string;
}): Promise<RbacRoleRecord> {
  return database.transaction(async () => {
    const source = await getRoleById(params.roleId);
    if (!source) {
      throw new StaffRbacError('Source role not found.', 404, 'ROLE_NOT_FOUND');
    }
    if (source.is_system_protected || source.id === 'role_super_admin') {
      throw new StaffRbacError('Super Admin system role cannot be duplicated.', 403, 'ROLE_PROTECTED');
    }

    let candidateName = String(params.newName || `${source.name} Copy`)
      .replace(/[<>]/g, '')
      .trim()
      .slice(0, 80);

    let suffix = 2;
    while (await database.prepare('SELECT id FROM rbac_roles WHERE LOWER(name) = LOWER(?)').get(candidateName)) {
      candidateName = `${source.name} Copy ${suffix++}`.slice(0, 80);
    }

    const id = `role_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const nowIso = new Date().toISOString();
    // Duplicating Super Admin role strips protected/all wildcard and copies granular keys
    const copiedPerms = source.is_system_protected
      ? [...ALL_GRANULAR_PERMISSION_KEYS]
      : [...source.permissions];

    await database
      .prepare(
        `INSERT INTO rbac_roles (
        id, name, description, is_system_protected, is_template, permissions_json, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, 0, 0, ?, ?, ?, ?)`
      )
      .run(id, candidateName, source.description, JSON.stringify(copiedPerms), params.actor.id, nowIso, nowIso);

    const created = (await getRoleById(id))!;
    await recordEmployeeAuditLog({
      actor: params.actor,
      targetName: created.name,
      actionType: 'role_duplicated',
      previousValue: { sourceRoleId: source.id, sourceRoleName: source.name },
      newValue: { id: created.id, name: created.name, permissions_count: copiedPerms.length },
      ipAddress: params.ipAddress,
    });
    return created;
  });
}

export async function deleteRbacRole(params: {
  roleId: string;
  actor: User;
  ipAddress?: string;
}): Promise<void> {
  return database.transaction(async () => {
    const existing = await getRoleById(params.roleId);
    if (!existing) {
      throw new StaffRbacError('Role not found.', 404, 'ROLE_NOT_FOUND');
    }
    if (existing.is_system_protected) {
      throw new StaffRbacError('Super Admin system role cannot be deleted.', 403, 'ROLE_PROTECTED');
    }

    const assignedCount = await database
      .prepare('SELECT COUNT(*) AS cnt FROM employee_profiles WHERE role_id = ?')
      .get(existing.id) as { cnt?: number } | undefined;
    if (Number(assignedCount?.cnt || 0) > 0) {
      throw new StaffRbacError(
        'Reassign staff members from this role before deleting it.',
        409,
        'ROLE_IN_USE'
      );
    }

    await database.prepare('DELETE FROM rbac_roles WHERE id = ?').run(existing.id);

    await recordEmployeeAuditLog({
      actor: params.actor,
      targetName: existing.name,
      actionType: 'role_deleted',
      previousValue: { id: existing.id, name: existing.name },
      ipAddress: params.ipAddress,
    });
  });
}

export async function processStaffWebpUpload(params: {
  employeeUserId: string;
  docType: StaffDocumentType;
  buffer: Buffer;
}): Promise<{ docId: string; webpRelPath: string; sizeBytes: number; width: number; height: number }> {
  if (!params.buffer || params.buffer.length === 0) {
    throw new StaffRbacError(`Uploaded ${params.docType} image is empty.`, 400, 'EMPTY_IMAGE');
  }

  ensurePrivateStaffRoot();
  const userDir = path.resolve(PRIVATE_STAFF_ROOT, params.employeeUserId);
  if (!userDir.startsWith(PRIVATE_STAFF_ROOT + path.sep)) {
    throw new StaffRbacError('Invalid storage path.', 400, 'INVALID_PATH');
  }
  if (!fs.existsSync(userDir)) {
    fs.mkdirSync(userDir, { recursive: true });
  }

  const docId = `empdoc_${params.employeeUserId}_${params.docType}_${Date.now()}_${crypto
    .randomBytes(3)
    .toString('hex')}`;
  const relPath = path.join(params.employeeUserId, `${params.docType}_${docId}.webp`);
  const absPath = resolvePrivateStaffFilePath(relPath);
  if (!absPath) {
    throw new StaffRbacError('Invalid WebP destination path.', 400, 'INVALID_PATH');
  }

  try {
    // Convert strictly to WebP using Sharp; strip EXIF metadata for privacy/security
    const pipeline = sharp(params.buffer, { failOn: 'error' }).rotate();
    const maxDim = params.docType === 'photo' ? 1024 : 1800;
    const result = await pipeline
      .resize({
        width: maxDim,
        height: maxDim,
        fit: 'inside',
        withoutEnlargement: true,
      })
      .webp({ quality: 86, effort: 4 })
      .toBuffer({ resolveWithObject: true });

    fs.writeFileSync(absPath, result.data);

    // Delete any superseded previous document for same user + docType
    const existingDocs = await database
      .prepare('SELECT id, webp_rel_path FROM employee_documents WHERE employee_user_id = ? AND doc_type = ?')
      .all(params.employeeUserId, params.docType) as Array<{ id: string; webp_rel_path: string }>;

    for (const oldDoc of existingDocs) {
      const oldAbs = resolvePrivateStaffFilePath(oldDoc.webp_rel_path);
      if (oldAbs && fs.existsSync(oldAbs)) {
        try {
          fs.unlinkSync(oldAbs);
        } catch {}
      }
      await database.prepare('DELETE FROM employee_documents WHERE id = ?').run(oldDoc.id);
    }

    const nowIso = new Date().toISOString();
    await database
      .prepare(
        `INSERT INTO employee_documents (
          id, employee_user_id, doc_type, webp_rel_path, size_bytes, width, height, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        docId,
        params.employeeUserId,
        params.docType,
        relPath,
        result.data.length,
        result.info.width || null,
        result.info.height || null,
        nowIso,
        nowIso
      );

    return {
      docId,
      webpRelPath: relPath,
      sizeBytes: result.data.length,
      width: result.info.width || 0,
      height: result.info.height || 0,
    };
  } catch (err: any) {
    if (err instanceof StaffRbacError) throw err;
    throw new StaffRbacError(
      `Invalid or unsupported image file for ${params.docType}. Please upload a valid image.`,
      400,
      'INVALID_IMAGE_FILE'
    );
  }
}

export async function getStaffDocumentRecord(
  userId: string,
  docType: StaffDocumentType
): Promise<{ id: string; employee_user_id: string; doc_type: string; webp_rel_path: string; size_bytes: number } | null> {
  const row = await database
    .prepare('SELECT * FROM employee_documents WHERE employee_user_id = ? AND doc_type = ? ORDER BY created_at DESC LIMIT 1')
    .get(userId, docType) as any;
  return row || null;
}

export function resolveAccountStatus(user: Pick<User, 'is_banned' | 'is_suspended' | 'suspended_until'>): StaffAccountStatus {
  if (user.is_banned) return 'banned';
  if (user.is_suspended) {
    if (user.suspended_until) {
      const untilMs = new Date(user.suspended_until).getTime();
      if (!Number.isNaN(untilMs) && Date.now() >= untilMs) {
        return 'active';
      }
    }
    return 'suspended';
  }
  return 'active';
}

export async function hydrateUserEffectiveAccess(user: User | undefined): Promise<User | undefined> {
  if (!user || user.role !== 'admin') return user;

  // Auto-check suspension expiry for this single employee before evaluating access
  if (user.admin_type === 'employee' && user.is_suspended && user.suspended_until) {
    const expiryMs = new Date(user.suspended_until).getTime();
    if (!Number.isNaN(expiryMs) && Date.now() >= expiryMs) {
      const prevUntil = user.suspended_until;
      const updated = await db.updateUser(user.id, {
        is_suspended: false,
        suspended_at: null,
        suspended_until: null,
        suspension_reason: '',
      });
      await database
        .prepare(
          `UPDATE employee_profiles
           SET account_status = CASE WHEN account_status = 'banned' THEN 'banned' ELSE 'active' END,
               suspended_at = NULL,
               suspended_until = NULL,
               suspension_reason = NULL,
               updated_at = ?
           WHERE user_id = ?`
        )
        .run(new Date().toISOString(), user.id);

      await recordEmployeeAuditLog({
        actor: null,
        targetUserId: user.id,
        targetEmployeeId: user.employee_id || null,
        targetName: user.name,
        actionType: 'employee_auto_unsuspended',
        previousValue: { is_suspended: true, suspended_until: prevUntil },
        newValue: { is_suspended: false, account_status: 'active' },
        reason: 'Temporary suspension expired automatically.',
      });

      await publishUserStatusEvent(user.id, {
        is_locked: false,
        is_suspended: false,
        suspension_reason: '',
        suspended_at: null,
        suspended_until: null,
        is_banned: Boolean(updated?.is_banned),
        ban_reason: updated?.ban_reason || '',
        banned_at: updated?.banned_at || null,
      });
      if (updated) user = updated;
    }
  }

  if (isProtectedSuperAdminSubject(user)) {
    return {
      ...user,
      admin_type: 'super_admin',
      permissions: ['all', ...ALL_GRANULAR_PERMISSION_KEYS],
    };
  }

  const role = await getRoleById(user.role_id);
  const effective = resolveEffectivePermissions({
    ...user,
    role_permissions: role ? role.permissions : undefined,
  });

  return {
    ...user,
    permissions: effective,
  };
}

export async function buildStaffMemberView(user: User): Promise<StaffMemberView> {
  const hydrated = await hydrateUserEffectiveAccess(user) || user;
  const profile = await database
    .prepare('SELECT * FROM employee_profiles WHERE user_id = ?')
    .get(hydrated.id) as any;

  const isSuper = isProtectedSuperAdminSubject(hydrated);
  const role = isSuper ? await getRoleById('role_super_admin') : await getRoleById(hydrated.role_id || profile?.role_id);
  const addOverrides = Array.isArray(hydrated.individual_permissions_add)
    ? hydrated.individual_permissions_add
    : [];
  const revokeOverrides = Array.isArray(hydrated.individual_permissions_revoke)
    ? hydrated.individual_permissions_revoke
    : [];

  const effectivePerms = isSuper
    ? ['all', ...ALL_GRANULAR_PERMISSION_KEYS]
    : resolveEffectivePermissions({
        ...hydrated,
        role_permissions: role ? role.permissions : undefined,
      });

  const status: StaffAccountStatus = isSuper ? 'active' : resolveAccountStatus(hydrated);

  const nidFrontDocId = profile?.nid_front_doc_id || (await getStaffDocumentRecord(hydrated.id, 'nid_front'))?.id || null;
  const nidBackDocId = profile?.nid_back_doc_id || (await getStaffDocumentRecord(hydrated.id, 'nid_back'))?.id || null;
  const photoDocId = profile?.photo_doc_id || (await getStaffDocumentRecord(hydrated.id, 'photo'))?.id || null;

  return {
    id: hydrated.id,
    employee_id: isSuper ? 'AR-SUPER-ADMIN' : hydrated.employee_id || profile?.employee_id || 'AR-EMP-0000',
    name: hydrated.name,
    email: hydrated.email,
    phone: hydrated.phone || '',
    designation:
      (hydrated.designation && hydrated.designation.trim()) ||
      (isSuper ? 'Super Administrator' : 'Operations Specialist'),
    nid_number: profile?.nid_number || '',
    admin_type: (isSuper ? 'super_admin' : hydrated.admin_type || 'employee') as
      | 'super_admin'
      | 'general_admin'
      | 'employee',
    is_super_admin_protected: isSuper,
    role_id: isSuper ? 'role_super_admin' : hydrated.role_id || profile?.role_id || null,
    role_name: isSuper ? 'Super Admin' : role?.name || 'Custom Direct Access',
    role_permissions: role ? role.permissions : [],
    individual_permissions_add: addOverrides,
    individual_permissions_revoke: revokeOverrides,
    effective_permissions: effectivePerms,
    account_status: status,
    is_suspended: status === 'suspended',
    suspended_at: status === 'suspended' ? hydrated.suspended_at || profile?.suspended_at || null : null,
    suspended_until: status === 'suspended' ? hydrated.suspended_until || profile?.suspended_until || null : null,
    suspension_reason: hydrated.suspension_reason || profile?.suspension_reason || '',
    is_banned: status === 'banned',
    ban_reason: hydrated.ban_reason || profile?.ban_reason || '',
    banned_at: status === 'banned' ? hydrated.banned_at || profile?.banned_at || null : null,
    nid_front_doc_id: nidFrontDocId,
    nid_back_doc_id: nidBackDocId,
    photo_doc_id: photoDocId,
    nid_front_url: nidFrontDocId ? buildEmployeeDocumentUrl(hydrated.id, 'nid_front') : null,
    nid_back_url: nidBackDocId ? buildEmployeeDocumentUrl(hydrated.id, 'nid_back') : null,
    photo_url: photoDocId ? buildEmployeeDocumentUrl(hydrated.id, 'photo') : hydrated.avatar || null,
    session_version: Number(hydrated.session_version || 1),
    created_at: hydrated.created_at,
    updated_at: hydrated.updated_at,
  };
}

export async function listAllStaffMembers(): Promise<StaffMemberView[]> {
  await processExpiredSuspensions();
  return await mapAsync(db
    .getAllUsersSnapshot()
    .filter((u) => u.role === 'admin')
    .sort((a, b) => {
      const aSuper = isProtectedSuperAdminSubject(a) ? 0 : 1;
      const bSuper = isProtectedSuperAdminSubject(b) ? 0 : 1;
      if (aSuper !== bSuper) return aSuper - bSuper;
      return String(b.created_at || '').localeCompare(String(a.created_at || ''));
    }), async (u) => await buildStaffMemberView(u));
}

export async function createEmployeeAccount(params: {
  name: string;
  email: string;
  phone: string;
  designation: string;
  nidNumber: string;
  password: string;
  confirmPassword?: string;
  roleId?: string | null;
  individualPermissionsAdd?: string[];
  individualPermissionsRevoke?: string[];
  directPermissions?: string[];
  nidFrontBuffer?: Buffer | null;
  nidBackBuffer?: Buffer | null;
  photoBuffer?: Buffer | null;
  actor: User;
  ipAddress?: string;
}): Promise<StaffMemberView> {
  const name = String(params.name || '').replace(/[<>]/g, '').trim();
  const email = String(params.email || '').trim().toLowerCase();
  const phone = String(params.phone || '').trim();
  const designation = String(params.designation || '').replace(/[<>]/g, '').trim().slice(0, 80);
  const nidNumber = String(params.nidNumber || '').replace(/[^A-Za-z0-9\- ]/g, '').trim();
  const password = String(params.password || '');

  if (!name || name.length < 2) {
    throw new StaffRbacError('Full Name is required (minimum 2 characters).', 400, 'INVALID_NAME');
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new StaffRbacError('A valid email address is required.', 400, 'INVALID_EMAIL');
  }
  if (!phone || phone.replace(/\D/g, '').length < 8) {
    throw new StaffRbacError('A valid phone number is required.', 400, 'INVALID_PHONE');
  }
  if (!designation) {
    throw new StaffRbacError('Designation is required.', 400, 'INVALID_DESIGNATION');
  }
  if (!nidNumber || nidNumber.length < 8) {
    throw new StaffRbacError('Valid NID Number (minimum 8 characters) is required.', 400, 'INVALID_NID');
  }
  if (password.length < 8) {
    throw new StaffRbacError('Password must be at least 8 characters.', 400, 'WEAK_PASSWORD');
  }
  if (params.confirmPassword !== undefined && password !== params.confirmPassword) {
    throw new StaffRbacError('Password and Confirm Password do not match.', 400, 'PASSWORD_MISMATCH');
  }
  if (email === PROTECTED_SUPER_ADMIN_EMAIL) {
    throw new StaffRbacError('Protected Super Admin email cannot be used.', 403, 'SUPER_ADMIN_IMMUTABLE');
  }
  if (await db.findUserByEmailAndRole(email, 'admin')) {
    throw new StaffRbacError('An admin or staff account with this email already exists.', 409, 'EMAIL_EXISTS');
  }
  const existingNid = await database
    .prepare('SELECT user_id FROM employee_profiles WHERE LOWER(nid_number) = LOWER(?)')
    .get(nidNumber);
  if (existingNid) {
    throw new StaffRbacError('An employee with this NID Number already exists.', 409, 'NID_EXISTS');
  }

  let assignedRole: RbacRoleRecord | null = null;
  if (params.roleId) {
    assignedRole = await getRoleById(params.roleId);
    if (!assignedRole) {
      throw new StaffRbacError('Selected role does not exist.', 400, 'ROLE_NOT_FOUND');
    }
    if (assignedRole.is_system_protected) {
      throw new StaffRbacError(
        'Cannot assign the protected Super Admin system role to an employee account.',
        403,
        'ROLE_PROTECTED'
      );
    }
  }

  const addPerms = sanitizePermissionsList(params.individualPermissionsAdd);
  const revokePerms = sanitizePermissionsList(params.individualPermissionsRevoke);
  const directPerms = sanitizePermissionsList(params.directPermissions);

  const effectiveAdd = assignedRole
    ? addPerms
    : addPerms.length > 0
    ? addPerms
    : directPerms;

  const effectivePerms = resolveEffectivePermissions({
    role: 'admin',
    admin_type: 'employee',
    role_permissions: assignedRole ? assignedRole.permissions : [],
    individual_permissions_add: effectiveAdd,
    individual_permissions_revoke: revokePerms,
  });

  const employeeId = await generateNextEmployeeId();
  const salt = await bcrypt.genSalt(12);
  const password_hash = await bcrypt.hash(password, salt);

  const createdUser = await db.createUser({
    name,
    email,
    phone,
    password_hash,
    role: 'admin',
    admin_type: 'employee',
    designation,
    employee_id: employeeId,
    role_id: assignedRole?.id || undefined,
    permissions: effectivePerms,
    individual_permissions_add: effectiveAdd,
    individual_permissions_revoke: revokePerms,
    session_version: 1,
    is_verified: true,
    is_suspended: false,
    suspended_until: null,
    suspension_reason: '',
    is_banned: false,
    ban_reason: '',
    verification_token: null,
    verification_token_expires: null,
    reset_token_hash: null,
    reset_token_expires: null,
    refresh_token_hash: null,
    two_factor_secret: null,
    two_factor_enabled: false,
  });

  let nidFrontDocId: string | null = null;
  let nidBackDocId: string | null = null;
  let photoDocId: string | null = null;

  try {
    if (params.nidFrontBuffer && params.nidFrontBuffer.length > 0) {
      const processed = await processStaffWebpUpload({
        employeeUserId: createdUser.id,
        docType: 'nid_front',
        buffer: params.nidFrontBuffer,
      });
      nidFrontDocId = processed.docId;
    }
    if (params.nidBackBuffer && params.nidBackBuffer.length > 0) {
      const processed = await processStaffWebpUpload({
        employeeUserId: createdUser.id,
        docType: 'nid_back',
        buffer: params.nidBackBuffer,
      });
      nidBackDocId = processed.docId;
    }
    if (params.photoBuffer && params.photoBuffer.length > 0) {
      const processed = await processStaffWebpUpload({
        employeeUserId: createdUser.id,
        docType: 'photo',
        buffer: params.photoBuffer,
      });
      photoDocId = processed.docId;
    }
  } catch (imgErr) {
    // Rollback created user & any partial docs on image conversion failure
    await cleanupEmployeeStorage(createdUser.id);
    await db.deleteUser(createdUser.id);
    throw imgErr;
  }

  const nowIso = new Date().toISOString();
  await database
    .prepare(
      `INSERT INTO employee_profiles (
        user_id, employee_id, role_id, nid_number, nid_front_doc_id, nid_back_doc_id, photo_doc_id,
        account_status, suspended_until, suspension_reason, ban_reason, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', NULL, NULL, NULL, ?, ?, ?)`
    )
    .run(
      createdUser.id,
      employeeId,
      assignedRole?.id || null,
      nidNumber,
      nidFrontDocId,
      nidBackDocId,
      photoDocId,
      params.actor.id,
      nowIso,
      nowIso
    );

  if (photoDocId) {
    await db.updateUser(createdUser.id, {
      avatar: buildEmployeeDocumentUrl(createdUser.id, 'photo'),
    });
  }

  const view = await buildStaffMemberView((await db.findUserById(createdUser.id))!);

  await recordEmployeeAuditLog({
    actor: params.actor,
    targetUserId: view.id,
    targetEmployeeId: view.employee_id,
    targetName: view.name,
    actionType: 'employee_created',
    newValue: {
      employee_id: view.employee_id,
      name: view.name,
      email: view.email,
      designation: view.designation,
      role_id: view.role_id,
      role_name: view.role_name,
      permissions_count: view.effective_permissions.length,
    },
    ipAddress: params.ipAddress,
  });

  return view;
}

export async function updateEmployeeAccount(params: {
  targetUserId: string;
  name?: string;
  phone?: string;
  designation?: string;
  nidNumber?: string;
  password?: string;
  confirmPassword?: string;
  roleId?: string | null;
  individualPermissionsAdd?: string[];
  individualPermissionsRevoke?: string[];
  directPermissions?: string[];
  nidFrontBuffer?: Buffer | null;
  nidBackBuffer?: Buffer | null;
  photoBuffer?: Buffer | null;
  actor: User;
  ipAddress?: string;
}): Promise<StaffMemberView> {
  const target = await db.findUserById(params.targetUserId);
  if (!target || target.role !== 'admin') {
    throw new StaffRbacError('Employee account not found.', 404, 'EMPLOYEE_NOT_FOUND');
  }
  assertTargetNotProtectedSuperAdmin(target);

  const prevView = await buildStaffMemberView(target);
  const existingProfile = await database
    .prepare('SELECT * FROM employee_profiles WHERE user_id = ?')
    .get(target.id) as any;

  const nextName =
    params.name !== undefined
      ? String(params.name).replace(/[<>]/g, '').trim()
      : target.name;
  if (!nextName || nextName.length < 2) {
    throw new StaffRbacError('Full Name must be at least 2 characters.', 400, 'INVALID_NAME');
  }

  const nextPhone = params.phone !== undefined ? String(params.phone).trim() : target.phone || '';
  const nextDesignation =
    params.designation !== undefined
      ? String(params.designation).replace(/[<>]/g, '').trim().slice(0, 80)
      : target.designation || 'Operations Specialist';

  const nextNidNumber =
    params.nidNumber !== undefined
      ? String(params.nidNumber).replace(/[^A-Za-z0-9\- ]/g, '').trim()
      : existingProfile?.nid_number || '';

  if (params.nidNumber !== undefined && nextNidNumber) {
    const conflict = await database
      .prepare('SELECT user_id FROM employee_profiles WHERE LOWER(nid_number) = LOWER(?) AND user_id != ?')
      .get(nextNidNumber, target.id);
    if (conflict) {
      throw new StaffRbacError('Another employee already uses this NID Number.', 409, 'NID_EXISTS');
    }
  }

  let nextRoleId = params.roleId !== undefined ? params.roleId || null : target.role_id || null;
  let assignedRole: RbacRoleRecord | null = null;
  if (nextRoleId) {
    assignedRole = await getRoleById(nextRoleId);
    if (!assignedRole) {
      throw new StaffRbacError('Selected role does not exist.', 400, 'ROLE_NOT_FOUND');
    }
    if (assignedRole.is_system_protected) {
      throw new StaffRbacError(
        'Cannot assign the protected Super Admin system role to an employee account.',
        403,
        'ROLE_PROTECTED'
      );
    }
  }

  const nextAdd =
    params.individualPermissionsAdd !== undefined
      ? sanitizePermissionsList(params.individualPermissionsAdd)
      : params.directPermissions !== undefined && !nextRoleId
      ? sanitizePermissionsList(params.directPermissions)
      : target.individual_permissions_add || [];

  const nextRevoke =
    params.individualPermissionsRevoke !== undefined
      ? sanitizePermissionsList(params.individualPermissionsRevoke)
      : target.individual_permissions_revoke || [];

  const effectivePerms = resolveEffectivePermissions({
    ...target,
    role_id: nextRoleId || undefined,
    role_permissions: assignedRole ? assignedRole.permissions : [],
    individual_permissions_add: nextAdd,
    individual_permissions_revoke: nextRevoke,
  });

  const userUpdates: Partial<User> = {
    name: nextName,
    phone: nextPhone,
    designation: nextDesignation,
    role_id: nextRoleId || undefined,
    individual_permissions_add: nextAdd,
    individual_permissions_revoke: nextRevoke,
    permissions: effectivePerms,
  };

  if (params.password && params.password.length > 0) {
    if (params.password.length < 8) {
      throw new StaffRbacError('Password must be at least 8 characters.', 400, 'WEAK_PASSWORD');
    }
    if (params.confirmPassword !== undefined && params.password !== params.confirmPassword) {
      throw new StaffRbacError('Password and Confirm Password do not match.', 400, 'PASSWORD_MISMATCH');
    }
    const salt = await bcrypt.genSalt(12);
    userUpdates.password_hash = await bcrypt.hash(params.password, salt);
    userUpdates.refresh_token_hash = null;
    userUpdates.session_version = Number(target.session_version || 1) + 1;
  }

  let nidFrontDocId = existingProfile?.nid_front_doc_id || null;
  let nidBackDocId = existingProfile?.nid_back_doc_id || null;
  let photoDocId = existingProfile?.photo_doc_id || null;

  if (params.nidFrontBuffer && params.nidFrontBuffer.length > 0) {
    nidFrontDocId = (
      await processStaffWebpUpload({
        employeeUserId: target.id,
        docType: 'nid_front',
        buffer: params.nidFrontBuffer,
      })
    ).docId;
  }
  if (params.nidBackBuffer && params.nidBackBuffer.length > 0) {
    nidBackDocId = (
      await processStaffWebpUpload({
        employeeUserId: target.id,
        docType: 'nid_back',
        buffer: params.nidBackBuffer,
      })
    ).docId;
  }
  if (params.photoBuffer && params.photoBuffer.length > 0) {
    photoDocId = (
      await processStaffWebpUpload({
        employeeUserId: target.id,
        docType: 'photo',
        buffer: params.photoBuffer,
      })
    ).docId;
    userUpdates.avatar = buildEmployeeDocumentUrl(target.id, 'photo');
  }

  const empId = target.employee_id || existingProfile?.employee_id || await generateNextEmployeeId();
  userUpdates.employee_id = empId;

  await db.updateUser(target.id, userUpdates);

  const nowIso = new Date().toISOString();
  await database
    .prepare(
      `INSERT INTO employee_profiles (
        user_id, employee_id, role_id, nid_number, nid_front_doc_id, nid_back_doc_id, photo_doc_id,
        account_status, suspended_until, suspension_reason, ban_reason, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        role_id = excluded.role_id,
        nid_number = excluded.nid_number,
        nid_front_doc_id = excluded.nid_front_doc_id,
        nid_back_doc_id = excluded.nid_back_doc_id,
        photo_doc_id = excluded.photo_doc_id,
        updated_at = excluded.updated_at`
    )
    .run(
      target.id,
      empId,
      nextRoleId,
      nextNidNumber || 'UNSPECIFIED',
      nidFrontDocId,
      nidBackDocId,
      photoDocId,
      prevView.account_status,
      prevView.suspended_until,
      prevView.suspension_reason || null,
      prevView.ban_reason || null,
      existingProfile?.created_by || params.actor.id,
      existingProfile?.created_at || nowIso,
      nowIso
    );

  const nextView = await buildStaffMemberView((await db.findUserById(target.id))!);

  await recordEmployeeAuditLog({
    actor: params.actor,
    targetUserId: nextView.id,
    targetEmployeeId: nextView.employee_id,
    targetName: nextView.name,
    actionType: 'employee_updated',
    previousValue: {
      designation: prevView.designation,
      role_id: prevView.role_id,
      permissions_count: prevView.effective_permissions.length,
    },
    newValue: {
      designation: nextView.designation,
      role_id: nextView.role_id,
      permissions_count: nextView.effective_permissions.length,
    },
    ipAddress: params.ipAddress,
  });

  return nextView;
}

export async function suspendEmployeeAccount(params: {
  targetUserId: string;
  durationPreset: string;
  customUntilIso?: string;
  reason: string;
  actor: User;
  ipAddress?: string;
}): Promise<StaffMemberView> {
  return database.transaction(async () => {
    const target = await db.findUserById(params.targetUserId);
    if (!target || target.role !== 'admin') {
      throw new StaffRbacError('Employee account not found.', 404, 'EMPLOYEE_NOT_FOUND');
    }
    assertTargetNotProtectedSuperAdmin(target);
    if (target.id === params.actor.id) {
      throw new StaffRbacError('You cannot suspend your own account.', 400, 'SELF_ACTION_FORBIDDEN');
    }

    const reason = String(params.reason || '').trim();
    if (!reason || reason.length < 3) {
      throw new StaffRbacError('Suspension reason is required.', 400, 'REASON_REQUIRED');
    }

    const presetDurationsMs: Record<string, number> = {
      '1h': 1 * 3600 * 1000,
      '6h': 6 * 3600 * 1000,
      '12h': 12 * 3600 * 1000,
      '24h': 24 * 3600 * 1000,
      '3d': 3 * 24 * 3600 * 1000,
      '7d': 7 * 24 * 3600 * 1000,
      '15d': 15 * 24 * 3600 * 1000,
      '30d': 30 * 24 * 3600 * 1000,
    };

    let untilIso: string;
    if (params.durationPreset === 'custom') {
      const parsed = new Date(String(params.customUntilIso || ''));
      if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now() + 30000) {
        throw new StaffRbacError('Custom suspension end date & time must be in the future.', 400, 'INVALID_DURATION');
      }
      untilIso = parsed.toISOString();
    } else {
      const ms = presetDurationsMs[params.durationPreset];
      if (!ms) {
        throw new StaffRbacError('Invalid suspension duration option.', 400, 'INVALID_DURATION');
      }
      untilIso = new Date(Date.now() + ms).toISOString();
    }

    const nowIso = new Date().toISOString();
    const nextSessionVersion = Number(target.session_version || 1) + 1;
    await db.updateUser(target.id, {
      is_suspended: true,
      suspended_at: nowIso,
      suspended_until: untilIso,
      suspension_reason: reason,
      is_banned: false,
      ban_reason: '',
      banned_at: null,
      refresh_token_hash: null,
      session_version: nextSessionVersion,
    });

    await database
      .prepare(
        `UPDATE employee_profiles
       SET account_status = 'suspended', suspended_at = ?, suspended_until = ?, suspension_reason = ?, ban_reason = NULL, banned_at = NULL, updated_at = ?
       WHERE user_id = ?`
      )
      .run(nowIso, untilIso, reason, nowIso, target.id);

    await publishUserStatusEvent(target.id, {
      is_locked: false,
      is_suspended: true,
      suspension_reason: reason,
      suspended_at: nowIso,
      suspended_until: untilIso,
      is_banned: false,
      ban_reason: '',
      banned_at: null,
    });

    const view = await buildStaffMemberView((await db.findUserById(target.id))!);
    await recordEmployeeAuditLog({
      actor: params.actor,
      targetUserId: view.id,
      targetEmployeeId: view.employee_id,
      targetName: view.name,
      actionType: 'employee_suspended',
      newValue: { suspended_until: untilIso, durationPreset: params.durationPreset },
      reason,
      ipAddress: params.ipAddress,
    });
    return view;
  });
}

export async function unsuspendEmployeeAccount(params: {
  targetUserId: string;
  actor: User;
  ipAddress?: string;
}): Promise<StaffMemberView> {
  return database.transaction(async () => {
    const target = await db.findUserById(params.targetUserId);
    if (!target || target.role !== 'admin') {
      throw new StaffRbacError('Employee account not found.', 404, 'EMPLOYEE_NOT_FOUND');
    }
    assertTargetNotProtectedSuperAdmin(target);

    const prevReason = target.suspension_reason || '';
    const prevUntil = target.suspended_until || null;

    await db.updateUser(target.id, {
      is_suspended: false,
      suspended_at: null,
      suspended_until: null,
      suspension_reason: '',
    });

    await database
      .prepare(
        `UPDATE employee_profiles
       SET account_status = CASE WHEN account_status = 'banned' THEN 'banned' ELSE 'active' END,
           suspended_at = NULL,
           suspended_until = NULL,
           suspension_reason = NULL,
           updated_at = ?
       WHERE user_id = ?`
      )
      .run(new Date().toISOString(), target.id);

    await publishUserStatusEvent(target.id, {
      is_locked: false,
      is_suspended: false,
      suspension_reason: '',
      suspended_at: null,
      suspended_until: null,
      is_banned: Boolean(target.is_banned),
      ban_reason: target.ban_reason || '',
      banned_at: target.banned_at || null,
    });

    const view = await buildStaffMemberView((await db.findUserById(target.id))!);
    await recordEmployeeAuditLog({
      actor: params.actor,
      targetUserId: view.id,
      targetEmployeeId: view.employee_id,
      targetName: view.name,
      actionType: 'employee_unsuspended',
      previousValue: { suspension_reason: prevReason, suspended_until: prevUntil },
      newValue: { account_status: view.account_status },
      ipAddress: params.ipAddress,
    });
    return view;
  });
}

export async function banEmployeeAccount(params: {
  targetUserId: string;
  reason: string;
  actor: User;
  ipAddress?: string;
}): Promise<StaffMemberView> {
  return database.transaction(async () => {
    const target = await db.findUserById(params.targetUserId);
    if (!target || target.role !== 'admin') {
      throw new StaffRbacError('Employee account not found.', 404, 'EMPLOYEE_NOT_FOUND');
    }
    assertTargetNotProtectedSuperAdmin(target);
    if (target.id === params.actor.id) {
      throw new StaffRbacError('You cannot ban your own account.', 400, 'SELF_ACTION_FORBIDDEN');
    }

    const reason = String(params.reason || '').trim();
    if (!reason || reason.length < 3) {
      throw new StaffRbacError('Ban reason is required.', 400, 'REASON_REQUIRED');
    }

    const nowIso = new Date().toISOString();
    const nextSessionVersion = Number(target.session_version || 1) + 1;
    await db.updateUser(target.id, {
      is_banned: true,
      ban_reason: reason,
      banned_at: nowIso,
      is_suspended: false,
      suspended_at: null,
      suspended_until: null,
      suspension_reason: '',
      refresh_token_hash: null,
      session_version: nextSessionVersion,
    });

    await database
      .prepare(
        `UPDATE employee_profiles
       SET account_status = 'banned', ban_reason = ?, banned_at = ?, suspended_at = NULL, suspended_until = NULL, suspension_reason = NULL, updated_at = ?
       WHERE user_id = ?`
      )
      .run(reason, nowIso, nowIso, target.id);

    await publishUserStatusEvent(target.id, {
      is_locked: false,
      is_suspended: false,
      suspension_reason: '',
      suspended_at: null,
      suspended_until: null,
      is_banned: true,
      ban_reason: reason,
      banned_at: nowIso,
    });

    const view = await buildStaffMemberView((await db.findUserById(target.id))!);
    await recordEmployeeAuditLog({
      actor: params.actor,
      targetUserId: view.id,
      targetEmployeeId: view.employee_id,
      targetName: view.name,
      actionType: 'employee_banned',
      newValue: { account_status: 'banned' },
      reason,
      ipAddress: params.ipAddress,
    });
    return view;
  });
}

export async function unbanEmployeeAccount(params: {
  targetUserId: string;
  actor: User;
  ipAddress?: string;
}): Promise<StaffMemberView> {
  return database.transaction(async () => {
    const target = await db.findUserById(params.targetUserId);
    if (!target || target.role !== 'admin') {
      throw new StaffRbacError('Employee account not found.', 404, 'EMPLOYEE_NOT_FOUND');
    }
    assertTargetNotProtectedSuperAdmin(target);

    const prevReason = target.ban_reason || '';
    await db.updateUser(target.id, {
      is_banned: false,
      ban_reason: '',
      banned_at: null,
    });

    await database
      .prepare(
        `UPDATE employee_profiles
       SET account_status = 'active', ban_reason = NULL, banned_at = NULL, updated_at = ?
       WHERE user_id = ?`
      )
      .run(new Date().toISOString(), target.id);

    await publishUserStatusEvent(target.id, {
      is_locked: false,
      is_suspended: false,
      suspension_reason: '',
      suspended_at: null,
      suspended_until: null,
      is_banned: false,
      ban_reason: '',
      banned_at: null,
    });

    const view = await buildStaffMemberView((await db.findUserById(target.id))!);
    await recordEmployeeAuditLog({
      actor: params.actor,
      targetUserId: view.id,
      targetEmployeeId: view.employee_id,
      targetName: view.name,
      actionType: 'employee_unbanned',
      previousValue: { ban_reason: prevReason },
      newValue: { account_status: 'active' },
      ipAddress: params.ipAddress,
    });
    return view;
  });
}

async function cleanupEmployeeStorage(userId: string): Promise<void> {
  const docs = await database
    .prepare('SELECT id, webp_rel_path FROM employee_documents WHERE employee_user_id = ?')
    .all(userId) as Array<{ id: string; webp_rel_path: string }>;
  for (const doc of docs) {
    const absPath = resolvePrivateStaffFilePath(doc.webp_rel_path);
    if (absPath && fs.existsSync(absPath)) {
      try {
        fs.unlinkSync(absPath);
      } catch {}
    }
  }
  await database.prepare('DELETE FROM employee_documents WHERE employee_user_id = ?').run(userId);
  ensurePrivateStaffRoot();
  const userDir = path.resolve(PRIVATE_STAFF_ROOT, userId);
  if (userDir.startsWith(PRIVATE_STAFF_ROOT + path.sep) && fs.existsSync(userDir)) {
    try {
      fs.rmSync(userDir, { recursive: true, force: true });
    } catch {}
  }
}

export async function permanentlyDeleteEmployeeAccount(params: {
  targetUserId: string;
  actor: User;
  ipAddress?: string;
}): Promise<{ deletedEmployeeId: string | null; deletedName: string }> {
  return database.transaction(async () => {
    const target = await db.findUserById(params.targetUserId);
    if (!target || target.role !== 'admin') {
      throw new StaffRbacError('Employee account not found.', 404, 'EMPLOYEE_NOT_FOUND');
    }
    assertTargetNotProtectedSuperAdmin(target);
    if (target.id === params.actor.id) {
      throw new StaffRbacError('You cannot delete your own account.', 400, 'SELF_ACTION_FORBIDDEN');
    }

    const profile = await database
      .prepare('SELECT employee_id FROM employee_profiles WHERE user_id = ?')
      .get(target.id) as { employee_id?: string } | undefined;
    const employeeId = target.employee_id || profile?.employee_id || null;
    const deletedName = target.name;

    // Notify connected clients immediately before removing record
    await publishUserStatusEvent(target.id, {
      is_locked: true,
      is_banned: true,
      ban_reason: 'This staff account has been permanently removed by Super Admin.',
    });

    await cleanupEmployeeStorage(target.id);
    await database.prepare('DELETE FROM employee_profiles WHERE user_id = ?').run(target.id);
    await db.deleteUser(target.id);

    await recordEmployeeAuditLog({
      actor: params.actor,
      targetUserId: target.id,
      targetEmployeeId: employeeId,
      targetName: deletedName,
      actionType: 'employee_deleted',
      previousValue: {
        employee_id: employeeId,
        email: target.email,
        designation: target.designation,
      },
      reason: 'Permanent deletion by authorized administrator.',
      ipAddress: params.ipAddress,
    });

    return { deletedEmployeeId: employeeId, deletedName };
  });
}

export async function processExpiredSuspensions(): Promise<number> {
  const nowMs = Date.now();
  const candidates = db
    .getAllUsersSnapshot()
    .filter(
      (u) =>
        u.role === 'admin' &&
        u.admin_type === 'employee' &&
        u.is_suspended &&
        !u.is_banned &&
        u.suspended_until
    );

  let count = 0;
  for (const emp of candidates) {
    const untilMs = new Date(emp.suspended_until!).getTime();
    if (!Number.isNaN(untilMs) && nowMs >= untilMs) {
      await hydrateUserEffectiveAccess(emp);
      count += 1;
    }
  }
  return count;
}

let suspensionSweepTimer: NodeJS.Timeout | null = null;

export async function startEmployeeSuspensionScheduler(): Promise<void> {
  if (suspensionSweepTimer) return;
  await processExpiredSuspensions();
  suspensionSweepTimer = setInterval(async () => {
    try {
      await processExpiredSuspensions();
    } catch (err) {
      console.error('Suspension sweep scheduler error:', err);
    }
  }, 60 * 1000);
  suspensionSweepTimer.unref();
}

export async function canUserAccessStaffDocument(
  actor: User | undefined,
  targetUserId: string
): Promise<boolean> {
  if (!actor || actor.role !== 'admin') return false;
  const hydrated = await hydrateUserEffectiveAccess(actor) || actor;
  if (
    !isProtectedSuperAdminSubject(hydrated) &&
    (hydrated.is_banned || (hydrated.admin_type === 'employee' && hydrated.is_suspended))
  ) {
    return false;
  }
  if (hydrated.id === targetUserId) return true;
  return hasModuleActionPermission(hydrated, 'admin-management', 'view');
}

export function isSuperAdminAccountProtected(user: User | undefined): boolean {
  if (!user) return false;
  return (
    user.id === PROTECTED_SUPER_ADMIN_ID ||
    String(user.email || '').toLowerCase().trim() === PROTECTED_SUPER_ADMIN_EMAIL ||
    user.admin_type === 'super_admin' ||
    !user.admin_type
  );
}
