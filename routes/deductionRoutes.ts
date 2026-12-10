import { Router, Request, Response, NextFunction } from 'express';
import { db } from '../app/Repositories/db';
import { sqlite } from '../database/drizzle';
import { hydrateUserEffectiveAccess } from '../app/Services/staffRbacService';
import { sellerDeductionService } from '../app/Services/sellerDeductionService';
import {
  DeductionPermissionKey,
  hasDeductionPermission,
  isFullAdminSubject,
} from '../src/utils/rbacCatalog';

export const adminDeductionRouter = Router();
export const sellerDeductionRouter = Router();

function requireDeductionPermission(...allowedPerms: DeductionPermissionKey[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ success: false, error: 'Authentication required.', code: 'AUTH_REQUIRED' });
      return;
    }

    const actor = hydrateUserEffectiveAccess(req.user) || req.user;
    req.user = actor;

    if (actor.role !== 'admin') {
      res.status(403).json({ success: false, error: 'Admin access required.', code: 'FORBIDDEN_ROLE' });
      return;
    }

    if (isFullAdminSubject(actor)) {
      next();
      return;
    }

    const permitted = allowedPerms.some((perm) => hasDeductionPermission(actor, perm));
    if (!permitted) {
      res.status(403).json({
        success: false,
        error: `Forbidden: Missing required deduction permission (${allowedPerms.join(' or ')}).`,
        code: 'PERMISSION_DENIED',
      });
      return;
    }

    next();
  };
}

// 1. Deduction Dashboard KPIs & Recent Transactions
adminDeductionRouter.get(
  '/dashboard',
  requireDeductionPermission('deduction:dashboard:view'),
  (req: Request, res: Response): void => {
    try {
      const stats = sellerDeductionService.getDeductionDashboardStats();
      const transactions = sellerDeductionService.getRecentDeductionTransactions({
        dateFrom: typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined,
        dateTo: typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined,
        sellerId: typeof req.query.sellerId === 'string' ? req.query.sellerId : undefined,
        deductionType: typeof req.query.deductionType === 'string' ? req.query.deductionType : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        limit: req.query.limit ? Number(req.query.limit) : 100,
      });

      res.json({ success: true, stats, transactions });
    } catch (err: any) {
      console.error('Error loading deduction dashboard:', err);
      res.status(500).json({ success: false, error: err?.message || 'Failed to load deduction dashboard.' });
    }
  }
);

// Seller selector helper for Manual Penalty & Filters
adminDeductionRouter.get(
  '/sellers',
  requireDeductionPermission(
    'deduction:manual:view',
    'deduction:manual:create',
    'deduction:dashboard:view',
    'deduction:records:view',
    'deduction:history:view',
    'deduction:outstanding:view'
  ),
  (_req: Request, res: Response): void => {
    try {
      const sellers = db
        .getAllUsersSnapshot()
        .filter((u) => u.role === 'seller')
        .map((u) => {
          const fin = sellerDeductionService.getSellerAvailableBalance(u.id);
          return {
            id: u.id,
            shopId: u.shop_id || u.id,
            name: u.name,
            storeName: u.store_name || u.name,
            businessType: u.business_type || 'Retailer',
            phone: u.phone || '',
            email: u.email || '',
            sellerStatus: u.seller_status || 'pending',
            availableBalance: fin.availableBalance,
            totalOutstanding: fin.totalOutstanding,
          };
        })
        .sort((a, b) => a.storeName.localeCompare(b.storeName));

      res.json({ success: true, sellers });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to fetch sellers.' });
    }
  }
);

// Live Seller Financial Preview for Two-Step Manual Penalty Confirmation
adminDeductionRouter.get(
  '/seller-preview/:sellerId',
  requireDeductionPermission('deduction:manual:view', 'deduction:manual:create', 'deduction:financial_details:view'),
  (req: Request, res: Response): void => {
    try {
      const amount = Number(req.query.amount || 0);
      const result = sellerDeductionService.getSellerDeductionPreview(String(req.params.sellerId || ''), amount);
      if (!result.success) {
        res.status(404).json(result);
        return;
      }
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to calculate seller preview.' });
    }
  }
);

// 2. Automatic Deduction Settings & Schedules
adminDeductionRouter.get(
  '/settings',
  requireDeductionPermission('deduction:auto_settings:view'),
  (_req: Request, res: Response): void => {
    try {
      const settings = sellerDeductionService.getAutomaticDeductionSettings();
      const schedules = sellerDeductionService.getDeductionSchedules({ limit: 100 });
      res.json({ success: true, settings, schedules });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to load automatic deduction settings.' });
    }
  }
);

adminDeductionRouter.post(
  '/settings',
  requireDeductionPermission('deduction:auto_settings:create'),
  (req: Request, res: Response): void => {
    try {
      const saved = sellerDeductionService.saveAutomaticDeductionSetting(
        {
          name: req.body?.name,
          trigger_type: 'order_confirmed',
          duration_value: Number(req.body?.duration_value),
          duration_unit: req.body?.duration_unit || 'days',
          amount: Number(req.body?.amount),
          reason: req.body?.reason,
        },
        req.user
      );
      res.status(201).json({ success: true, setting: saved });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err?.message || 'Failed to create automatic deduction setting.' });
    }
  }
);

adminDeductionRouter.put(
  '/settings/:id',
  requireDeductionPermission('deduction:auto_settings:edit'),
  (req: Request, res: Response): void => {
    try {
      const saved = sellerDeductionService.saveAutomaticDeductionSetting(
        {
          id: String(req.params.id),
          name: req.body?.name,
          trigger_type: 'order_confirmed',
          duration_value: Number(req.body?.duration_value),
          duration_unit: req.body?.duration_unit || 'days',
          amount: Number(req.body?.amount),
          reason: req.body?.reason,
        },
        req.user
      );
      res.json({ success: true, setting: saved });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err?.message || 'Failed to update automatic deduction setting.' });
    }
  }
);

adminDeductionRouter.patch(
  '/settings/:id/toggle',
  requireDeductionPermission('deduction:auto_settings:toggle'),
  (req: Request, res: Response): void => {
    try {
      const isActive = Boolean(req.body?.is_active);
      sellerDeductionService.toggleAutomaticDeductionSetting(String(req.params.id), isActive, req.user);
      res.json({ success: true, is_active: isActive });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err?.message || 'Failed to toggle automatic deduction setting.' });
    }
  }
);

adminDeductionRouter.delete(
  '/settings/:id',
  requireDeductionPermission('deduction:auto_settings:edit'),
  (req: Request, res: Response): void => {
    try {
      const result = sellerDeductionService.deleteAutomaticDeductionSetting(String(req.params.id), req.user);
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err?.message || 'Failed to delete automatic deduction setting.' });
    }
  }
);

adminDeductionRouter.get(
  '/schedules',
  requireDeductionPermission('deduction:auto_settings:view'),
  (req: Request, res: Response): void => {
    try {
      const schedules = sellerDeductionService.getDeductionSchedules({
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        sellerId: typeof req.query.sellerId === 'string' ? req.query.sellerId : undefined,
        limit: req.query.limit ? Number(req.query.limit) : 100,
      });
      res.json({ success: true, schedules });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to load schedules.' });
    }
  }
);

adminDeductionRouter.post(
  '/schedules/:id/hold',
  requireDeductionPermission('deduction:auto_settings:edit'),
  (req: Request, res: Response): void => {
    try {
      sellerDeductionService.setScheduleHoldState(
        String(req.params.id),
        Boolean(req.body?.is_held),
        String(req.body?.reason || ''),
        req.user
      );
      res.json({ success: true });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err?.message || 'Failed to update schedule hold.' });
    }
  }
);

adminDeductionRouter.post(
  '/process-queue',
  requireDeductionPermission('deduction:auto_settings:edit', 'deduction:auto_settings:toggle'),
  (_req: Request, res: Response): void => {
    try {
      const result = sellerDeductionService.processScheduledDeductionQueue();
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to process scheduled queue.' });
    }
  }
);

// 3. Manual Penalty Execution
adminDeductionRouter.post(
  '/manual',
  requireDeductionPermission('deduction:manual:create'),
  (req: Request, res: Response): void => {
    try {
      const sellerId = String(req.body?.sellerId || '').trim();
      const amount = Number(req.body?.amount);
      const category = String(req.body?.category || '').trim() || 'Manual Penalty';
      const reason = String(req.body?.reason || '').trim();
      const description = req.body?.description ? String(req.body.description).trim() : undefined;
      const relatedOrderId = req.body?.relatedOrderId ? String(req.body.relatedOrderId).trim() : undefined;
      const referenceDoc = req.body?.referenceDoc ? String(req.body.referenceDoc).trim() : undefined;
      const deductionDate = req.body?.deductionDate ? String(req.body.deductionDate).trim() : undefined;
      const idempotencyKey = req.body?.idempotencyKey ? String(req.body.idempotencyKey).trim() : undefined;

      if (!sellerId) {
        res.status(400).json({ success: false, error: 'Seller selection is required.' });
        return;
      }
      if (!Number.isFinite(amount) || amount <= 0) {
        res.status(400).json({ success: false, error: 'Deduction amount must be greater than ৳0.' });
        return;
      }
      if (!reason) {
        res.status(400).json({ success: false, error: 'Deduction reason is mandatory.' });
        return;
      }

      const result = sellerDeductionService.executeDeductionAtomic({
        sellerId,
        amount,
        deductionType: 'manual',
        settingName: category,
        category,
        reason,
        description,
        referenceDoc,
        relatedOrderId,
        deductionDate,
        idempotencyKey,
        createdByUser: {
          id: req.user!.id,
          name: req.user!.name || req.user!.email || 'Admin Staff',
        },
      });

      if (!result.success) {
        res.status(400).json(result);
        return;
      }

      res.status(result.duplicatePrevented ? 200 : 201).json(result);
    } catch (err: any) {
      console.error('Error creating manual penalty:', err);
      res.status(500).json({ success: false, error: err?.message || 'Failed to apply manual penalty deduction.' });
    }
  }
);

// 4. Seller Deduction Records Directory & Drilldown Details
adminDeductionRouter.get(
  '/records',
  requireDeductionPermission('deduction:records:view', 'deduction:outstanding:view'),
  (req: Request, res: Response): void => {
    try {
      const records = sellerDeductionService.getSellerDeductionRecords({
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        limit: req.query.limit ? Number(req.query.limit) : 150,
      });
      res.json({ success: true, records });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to load seller deduction records.' });
    }
  }
);

adminDeductionRouter.get(
  '/records/:sellerId',
  requireDeductionPermission('deduction:financial_details:view', 'deduction:outstanding:view'),
  (req: Request, res: Response): void => {
    try {
      const sellerId = String(req.params.sellerId || '');
      const seller = db.findUserById(sellerId);
      if (!seller || seller.role !== 'seller') {
        res.status(404).json({ success: false, error: 'Seller account not found.' });
        return;
      }
      const details = sellerDeductionService.getSellerFinancialDetails(sellerId);
      res.json({ success: true, details });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to load seller financial details.' });
    }
  }
);

adminDeductionRouter.post(
  '/records/:sellerId/exemption',
  requireDeductionPermission('deduction:auto_settings:edit', 'deduction:outstanding:manage'),
  (req: Request, res: Response): void => {
    try {
      const sellerId = String(req.params.sellerId || '');
      const exemption = sellerDeductionService.setSellerExemption(
        sellerId,
        {
          isExempt: req.body?.isExempt,
          isHeld: req.body?.isHeld,
          reason: req.body?.reason,
        },
        req.user
      );
      res.json({ success: true, exemption });
    } catch (err: any) {
      res.status(400).json({ success: false, error: err?.message || 'Failed to update seller exemption.' });
    }
  }
);

adminDeductionRouter.post(
  '/records/:sellerId/adjust',
  requireDeductionPermission('deduction:outstanding:manage'),
  (req: Request, res: Response): void => {
    try {
      const sellerId = String(req.params.sellerId || '');
      const amount = Number(req.body?.amount || 0);
      const note = String(req.body?.note || '').trim();
      if (!Number.isFinite(amount) || amount <= 0) {
        res.status(400).json({ success: false, error: 'Adjustment amount must be greater than ৳0.' });
        return;
      }
      const result = sellerDeductionService.settleOutstandingOnSellerCredit(sellerId, amount, undefined, {
        triggerType: 'manual_settlement',
        note: note || 'Manual outstanding settlement adjustment by authorized staff',
        actor: { id: req.user!.id, name: req.user!.name || req.user!.email },
      });
      if (!result.adjusted) {
        res.status(400).json({ success: false, error: 'No outstanding deduction balance available to adjust.' });
        return;
      }
      res.json({ success: true, ...result });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to manage outstanding adjustment.' });
    }
  }
);

// 5. Deduction History & Audit Logs
adminDeductionRouter.get(
  '/history',
  requireDeductionPermission('deduction:history:view'),
  (req: Request, res: Response): void => {
    try {
      const transactions = sellerDeductionService.getRecentDeductionTransactions({
        dateFrom: typeof req.query.dateFrom === 'string' ? req.query.dateFrom : undefined,
        dateTo: typeof req.query.dateTo === 'string' ? req.query.dateTo : undefined,
        sellerId: typeof req.query.sellerId === 'string' ? req.query.sellerId : undefined,
        deductionType: typeof req.query.deductionType === 'string' ? req.query.deductionType : undefined,
        status: typeof req.query.status === 'string' ? req.query.status : undefined,
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        limit: req.query.limit ? Number(req.query.limit) : 250,
      });

      const adjustments = sqlite
        .prepare('SELECT * FROM seller_deduction_adjustments ORDER BY created_at DESC LIMIT 200')
        .all() as any[];

      const auditLogs = sellerDeductionService.getDeductionAuditLogs({
        sellerId: typeof req.query.sellerId === 'string' ? req.query.sellerId : undefined,
        limit: 150,
      });

      res.json({
        success: true,
        transactions,
        adjustments: adjustments.map((a) => ({
          ...a,
          adjusted_amount: Number(a.adjusted_amount),
          previous_outstanding: Number(a.previous_outstanding),
          remaining_outstanding: Number(a.remaining_outstanding),
        })),
        auditLogs,
      });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to load deduction history.' });
    }
  }
);

// 6. Deduction Invoices
adminDeductionRouter.get(
  '/invoices',
  requireDeductionPermission('deduction:invoices:view'),
  (req: Request, res: Response): void => {
    try {
      const invoices = sellerDeductionService.getDeductionInvoices({
        search: typeof req.query.search === 'string' ? req.query.search : undefined,
        type: typeof req.query.type === 'string' ? req.query.type : undefined,
        sellerId: typeof req.query.sellerId === 'string' ? req.query.sellerId : undefined,
        limit: req.query.limit ? Number(req.query.limit) : 200,
      });
      res.json({ success: true, invoices });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to load deduction invoices.' });
    }
  }
);

adminDeductionRouter.get(
  '/invoices/:invoiceNumber',
  requireDeductionPermission('deduction:invoices:view', 'deduction:invoices:download'),
  (req: Request, res: Response): void => {
    try {
      const invoice = sellerDeductionService.getDeductionInvoiceById(String(req.params.invoiceNumber || ''));
      if (!invoice) {
        res.status(404).json({ success: false, error: 'Deduction invoice not found.' });
        return;
      }
      res.json({ success: true, invoice });
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to load deduction invoice.' });
    }
  }
);

// 7. Reversal (No Hard Delete allowed)
adminDeductionRouter.post(
  '/:id/reverse',
  requireDeductionPermission('deduction:reverse'),
  (req: Request, res: Response): void => {
    try {
      const reason = String(req.body?.reason || '').trim();
      if (!reason) {
        res.status(400).json({ success: false, error: 'Reversal reason is mandatory.' });
        return;
      }
      const result = sellerDeductionService.reverseDeduction(String(req.params.id), reason, req.user);
      if (!result.success) {
        res.status(400).json(result);
        return;
      }
      res.json(result);
    } catch (err: any) {
      res.status(500).json({ success: false, error: err?.message || 'Failed to reverse deduction.' });
    }
  }
);

// Reject any DELETE on deduction records to preserve immutable financial audit integrity
adminDeductionRouter.delete('/:id', (_req: Request, res: Response): void => {
  res.status(405).json({
    success: false,
    error: 'Direct deletion of financial deduction records is forbidden. Use Reversal instead.',
    code: 'FINANCIAL_IMMUTABLE',
  });
});

// =========================================================================
// SELLER DASHBOARD DEDUCTION ROUTES (/api/seller/deductions)
// Strictly scoped to req.user!.id
// =========================================================================
sellerDeductionRouter.get('/', (req: Request, res: Response): void => {
  try {
    const sellerId = req.user!.id;
    const details = sellerDeductionService.getSellerFinancialDetails(sellerId);
    res.json({ success: true, details });
  } catch (err: any) {
    console.error('Error loading seller deduction details:', err);
    res.status(500).json({ success: false, error: err?.message || 'Failed to load seller deduction details.' });
  }
});

sellerDeductionRouter.get('/invoices/:invoiceNumber', (req: Request, res: Response): void => {
  try {
    const sellerId = req.user!.id;
    const invoice = sellerDeductionService.getDeductionInvoiceById(String(req.params.invoiceNumber || ''));
    if (!invoice) {
      res.status(404).json({ success: false, error: 'Deduction invoice not found.' });
      return;
    }
    if (invoice.sellerId !== sellerId) {
      res.status(403).json({ success: false, error: 'Forbidden: You can only view your own deduction invoices.' });
      return;
    }
    res.json({ success: true, invoice });
  } catch (err: any) {
    res.status(500).json({ success: false, error: err?.message || 'Failed to load deduction invoice.' });
  }
});
