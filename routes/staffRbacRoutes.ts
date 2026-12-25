import { Router, Request, Response, NextFunction } from 'express';
import fs from 'fs';
import multer from 'multer';
import {
  ALL_GRANULAR_PERMISSION_KEYS,
  ANALYTICS_MODULE_PERMISSIONS,
  OVERVIEW_CARD_PERMISSIONS,
  RBAC_CATEGORIES,
  RBAC_MODULES,
  hasModuleActionPermission,
} from '../src/utils/rbacCatalog';
import {
  StaffDocumentType,
  StaffRbacError,
  banEmployeeAccount,
  canUserAccessStaffDocument,
  createEmployeeAccount,
  createRbacRole,
  deleteRbacRole,
  duplicateRbacRole,
  getRoleById,
  getStaffDocumentRecord,
  hydrateUserEffectiveAccess,
  listAllStaffMembers,
  listEmployeeAuditLogs,
  listRbacRoles,
  permanentlyDeleteEmployeeAccount,
  resolvePrivateStaffFilePath,
  suspendEmployeeAccount,
  unbanEmployeeAccount,
  unsuspendEmployeeAccount,
  updateEmployeeAccount,
  updateRbacRole,
} from '../app/Services/staffRbacService';
import { authMiddleware, requireRole } from '../app/Http/Middleware/security';
import { db } from '../app/Repositories/db';

export const staffRbacRouter = Router();

staffRbacRouter.use(authMiddleware);
staffRbacRouter.use(requireRole('admin'));

const MAX_STAFF_IMAGE_BYTES = 10 * 1024 * 1024; // 10MB per image upload

const staffMemoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_STAFF_IMAGE_BYTES,
    files: 3,
  },
  fileFilter: (_req, file, cb) => {
    const mime = String(file.mimetype || '').toLowerCase();
    if (!mime.startsWith('image/')) {
      cb(new StaffRbacError('Only image files are allowed for NID and personal photo uploads.', 400, 'INVALID_FILE_TYPE'));
      return;
    }
    cb(null, true);
  },
}).fields([
  { name: 'nid_front', maxCount: 1 },
  { name: 'nid_back', maxCount: 1 },
  { name: 'photo', maxCount: 1 },
]);

function handleStaffMultipart(req: Request, res: Response, next: NextFunction): void {
  const contentType = String(req.headers['content-type'] || '').toLowerCase();
  if (!contentType.includes('multipart/form-data')) {
    next();
    return;
  }
  staffMemoryUpload(req, res, (err: any) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof StaffRbacError) {
      res.status(err.status).json({ success: false, error: err.message, code: err.code });
      return;
    }
    res.status(400).json({
      success: false,
      error: err?.message || 'Failed to parse staff image upload.',
      code: 'UPLOAD_ERROR',
    });
  });
}

function getClientIp(req: Request): string {
  const fwd = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim();
  return fwd || req.ip || 'unknown';
}

function parseArrayField(value: unknown): string[] | undefined {
  if (value === undefined) return undefined;
  if (Array.isArray(value)) {
    return value.map((v) => String(v || '').trim()).filter(Boolean);
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith('[')) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) {
          return parsed.map((v) => String(v || '').trim()).filter(Boolean);
        }
      } catch {
        // fall through
      }
    }
    return trimmed
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function sendStaffError(res: Response, err: any, fallback: string) {
  if (err instanceof StaffRbacError) {
    res.status(err.status).json({ success: false, error: err.message, code: err.code });
    return;
  }
  console.error('[StaffRBAC Error]:', err);
  res.status(500).json({ success: false, error: err?.message || fallback });
}

async function assertPermission(
  req: Request,
  res: Response,
  moduleKey: 'role-permission' | 'admin-management',
  action: 'view' | 'create' | 'edit' | 'delete'
): Promise<boolean> {
  const actor = await hydrateUserEffectiveAccess(req.user);
  if (!actor || !hasModuleActionPermission(actor, moduleKey, action)) {
    res.status(403).json({
      success: false,
      error: `Forbidden: Missing "${moduleKey}:${action}" permission.`,
      code: 'PERMISSION_DENIED',
    });
    return false;
  }
  req.user = actor;
  return true;
}

// ============================================================================
// RBAC CATALOG ENDPOINT
// ============================================================================

staffRbacRouter.get('/rbac/catalog', (_req: Request, res: Response) => {
  res.json({
    success: true,
    categories: RBAC_CATEGORIES,
    modules: RBAC_MODULES,
    overviewCards: OVERVIEW_CARD_PERMISSIONS,
    analyticsModules: ANALYTICS_MODULE_PERMISSIONS,
    allPermissionKeys: ALL_GRANULAR_PERMISSION_KEYS,
  });
});

// ============================================================================
// ROLES & PERMISSIONS CRUD ROUTES
// ============================================================================

staffRbacRouter.get('/roles', async (req: Request, res: Response) => {
  try {
    const actor = await hydrateUserEffectiveAccess(req.user);
    const canViewRoles =
      hasModuleActionPermission(actor, 'role-permission', 'view') ||
      hasModuleActionPermission(actor, 'admin-management', 'view');
    if (!canViewRoles) {
      res.status(403).json({
        success: false,
        error: 'Forbidden: Missing permission to view Roles & Permissions.',
        code: 'PERMISSION_DENIED',
      });
      return;
    }
    const roles = await listRbacRoles();
    res.json({ success: true, roles });
  } catch (err) {
    sendStaffError(res, err, 'Failed to load roles.');
  }
});

staffRbacRouter.post('/roles', async (req: Request, res: Response) => {
  try {
    if (!await assertPermission(req, res, 'role-permission', 'create')) return;
    const created = await createRbacRole({
      name: req.body?.name,
      description: req.body?.description,
      permissions: req.body?.permissions || [],
      actor: req.user!,
      ipAddress: getClientIp(req),
    });
    res.status(201).json({
      success: true,
      role: created,
      message: `Role "${created.name}" created successfully.`,
    });
  } catch (err) {
    sendStaffError(res, err, 'Failed to create role.');
  }
});

staffRbacRouter.put('/roles/:id', async (req: Request, res: Response) => {
  try {
    if (!await assertPermission(req, res, 'role-permission', 'edit')) return;
    const updated = await updateRbacRole({
      roleId: req.params.id,
      name: req.body?.name,
      description: req.body?.description,
      permissions: req.body?.permissions,
      actor: req.user!,
      ipAddress: getClientIp(req),
    });
    res.json({
      success: true,
      role: updated,
      message: `Role "${updated.name}" updated and synced to assigned staff.`,
    });
  } catch (err) {
    sendStaffError(res, err, 'Failed to update role.');
  }
});

staffRbacRouter.post('/roles/:id/duplicate', async (req: Request, res: Response) => {
  try {
    if (!await assertPermission(req, res, 'role-permission', 'create')) return;
    const duplicated = await duplicateRbacRole({
      roleId: req.params.id,
      newName: req.body?.name,
      actor: req.user!,
      ipAddress: getClientIp(req),
    });
    res.status(201).json({
      success: true,
      role: duplicated,
      message: `Role duplicated as "${duplicated.name}".`,
    });
  } catch (err) {
    sendStaffError(res, err, 'Failed to duplicate role.');
  }
});

staffRbacRouter.delete('/roles/:id', async (req: Request, res: Response) => {
  try {
    if (!await assertPermission(req, res, 'role-permission', 'delete')) return;
    await deleteRbacRole({
      roleId: req.params.id,
      actor: req.user!,
      ipAddress: getClientIp(req),
    });
    res.json({ success: true, message: 'Role deleted successfully.' });
  } catch (err) {
    sendStaffError(res, err, 'Failed to delete role.');
  }
});

// ============================================================================
// STAFF MANAGEMENT ROUTES
// ============================================================================

staffRbacRouter.get('/staff/audit-logs', async (req: Request, res: Response) => {
  try {
    const actor = await hydrateUserEffectiveAccess(req.user);
    const canView =
      hasModuleActionPermission(actor, 'admin-management', 'view') ||
      hasModuleActionPermission(actor, 'role-permission', 'view');
    if (!canView) {
      res.status(403).json({
        success: false,
        error: 'Forbidden: Missing permission to view audit logs.',
        code: 'PERMISSION_DENIED',
      });
      return;
    }

    const targetUserId = req.query.targetUserId ? String(req.query.targetUserId) : undefined;
    const actionType = req.query.actionType ? String(req.query.actionType) : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : 100;
    const logs = await listEmployeeAuditLogs({ targetUserId, actionType, limit });
    res.json({ success: true, logs });
  } catch (err) {
    sendStaffError(res, err, 'Failed to load staff audit logs.');
  }
});

staffRbacRouter.get('/staff', async (req: Request, res: Response) => {
  try {
    if (!await assertPermission(req, res, 'admin-management', 'view')) return;
    const staff = await listAllStaffMembers();
    const roles = await listRbacRoles();
    res.json({
      success: true,
      staff,
      roles,
    });
  } catch (err) {
    sendStaffError(res, err, 'Failed to load staff members.');
  }
});

staffRbacRouter.post('/staff', handleStaffMultipart, async (req: Request, res: Response) => {
  try {
    if (!await assertPermission(req, res, 'admin-management', 'create')) return;
    const files = (req.files || {}) as Record<string, Express.Multer.File[]>;
    const created = await createEmployeeAccount({
      name: req.body?.name,
      email: req.body?.email,
      phone: req.body?.phone,
      designation: req.body?.designation,
      nidNumber: req.body?.nid_number || req.body?.nidNumber,
      password: req.body?.password,
      confirmPassword: req.body?.confirm_password ?? req.body?.confirmPassword,
      roleId: req.body?.role_id !== undefined ? req.body.role_id || null : req.body?.roleId || null,
      individualPermissionsAdd: parseArrayField(
        req.body?.individual_permissions_add ?? req.body?.individualPermissionsAdd
      ),
      individualPermissionsRevoke: parseArrayField(
        req.body?.individual_permissions_revoke ?? req.body?.individualPermissionsRevoke
      ),
      directPermissions: parseArrayField(req.body?.permissions),
      nidFrontBuffer: files.nid_front?.[0]?.buffer || null,
      nidBackBuffer: files.nid_back?.[0]?.buffer || null,
      photoBuffer: files.photo?.[0]?.buffer || null,
      actor: req.user!,
      ipAddress: getClientIp(req),
    });

    res.status(201).json({
      success: true,
      staffMember: created,
      message: `Employee ${created.employee_id} (${created.name}) created successfully.`,
    });
  } catch (err) {
    sendStaffError(res, err, 'Failed to create employee account.');
  }
});

staffRbacRouter.put('/staff/:id', handleStaffMultipart, async (req: Request, res: Response) => {
  try {
    if (!await assertPermission(req, res, 'admin-management', 'edit')) return;
    const files = (req.files || {}) as Record<string, Express.Multer.File[]>;
    const roleRaw = req.body?.role_id !== undefined ? req.body.role_id : req.body?.roleId;
    const updated = await updateEmployeeAccount({
      targetUserId: req.params.id,
      name: req.body?.name,
      phone: req.body?.phone,
      designation: req.body?.designation,
      nidNumber: req.body?.nid_number !== undefined ? req.body.nid_number : req.body?.nidNumber,
      password: req.body?.password,
      confirmPassword: req.body?.confirm_password ?? req.body?.confirmPassword,
      roleId: roleRaw !== undefined ? roleRaw || null : undefined,
      individualPermissionsAdd: parseArrayField(
        req.body?.individual_permissions_add ?? req.body?.individualPermissionsAdd
      ),
      individualPermissionsRevoke: parseArrayField(
        req.body?.individual_permissions_revoke ?? req.body?.individualPermissionsRevoke
      ),
      directPermissions: parseArrayField(req.body?.permissions),
      nidFrontBuffer: files.nid_front?.[0]?.buffer || null,
      nidBackBuffer: files.nid_back?.[0]?.buffer || null,
      photoBuffer: files.photo?.[0]?.buffer || null,
      actor: req.user!,
      ipAddress: getClientIp(req),
    });

    res.json({
      success: true,
      staffMember: updated,
      message: `Employee ${updated.employee_id} (${updated.name}) updated successfully.`,
    });
  } catch (err) {
    sendStaffError(res, err, 'Failed to update employee account.');
  }
});

staffRbacRouter.post('/staff/:id/suspend', async (req: Request, res: Response) => {
  try {
    if (!await assertPermission(req, res, 'admin-management', 'edit')) return;
    const durationPreset = String(req.body?.duration_preset || req.body?.durationPreset || '').trim();
    const customUntilIso = req.body?.custom_until || req.body?.customUntilIso;
    const reason = String(req.body?.reason || '').trim();
    const updated = await suspendEmployeeAccount({
      targetUserId: req.params.id,
      durationPreset,
      customUntilIso,
      reason,
      actor: req.user!,
      ipAddress: getClientIp(req),
    });
    res.json({
      success: true,
      staffMember: updated,
      message: `Employee ${updated.employee_id} suspended until ${updated.suspended_until}.`,
    });
  } catch (err) {
    sendStaffError(res, err, 'Failed to suspend employee account.');
  }
});

staffRbacRouter.post('/staff/:id/unsuspend', async (req: Request, res: Response) => {
  try {
    if (!await assertPermission(req, res, 'admin-management', 'edit')) return;
    const updated = await unsuspendEmployeeAccount({
      targetUserId: req.params.id,
      actor: req.user!,
      ipAddress: getClientIp(req),
    });
    res.json({
      success: true,
      staffMember: updated,
      message: `Employee ${updated.employee_id} suspension lifted.`,
    });
  } catch (err) {
    sendStaffError(res, err, 'Failed to unsuspend employee account.');
  }
});

staffRbacRouter.post('/staff/:id/ban', async (req: Request, res: Response) => {
  try {
    if (!await assertPermission(req, res, 'admin-management', 'edit')) return;
    const reason = String(req.body?.reason || '').trim();
    const updated = await banEmployeeAccount({
      targetUserId: req.params.id,
      reason,
      actor: req.user!,
      ipAddress: getClientIp(req),
    });
    res.json({
      success: true,
      staffMember: updated,
      message: `Employee ${updated.employee_id} has been banned and sessions revoked.`,
    });
  } catch (err) {
    sendStaffError(res, err, 'Failed to ban employee account.');
  }
});

staffRbacRouter.post('/staff/:id/unban', async (req: Request, res: Response) => {
  try {
    if (!await assertPermission(req, res, 'admin-management', 'edit')) return;
    const updated = await unbanEmployeeAccount({
      targetUserId: req.params.id,
      actor: req.user!,
      ipAddress: getClientIp(req),
    });
    res.json({
      success: true,
      staffMember: updated,
      message: `Employee ${updated.employee_id} has been unbanned.`,
    });
  } catch (err) {
    sendStaffError(res, err, 'Failed to unban employee account.');
  }
});

staffRbacRouter.delete('/staff/:id', async (req: Request, res: Response) => {
  try {
    if (!await assertPermission(req, res, 'admin-management', 'delete')) return;
    const result = await permanentlyDeleteEmployeeAccount({
      targetUserId: req.params.id,
      actor: req.user!,
      ipAddress: getClientIp(req),
    });
    res.json({
      success: true,
      ...result,
      message: `Employee ${result.deletedEmployeeId || result.deletedName} permanently deleted.`,
    });
  } catch (err) {
    sendStaffError(res, err, 'Failed to permanently delete employee account.');
  }
});

staffRbacRouter.get('/staff/:id/document/:docType', async (req: Request, res: Response) => {
  try {
    const targetUserId = String(req.params.id || '').trim();
    const docType = String(req.params.docType || '').trim() as StaffDocumentType;
    if (!['nid_front', 'nid_back', 'photo'].includes(docType)) {
      res.status(400).json({ success: false, error: 'Invalid staff document type.' });
      return;
    }

    if (!await canUserAccessStaffDocument(req.user, targetUserId)) {
      res.status(403).json({
        success: false,
        error: 'Access Denied: You are not authorized to view this private staff document.',
        code: 'DOCUMENT_ACCESS_DENIED',
      });
      return;
    }

    const doc = await getStaffDocumentRecord(targetUserId, docType);
    if (!doc) {
      res.status(404).json({ success: false, error: 'Document not found.' });
      return;
    }

    const absPath = resolvePrivateStaffFilePath(doc.webp_rel_path);
    if (!absPath || !fs.existsSync(absPath)) {
      res.status(404).json({ success: false, error: 'Private WebP file missing from secure storage.' });
      return;
    }

    const stat = fs.statSync(absPath);
    res.setHeader('Content-Type', 'image/webp');
    res.setHeader('Content-Length', String(stat.size));
    res.setHeader('Cache-Control', 'private, max-age=300, must-revalidate');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', `inline; filename="${doc.id}.webp"`);
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');

    const stream = fs.createReadStream(absPath);
    stream.on('error', () => {
      if (!res.headersSent) {
        res.status(500).json({ success: false, error: 'Failed to stream WebP document.' });
      }
    });
    stream.pipe(res);
  } catch (err) {
    sendStaffError(res, err, 'Failed to retrieve staff document.');
  }
});

// Keep legacy role lookup helper available
export { getRoleById, db };
