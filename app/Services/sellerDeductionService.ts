import crypto from 'crypto';
import { db, registerOrderDeductionHooks } from '../Repositories/db';
import { sqlite } from '../../database/drizzle';

export interface AutomaticDeductionSetting {
  id: string;
  name: string;
  trigger_type: string;
  duration_value: number;
  duration_unit: 'days' | 'weeks' | 'months';
  amount: number;
  reason: string;
  is_active: boolean;
  cancel_on_completed?: boolean;
  created_by: string;
  created_at: string;
  updated_at: string;
}

export interface DeductionSchedule {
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
  last_reverified_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface DeductionRecord {
  id: string;
  transaction_id: string;
  idempotency_key?: string | null;
  seller_id: string;
  seller_shop_id?: string | null;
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
  updated_at: string;
}

export interface OutstandingBalance {
  seller_id: string;
  total_outstanding: number;
  total_deductions_count: number;
  total_deducted_amount: number;
  total_adjusted_amount: number;
  last_deduction_at?: string;
  updated_at: string;
}

export interface DeductionAdjustment {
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

export interface DeductionInvoice {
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

export interface DeductionAuditLog {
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

let tablesEnsured = false;

function addColumnIfMissing(table: string, column: string, defSql: string): void {
  try {
    const cols = sqlite.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
    if (!cols.some((c) => c.name === column)) {
      sqlite.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${defSql};`);
    }
  } catch (err) {
    console.warn(`Migration notice (${table}.${column}):`, err);
  }
}

export function ensureSellerDeductionTables(force = false): void {
  if (tablesEnsured && !force) return;
  try {
    sqlite.exec(`
      CREATE TABLE IF NOT EXISTS seller_deduction_settings (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        trigger_type TEXT NOT NULL DEFAULT 'order_confirmed',
        duration_value INTEGER NOT NULL DEFAULT 30,
        duration_unit TEXT NOT NULL DEFAULT 'days',
        amount REAL NOT NULL DEFAULT 0,
        reason TEXT NOT NULL,
        is_active INTEGER NOT NULL DEFAULT 1,
        cancel_on_completed INTEGER NOT NULL DEFAULT 0,
        created_by TEXT NOT NULL DEFAULT 'Super Admin',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS seller_deduction_schedules (
        id TEXT PRIMARY KEY,
        setting_id TEXT NOT NULL,
        setting_name TEXT NOT NULL,
        order_id TEXT NOT NULL,
        seller_id TEXT NOT NULL,
        seller_name TEXT NOT NULL,
        amount REAL NOT NULL,
        reason TEXT NOT NULL,
        trigger_time TEXT NOT NULL,
        scheduled_execution_time TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        executed_deduction_id TEXT,
        cancellation_reason TEXT,
        is_held INTEGER NOT NULL DEFAULT 0,
        hold_reason TEXT,
        retry_count INTEGER NOT NULL DEFAULT 0,
        max_retries INTEGER NOT NULL DEFAULT 3,
        last_error TEXT,
        last_reverified_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_deduction_schedule_order_setting
      ON seller_deduction_schedules(setting_id, order_id);

      CREATE TABLE IF NOT EXISTS seller_deduction_records (
        id TEXT PRIMARY KEY,
        transaction_id TEXT UNIQUE NOT NULL,
        idempotency_key TEXT UNIQUE,
        seller_id TEXT NOT NULL,
        seller_shop_id TEXT,
        seller_name TEXT NOT NULL,
        seller_store_name TEXT NOT NULL,
        seller_type TEXT NOT NULL DEFAULT 'Retailer',
        seller_phone TEXT,
        seller_email TEXT,
        deduction_type TEXT NOT NULL,
        setting_id TEXT,
        setting_name TEXT,
        related_order_id TEXT,
        category TEXT NOT NULL,
        total_amount REAL NOT NULL,
        deducted_from_balance REAL NOT NULL,
        outstanding_amount_created REAL NOT NULL,
        adjusted_amount_applied REAL NOT NULL DEFAULT 0,
        previous_balance REAL NOT NULL,
        new_balance REAL NOT NULL,
        reason TEXT NOT NULL,
        description TEXT,
        reference_doc TEXT,
        deduction_date TEXT,
        status TEXT NOT NULL DEFAULT 'completed',
        invoice_number TEXT UNIQUE NOT NULL,
        created_by_user_id TEXT NOT NULL,
        created_by_name TEXT NOT NULL,
        reversed_at TEXT,
        reversed_by_name TEXT,
        reversed_reason TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS seller_outstanding_balances (
        seller_id TEXT PRIMARY KEY,
        total_outstanding REAL NOT NULL DEFAULT 0,
        total_deductions_count INTEGER NOT NULL DEFAULT 0,
        total_deducted_amount REAL NOT NULL DEFAULT 0,
        total_adjusted_amount REAL NOT NULL DEFAULT 0,
        last_deduction_at TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS seller_deduction_adjustments (
        id TEXT PRIMARY KEY,
        adjustment_code TEXT UNIQUE NOT NULL,
        seller_id TEXT NOT NULL,
        seller_name TEXT NOT NULL,
        deduction_record_id TEXT,
        trigger_type TEXT NOT NULL,
        source_order_id TEXT,
        adjusted_amount REAL NOT NULL,
        previous_outstanding REAL NOT NULL,
        remaining_outstanding REAL NOT NULL,
        statement_invoice_number TEXT UNIQUE NOT NULL,
        note TEXT,
        created_by_name TEXT,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS seller_deduction_invoices (
        id TEXT PRIMARY KEY,
        invoice_number TEXT UNIQUE NOT NULL,
        deduction_id TEXT NOT NULL,
        seller_id TEXT NOT NULL,
        seller_name TEXT NOT NULL,
        invoice_type TEXT NOT NULL,
        amount REAL NOT NULL,
        details_json TEXT NOT NULL,
        created_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS seller_deduction_exemptions (
        seller_id TEXT PRIMARY KEY,
        is_exempt INTEGER NOT NULL DEFAULT 0,
        is_held INTEGER NOT NULL DEFAULT 0,
        reason TEXT,
        updated_by TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS seller_deduction_audit_logs (
        id TEXT PRIMARY KEY,
        action_type TEXT NOT NULL,
        entity_type TEXT NOT NULL,
        entity_id TEXT,
        seller_id TEXT,
        seller_name TEXT,
        order_id TEXT,
        actor_id TEXT,
        actor_name TEXT NOT NULL,
        previous_value_json TEXT,
        new_value_json TEXT,
        reason TEXT,
        created_at TEXT NOT NULL
      );
    `);

    // Safe additive column migrations for pre-existing tables
    addColumnIfMissing('seller_deduction_settings', 'cancel_on_completed', 'INTEGER NOT NULL DEFAULT 0');
    addColumnIfMissing('seller_deduction_schedules', 'is_held', 'INTEGER NOT NULL DEFAULT 0');
    addColumnIfMissing('seller_deduction_schedules', 'hold_reason', 'TEXT');
    addColumnIfMissing('seller_deduction_schedules', 'retry_count', 'INTEGER NOT NULL DEFAULT 0');
    addColumnIfMissing('seller_deduction_schedules', 'max_retries', 'INTEGER NOT NULL DEFAULT 3');
    addColumnIfMissing('seller_deduction_schedules', 'last_error', 'TEXT');
    addColumnIfMissing('seller_deduction_schedules', 'last_reverified_at', 'TEXT');
    addColumnIfMissing('seller_deduction_records', 'idempotency_key', 'TEXT');
    addColumnIfMissing('seller_deduction_records', 'seller_shop_id', 'TEXT');
    addColumnIfMissing('seller_deduction_records', 'adjusted_amount_applied', 'REAL NOT NULL DEFAULT 0');
    addColumnIfMissing('seller_deduction_records', 'deduction_date', 'TEXT');
    addColumnIfMissing('seller_deduction_adjustments', 'note', 'TEXT');
    addColumnIfMissing('seller_deduction_adjustments', 'created_by_name', 'TEXT');

    try {
      sqlite.exec(`
        CREATE UNIQUE INDEX IF NOT EXISTS idx_deduction_idempotency_key
        ON seller_deduction_records(idempotency_key)
        WHERE idempotency_key IS NOT NULL;

        CREATE UNIQUE INDEX IF NOT EXISTS idx_deduction_auto_order_setting
        ON seller_deduction_records(setting_id, related_order_id)
        WHERE deduction_type = 'automatic' AND setting_id IS NOT NULL AND related_order_id IS NOT NULL AND status != 'reversed';

        CREATE INDEX IF NOT EXISTS idx_deduction_records_seller_created
        ON seller_deduction_records(seller_id, created_at DESC);

        CREATE INDEX IF NOT EXISTS idx_deduction_schedules_status_time
        ON seller_deduction_schedules(status, scheduled_execution_time);

        CREATE INDEX IF NOT EXISTS idx_deduction_audit_created
        ON seller_deduction_audit_logs(created_at DESC);
      `);
    } catch (idxErr) {
      console.warn('Index creation notice:', idxErr);
    }

    // Seed default automatic setting if none exists
    const row = sqlite.prepare('SELECT count(*) as cnt FROM seller_deduction_settings').get() as { cnt: number };
    if (!row || row.cnt === 0) {
      const now = new Date().toISOString();
      sqlite.prepare(`
        INSERT INTO seller_deduction_settings (
          id, name, trigger_type, duration_value, duration_unit, amount, reason, is_active, cancel_on_completed, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, 'System Super Admin', ?, ?)
      `).run(
        'set_default_order_penalty',
        'Order Confirmation Time Penalty',
        'order_confirmed',
        30,
        'days',
        200,
        'নির্ধারিত সময়ের মধ্যে Order Processing সম্পন্ন না করার জন্য।',
        now,
        now
      );
    }

    tablesEnsured = true;
  } catch (err) {
    console.error('Error ensuring seller deduction tables:', err);
  }
}

function generateCode(prefix: string): string {
  const ts = Date.now().toString().slice(-6);
  const rand = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `${prefix}-${ts}${rand}`;
}

function computeTargetExecutionDate(baseDate: Date, durationValue: number, durationUnit: 'days' | 'weeks' | 'months'): Date {
  const targetDate = new Date(baseDate.getTime());
  if (durationUnit === 'months') {
    targetDate.setMonth(targetDate.getMonth() + durationValue);
  } else if (durationUnit === 'weeks') {
    targetDate.setDate(targetDate.getDate() + durationValue * 7);
  } else {
    targetDate.setDate(targetDate.getDate() + durationValue);
  }
  return targetDate;
}

export class SellerDeductionService {
  constructor() {
    ensureSellerDeductionTables();
  }

  recordAuditLog(params: {
    actionType: string;
    entityType: string;
    entityId?: string | null;
    sellerId?: string | null;
    sellerName?: string | null;
    orderId?: string | null;
    actorId?: string | null;
    actorName?: string | null;
    previousValue?: any;
    newValue?: any;
    reason?: string | null;
  }): DeductionAuditLog {
    ensureSellerDeductionTables();
    const id = `daud_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const createdAt = new Date().toISOString();
    const actorName = params.actorName || 'System';

    sqlite.prepare(`
      INSERT INTO seller_deduction_audit_logs (
        id, action_type, entity_type, entity_id, seller_id, seller_name, order_id,
        actor_id, actor_name, previous_value_json, new_value_json, reason, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      params.actionType,
      params.entityType,
      params.entityId || null,
      params.sellerId || null,
      params.sellerName || null,
      params.orderId || null,
      params.actorId || null,
      actorName,
      params.previousValue !== undefined ? JSON.stringify(params.previousValue) : null,
      params.newValue !== undefined ? JSON.stringify(params.newValue) : null,
      params.reason || null,
      createdAt
    );

    // Also mirror into general platform activity logs if available
    try {
      db.recordActivityLog({
        actor_id: params.actorId || undefined,
        actor_name: actorName,
        category: 'finance',
        action: `deduction:${params.actionType}`,
        details: `${actorName} performed ${params.actionType}${params.sellerName ? ` for ${params.sellerName}` : ''}${params.reason ? ` (${params.reason})` : ''}`,
      });
    } catch {}

    return {
      id,
      action_type: params.actionType,
      entity_type: params.entityType,
      entity_id: params.entityId || null,
      seller_id: params.sellerId || null,
      seller_name: params.sellerName || null,
      order_id: params.orderId || null,
      actor_id: params.actorId || null,
      actor_name: actorName,
      previous_value: params.previousValue ?? null,
      new_value: params.newValue ?? null,
      reason: params.reason || null,
      created_at: createdAt,
    };
  }

  getDeductionAuditLogs(filters?: { sellerId?: string; actionType?: string; limit?: number }): DeductionAuditLog[] {
    ensureSellerDeductionTables();
    let query = 'SELECT * FROM seller_deduction_audit_logs WHERE 1=1';
    const params: any[] = [];
    if (filters?.sellerId) {
      query += ' AND seller_id = ?';
      params.push(filters.sellerId);
    }
    if (filters?.actionType && filters.actionType !== 'all') {
      query += ' AND action_type = ?';
      params.push(filters.actionType);
    }
    query += ' ORDER BY created_at DESC LIMIT ?';
    params.push(Math.min(250, Math.max(1, Number(filters?.limit || 100))));

    const rows = sqlite.prepare(query).all(...params) as any[];
    return rows.map((r) => {
      let prev = null;
      let next = null;
      try {
        if (r.previous_value_json) prev = JSON.parse(r.previous_value_json);
      } catch {}
      try {
        if (r.new_value_json) next = JSON.parse(r.new_value_json);
      } catch {}
      return {
        id: r.id,
        action_type: r.action_type,
        entity_type: r.entity_type,
        entity_id: r.entity_id || null,
        seller_id: r.seller_id || null,
        seller_name: r.seller_name || null,
        order_id: r.order_id || null,
        actor_id: r.actor_id || null,
        actor_name: r.actor_name,
        previous_value: prev,
        new_value: next,
        reason: r.reason || null,
        created_at: r.created_at,
      };
    });
  }

  getSellerAvailableBalance(sellerId: string): {
    availableBalance: number;
    totalEarnings: number;
    withdrawnAmount: number;
    escrowLockedAmount: number;
    pendingWithdrawalsAmount: number;
    totalDeductions: number;
    totalAdjustments: number;
    totalOutstanding: number;
  } {
    ensureSellerDeductionTables();
    const snap = db.computeSellerFinancialSnapshot(sellerId);
    const netRevenue = Number(snap.netRevenue || 0);
    const withdrawnAmount = Number(snap.withdrawnAmount || 0);

    const outRow = sqlite.prepare(`
      SELECT total_outstanding, total_deducted_amount, total_adjusted_amount
      FROM seller_outstanding_balances WHERE seller_id = ?
    `).get(sellerId) as { total_outstanding?: number; total_deducted_amount?: number; total_adjusted_amount?: number } | undefined;

    const totalDeducted = Number(outRow?.total_deducted_amount || 0);
    const totalAdjusted = Number(outRow?.total_adjusted_amount || 0);
    const totalOutstanding = Number(outRow?.total_outstanding || 0);

    const availableBalance = Math.max(
      0,
      Math.round((netRevenue - withdrawnAmount - totalDeducted - totalAdjusted) * 100) / 100
    );

    return {
      availableBalance,
      totalEarnings: netRevenue,
      withdrawnAmount,
      escrowLockedAmount: Number(snap.escrowLockedAmount || 0),
      pendingWithdrawalsAmount: Number(snap.pendingAmount || 0),
      totalDeductions: totalDeducted,
      totalAdjustments: totalAdjusted,
      totalOutstanding,
    };
  }

  getSellerDeductionPreview(sellerId: string, rawAmount: number) {
    ensureSellerDeductionTables();
    const sellerUser = db.findUserById(sellerId);
    if (!sellerUser || sellerUser.role !== 'seller') {
      return { success: false, error: 'Seller account not found.' };
    }
    const amount = Math.round(Number(rawAmount || 0) * 100) / 100;
    const fin = this.getSellerAvailableBalance(sellerId);
    const prevBalance = fin.availableBalance;
    const prevOutstanding = fin.totalOutstanding;

    let deductedFromBalance = 0;
    let outstandingCreated = 0;
    let expectedRemainingBalance = prevBalance;

    if (amount > 0) {
      if (prevBalance >= amount) {
        deductedFromBalance = amount;
        outstandingCreated = 0;
        expectedRemainingBalance = Math.round((prevBalance - amount) * 100) / 100;
      } else if (prevBalance > 0) {
        deductedFromBalance = prevBalance;
        outstandingCreated = Math.round((amount - prevBalance) * 100) / 100;
        expectedRemainingBalance = 0;
      } else {
        deductedFromBalance = 0;
        outstandingCreated = amount;
        expectedRemainingBalance = 0;
      }
    }

    return {
      success: true,
      preview: {
        sellerId: sellerUser.id,
        shopId: sellerUser.shop_id || sellerUser.id,
        sellerName: sellerUser.name || 'Seller',
        businessName: sellerUser.store_name || sellerUser.name || 'Store',
        sellerType: sellerUser.business_type || 'Retailer',
        email: sellerUser.email || '',
        phone: sellerUser.phone || '',
        currentAvailableBalance: prevBalance,
        currentOutstanding: prevOutstanding,
        deductionAmount: amount,
        deductedFromBalance,
        outstandingCreated,
        expectedRemainingBalance,
        expectedTotalOutstanding: Math.round((prevOutstanding + outstandingCreated) * 100) / 100,
        escrowLockedAmount: fin.escrowLockedAmount,
        pendingWithdrawalsAmount: fin.pendingWithdrawalsAmount,
      },
    };
  }

  getOutstandingRecord(sellerId: string): OutstandingBalance {
    ensureSellerDeductionTables();
    const row = sqlite.prepare(`
      SELECT * FROM seller_outstanding_balances WHERE seller_id = ?
    `).get(sellerId) as any;

    if (!row) {
      return {
        seller_id: sellerId,
        total_outstanding: 0,
        total_deductions_count: 0,
        total_deducted_amount: 0,
        total_adjusted_amount: 0,
        updated_at: new Date().toISOString(),
      };
    }

    return {
      seller_id: row.seller_id,
      total_outstanding: Number(row.total_outstanding || 0),
      total_deductions_count: Number(row.total_deductions_count || 0),
      total_deducted_amount: Number(row.total_deducted_amount || 0),
      total_adjusted_amount: Number(row.total_adjusted_amount || 0),
      last_deduction_at: row.last_deduction_at || undefined,
      updated_at: row.updated_at,
    };
  }

  getSellerExemption(sellerId: string): { seller_id: string; is_exempt: boolean; is_held: boolean; reason: string; updated_at?: string } {
    ensureSellerDeductionTables();
    const row = sqlite.prepare('SELECT * FROM seller_deduction_exemptions WHERE seller_id = ?').get(sellerId) as any;
    return {
      seller_id: sellerId,
      is_exempt: Boolean(row?.is_exempt),
      is_held: Boolean(row?.is_held),
      reason: row?.reason || '',
      updated_at: row?.updated_at,
    };
  }

  setSellerExemption(
    sellerId: string,
    opts: { isExempt?: boolean; isHeld?: boolean; reason?: string },
    adminUser: any
  ) {
    ensureSellerDeductionTables();
    const now = new Date().toISOString();
    const prev = this.getSellerExemption(sellerId);
    const isExempt = opts.isExempt !== undefined ? (opts.isExempt ? 1 : 0) : prev.is_exempt ? 1 : 0;
    const isHeld = opts.isHeld !== undefined ? (opts.isHeld ? 1 : 0) : prev.is_held ? 1 : 0;
    const reason = (opts.reason ?? prev.reason ?? '').trim();

    sqlite.prepare(`
      INSERT INTO seller_deduction_exemptions (seller_id, is_exempt, is_held, reason, updated_by, updated_at)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(seller_id) DO UPDATE SET
        is_exempt = excluded.is_exempt,
        is_held = excluded.is_held,
        reason = excluded.reason,
        updated_by = excluded.updated_by,
        updated_at = excluded.updated_at
    `).run(sellerId, isExempt, isHeld, reason, adminUser?.name || 'Admin', now);

    const seller = db.findUserById(sellerId);
    this.recordAuditLog({
      actionType: 'seller_exemption_updated',
      entityType: 'seller',
      entityId: sellerId,
      sellerId,
      sellerName: seller?.store_name || seller?.name || sellerId,
      actorId: adminUser?.id,
      actorName: adminUser?.name || 'Admin',
      previousValue: prev,
      newValue: { is_exempt: Boolean(isExempt), is_held: Boolean(isHeld), reason },
      reason,
    });

    return this.getSellerExemption(sellerId);
  }

  // 1. DEDUCTION DASHBOARD
  getDeductionDashboardStats() {
    ensureSellerDeductionTables();
    const totalDeductionsRow = sqlite.prepare(`
      SELECT
        COALESCE(SUM(total_amount), 0) as total_amount,
        COALESCE(SUM(CASE WHEN deduction_type = 'automatic' THEN total_amount ELSE 0 END), 0) as total_automatic,
        COALESCE(SUM(CASE WHEN deduction_type = 'manual' THEN total_amount ELSE 0 END), 0) as total_manual
      FROM seller_deduction_records
      WHERE status != 'reversed'
    `).get() as any;

    const outstandingRow = sqlite.prepare(`
      SELECT
        COALESCE(SUM(total_outstanding), 0) as total_outstanding,
        COALESCE(SUM(total_adjusted_amount), 0) as total_adjusted,
        COUNT(DISTINCT CASE WHEN total_outstanding > 0 OR total_deductions_count > 0 THEN seller_id END) as total_affected_sellers
      FROM seller_outstanding_balances
    `).get() as any;

    const pendingSchedulesRow = sqlite.prepare(`
      SELECT COUNT(*) as cnt FROM seller_deduction_schedules WHERE status = 'pending'
    `).get() as any;

    return {
      totalDeductionAmount: Number(totalDeductionsRow?.total_amount || 0),
      totalAutomaticDeductions: Number(totalDeductionsRow?.total_automatic || 0),
      totalManualPenalties: Number(totalDeductionsRow?.total_manual || 0),
      totalOutstandingAmount: Number(outstandingRow?.total_outstanding || 0),
      totalAdjustedAmount: Number(outstandingRow?.total_adjusted || 0),
      totalAffectedSellers: Number(outstandingRow?.total_affected_sellers || 0),
      pendingScheduledCount: Number(pendingSchedulesRow?.cnt || 0),
    };
  }

  getRecentDeductionTransactions(filters?: {
    dateFrom?: string;
    dateTo?: string;
    sellerId?: string;
    deductionType?: string;
    status?: string;
    search?: string;
    limit?: number;
  }) {
    ensureSellerDeductionTables();
    let query = 'SELECT * FROM seller_deduction_records WHERE 1=1';
    const params: any[] = [];

    if (filters?.sellerId) {
      query += ' AND (seller_id = ? OR seller_shop_id = ? OR seller_name LIKE ? OR seller_store_name LIKE ?)';
      params.push(filters.sellerId, filters.sellerId, `%${filters.sellerId}%`, `%${filters.sellerId}%`);
    }
    if (filters?.search && filters.search.trim()) {
      const term = `%${filters.search.trim()}%`;
      query += ` AND (
        transaction_id LIKE ? OR invoice_number LIKE ? OR seller_id LIKE ? OR
        seller_shop_id LIKE ? OR seller_name LIKE ? OR seller_store_name LIKE ? OR
        related_order_id LIKE ? OR reason LIKE ?
      )`;
      params.push(term, term, term, term, term, term, term, term);
    }
    if (filters?.deductionType && filters.deductionType !== 'all') {
      query += ' AND deduction_type = ?';
      params.push(filters.deductionType);
    }
    if (filters?.status && filters.status !== 'all') {
      query += ' AND status = ?';
      params.push(filters.status);
    }
    if (filters?.dateFrom) {
      query += ' AND created_at >= ?';
      params.push(filters.dateFrom);
    }
    if (filters?.dateTo) {
      const endDate = filters.dateTo.length === 10 ? `${filters.dateTo}T23:59:59.999Z` : filters.dateTo;
      query += ' AND created_at <= ?';
      params.push(endDate);
    }

    query += ' ORDER BY created_at DESC LIMIT ?';
    params.push(Math.min(500, Math.max(1, Number(filters?.limit || 100))));

    const rows = sqlite.prepare(query).all(...params) as any[];
    return rows.map((r) => ({
      ...r,
      total_amount: Number(r.total_amount),
      deducted_from_balance: Number(r.deducted_from_balance),
      outstanding_amount_created: Number(r.outstanding_amount_created),
      adjusted_amount_applied: Number(r.adjusted_amount_applied || 0),
      previous_balance: Number(r.previous_balance),
      new_balance: Number(r.new_balance),
      seller_shop_id: r.seller_shop_id || r.seller_id,
      deduction_date: r.deduction_date || r.created_at,
    }));
  }

  // 2. AUTOMATIC DEDUCTION SETTINGS
  getAutomaticDeductionSettings(): AutomaticDeductionSetting[] {
    ensureSellerDeductionTables();
    const rows = sqlite.prepare('SELECT * FROM seller_deduction_settings ORDER BY created_at DESC').all() as any[];
    return rows.map((r) => ({
      ...r,
      is_active: Boolean(r.is_active),
      cancel_on_completed: Boolean(r.cancel_on_completed),
      amount: Number(r.amount),
      duration_value: Number(r.duration_value),
    }));
  }

  saveAutomaticDeductionSetting(
    data: {
      id?: string;
      name: string;
      trigger_type?: string;
      duration_value: number;
      duration_unit: 'days' | 'weeks' | 'months';
      amount: number;
      reason: string;
      is_active?: boolean;
      cancel_on_completed?: boolean;
      updateExistingSchedules?: boolean;
    },
    adminUser: any
  ): AutomaticDeductionSetting {
    ensureSellerDeductionTables();
    const name = String(data.name || '').trim();
    const reason = String(data.reason || '').trim();
    const amount = Math.round(Number(data.amount || 0) * 100) / 100;
    const durationValue = Math.floor(Number(data.duration_value || 0));
    const durationUnit = (['days', 'weeks', 'months'].includes(String(data.duration_unit))
      ? data.duration_unit
      : 'days') as 'days' | 'weeks' | 'months';

    if (!name) throw new Error('Setting name is required.');
    if (!reason) throw new Error('Deduction reason is required.');
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('Fixed deduction amount must be greater than zero.');
    if (!Number.isFinite(durationValue) || durationValue <= 0) throw new Error('Time duration must be at least 1.');

    const now = new Date().toISOString();
    const isUpdate = Boolean(data.id);
    const existing = data.id
      ? (sqlite.prepare('SELECT * FROM seller_deduction_settings WHERE id = ?').get(data.id) as any)
      : null;

    const id = data.id || `set_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const adminName = adminUser?.name || 'Super Admin';
    const isActive = isUpdate && existing ? (data.is_active !== undefined ? (data.is_active ? 1 : 0) : Number(existing.is_active)) : 1;
    const cancelOnCompleted = 0;
    const triggerType = 'order_confirmed';

    sqlite.prepare(`
      INSERT INTO seller_deduction_settings (
        id, name, trigger_type, duration_value, duration_unit, amount, reason, is_active, cancel_on_completed, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        trigger_type = excluded.trigger_type,
        duration_value = excluded.duration_value,
        duration_unit = excluded.duration_unit,
        amount = excluded.amount,
        reason = excluded.reason,
        is_active = excluded.is_active,
        cancel_on_completed = excluded.cancel_on_completed,
        updated_at = excluded.updated_at
    `).run(id, name, triggerType, durationValue, durationUnit, amount, reason, isActive, cancelOnCompleted, adminName, existing?.created_at || now, now);

    // By default, modifying a rule NEVER changes existing pending schedules unless admin explicitly opts in
    let updatedSchedulesCount = 0;
    if (existing && data.updateExistingSchedules === true) {
      const pendingRows = sqlite
        .prepare("SELECT * FROM seller_deduction_schedules WHERE setting_id = ? AND status = 'pending'")
        .all(id) as any[];
      for (const sch of pendingRows) {
        const base = new Date(sch.trigger_time);
        const newTarget = computeTargetExecutionDate(base, durationValue, durationUnit).toISOString();
        sqlite.prepare(`
          UPDATE seller_deduction_schedules
          SET setting_name = ?, amount = ?, reason = ?, scheduled_execution_time = ?, updated_at = ?
          WHERE id = ?
        `).run(name, amount, reason, newTarget, now, sch.id);
        updatedSchedulesCount++;
      }
    }

    const saved: AutomaticDeductionSetting = {
      id,
      name,
      trigger_type: triggerType,
      duration_value: durationValue,
      duration_unit: durationUnit,
      amount,
      reason,
      is_active: Boolean(isActive),
      cancel_on_completed: Boolean(cancelOnCompleted),
      created_by: existing?.created_by || adminName,
      created_at: existing?.created_at || now,
      updated_at: now,
    };

    this.recordAuditLog({
      actionType: isUpdate && existing ? 'setting_updated' : 'setting_created',
      entityType: 'automatic_setting',
      entityId: id,
      actorId: adminUser?.id,
      actorName: adminName,
      previousValue: existing || null,
      newValue: { ...saved, updatedSchedulesCount },
      reason: updatedSchedulesCount > 0 ? `Updated setting and synced ${updatedSchedulesCount} pending schedules` : reason,
    });

    return saved;
  }

  toggleAutomaticDeductionSetting(id: string, isActive: boolean, adminUser?: any) {
    ensureSellerDeductionTables();
    const existing = sqlite.prepare('SELECT * FROM seller_deduction_settings WHERE id = ?').get(id) as any;
    if (!existing) throw new Error('Automatic deduction setting not found.');
    const now = new Date().toISOString();
    sqlite.prepare('UPDATE seller_deduction_settings SET is_active = ?, updated_at = ? WHERE id = ?')
      .run(isActive ? 1 : 0, now, id);

    this.recordAuditLog({
      actionType: 'setting_toggled',
      entityType: 'automatic_setting',
      entityId: id,
      actorId: adminUser?.id,
      actorName: adminUser?.name || 'Admin',
      previousValue: { is_active: Boolean(existing.is_active) },
      newValue: { is_active: Boolean(isActive) },
      reason: isActive ? `Enabled setting "${existing.name}"` : `Disabled setting "${existing.name}"`,
    });
  }

  // Soft-disable preferred in financial systems, though explicit deletion allowed only if never executed
  deleteAutomaticDeductionSetting(id: string, adminUser?: any): { deleted: boolean; disabledInstead?: boolean } {
    ensureSellerDeductionTables();
    const existing = sqlite.prepare('SELECT * FROM seller_deduction_settings WHERE id = ?').get(id) as any;
    if (!existing) return { deleted: false };

    const used = sqlite.prepare('SELECT count(*) as cnt FROM seller_deduction_records WHERE setting_id = ?').get(id) as { cnt: number };
    if (used && used.cnt > 0) {
      // Preserve audit integrity by disabling rather than hard-deleting a rule tied to financial ledgers
      this.toggleAutomaticDeductionSetting(id, false, adminUser);
      return { deleted: false, disabledInstead: true };
    }

    sqlite.prepare("UPDATE seller_deduction_schedules SET status = 'cancelled', cancellation_reason = 'Rule deleted by admin', updated_at = ? WHERE setting_id = ? AND status = 'pending'")
      .run(new Date().toISOString(), id);
    sqlite.prepare('DELETE FROM seller_deduction_settings WHERE id = ?').run(id);

    this.recordAuditLog({
      actionType: 'setting_deleted',
      entityType: 'automatic_setting',
      entityId: id,
      actorId: adminUser?.id,
      actorName: adminUser?.name || 'Admin',
      previousValue: existing,
      newValue: null,
      reason: `Deleted unused rule "${existing.name}"`,
    });

    return { deleted: true };
  }

  getDeductionSchedules(filters?: { status?: string; sellerId?: string; limit?: number }): DeductionSchedule[] {
    ensureSellerDeductionTables();
    let query = 'SELECT * FROM seller_deduction_schedules WHERE 1=1';
    const params: any[] = [];
    if (filters?.status && filters.status !== 'all') {
      query += ' AND status = ?';
      params.push(filters.status);
    }
    if (filters?.sellerId) {
      query += ' AND seller_id = ?';
      params.push(filters.sellerId);
    }
    query += ' ORDER BY scheduled_execution_time ASC LIMIT ?';
    params.push(Math.min(500, Math.max(1, Number(filters?.limit || 100))));

    const rows = sqlite.prepare(query).all(...params) as any[];
    return rows.map((r) => ({
      ...r,
      amount: Number(r.amount),
      is_held: Boolean(r.is_held),
      retry_count: Number(r.retry_count || 0),
      max_retries: Number(r.max_retries || 3),
    }));
  }

  setScheduleHoldState(scheduleId: string, isHeld: boolean, reason: string, adminUser: any) {
    ensureSellerDeductionTables();
    const sch = sqlite.prepare('SELECT * FROM seller_deduction_schedules WHERE id = ?').get(scheduleId) as any;
    if (!sch) throw new Error('Schedule not found.');
    const now = new Date().toISOString();
    sqlite.prepare('UPDATE seller_deduction_schedules SET is_held = ?, hold_reason = ?, updated_at = ? WHERE id = ?')
      .run(isHeld ? 1 : 0, isHeld ? reason || 'Held by admin' : null, now, scheduleId);

    this.recordAuditLog({
      actionType: 'schedule_held',
      entityType: 'deduction_schedule',
      entityId: scheduleId,
      sellerId: sch.seller_id,
      sellerName: sch.seller_name,
      orderId: sch.order_id,
      actorId: adminUser?.id,
      actorName: adminUser?.name || 'Admin',
      previousValue: { is_held: Boolean(sch.is_held) },
      newValue: { is_held: isHeld },
      reason: reason || (isHeld ? 'Hold placed' : 'Hold released'),
    });
  }

  // Permanent exemption helper: ONLY Shipped (including subsequent post-ship statuses via shipped_at)
  // and Cancelled / Rejected / Returned / RTO are exempt from automatic deduction.
  private checkOrderExemption(order: any): { exempt: boolean; reason?: string } {
    if (!order) return { exempt: true, reason: 'Order not found' };
    const st = String(order.status || '').toLowerCase();
    if (st === 'cancelled' || st === 'rejected' || st === 'returned' || st === 'rto') {
      return { exempt: true, reason: `Order status changed to ${st}` };
    }
    if (st === 'shipped' || Boolean(order.status_history?.shipped_at)) {
      return { exempt: true, reason: 'Order shipped before due date' };
    }
    return { exempt: false };
  }

  // 3. AUTOMATIC DEDUCTION WORKFLOW TRIGGER & QUEUE
  scheduleAutomaticDeductionsForConfirmedOrder(orderId: string) {
    ensureSellerDeductionTables();
    const order = db.findOrderById(orderId);
    if (!order) return;

    const st = String(order.status || '').toLowerCase();
    if (st !== 'confirmed') return;
    if (this.checkOrderExemption(order).exempt) return;

    // Resolve all unique seller IDs participating in this order
    const sellerIdsSet = new Set<string>();
    if ((order as any).seller_id) {
      sellerIdsSet.add(String((order as any).seller_id));
    }
    if (Array.isArray(order.items)) {
      for (const item of order.items) {
        if (item.seller_id) sellerIdsSet.add(String(item.seller_id));
      }
    }
    if (sellerIdsSet.size === 0) return;

    const activeSettings = this.getAutomaticDeductionSettings().filter((s) => s.is_active);
    if (activeSettings.length === 0) return;

    // Strictly start timer from Order Confirmed timestamp (never order.created_at)
    const now = new Date();
    const confirmedIso = order.status_history?.confirmed_at || now.toISOString();
    const confirmedDate = Number.isFinite(Date.parse(confirmedIso)) ? new Date(confirmedIso) : now;
    const confirmedTimestamp = confirmedDate.toISOString();
    if (!order.status_history?.confirmed_at) {
      db.updateOrder(order.id, {
        status_history: {
          ...(order.status_history || {}),
          confirmed_at: confirmedTimestamp,
        },
      });
    }
    const nowIso = now.toISOString();

    for (const sellerId of sellerIdsSet) {
      const sellerUser = db.findUserById(sellerId);
      if (!sellerUser) continue;

      const exemption = this.getSellerExemption(sellerId);
      if (exemption.is_exempt) continue;

      const sellerName = sellerUser.store_name || sellerUser.name || 'Seller';

      for (const setting of activeSettings) {
        if (setting.trigger_type !== 'order_confirmed') continue;
        if (Number(setting.amount) <= 0) continue;

        const targetDate = computeTargetExecutionDate(confirmedDate, setting.duration_value, setting.duration_unit);
        const scheduleId = `sch_${order.id}_${setting.id}`;
        try {
          const info = sqlite.prepare(`
            INSERT INTO seller_deduction_schedules (
              id, setting_id, setting_name, order_id, seller_id, seller_name, amount, reason,
              trigger_time, scheduled_execution_time, status, is_held, retry_count, max_retries, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, 0, 3, ?, ?)
            ON CONFLICT(setting_id, order_id) DO NOTHING
          `).run(
            scheduleId,
            setting.id,
            setting.name,
            order.id,
            sellerId,
            sellerName,
            setting.amount,
            setting.reason,
            confirmedTimestamp,
            targetDate.toISOString(),
            nowIso,
            nowIso
          );

          if (info.changes > 0) {
            this.recordAuditLog({
              actionType: 'schedule_created',
              entityType: 'deduction_schedule',
              entityId: scheduleId,
              sellerId,
              sellerName,
              orderId: order.id,
              actorId: 'sys_auto',
              actorName: 'System Automation',
              newValue: {
                settingId: setting.id,
                settingName: setting.name,
                amount: setting.amount,
                confirmedAt: confirmedTimestamp,
                scheduledExecutionTime: targetDate.toISOString(),
              },
              reason: `Scheduled automatic rule "${setting.name}" upon order confirmation`,
            });
          }
        } catch (err) {
          console.warn('Schedule insertion note:', err);
        }
      }
    }
  }

  cancelScheduledDeductionsForOrder(orderId: string, reason = 'Order cancelled') {
    ensureSellerDeductionTables();
    const now = new Date().toISOString();
    const pending = sqlite
      .prepare("SELECT * FROM seller_deduction_schedules WHERE order_id = ? AND status = 'pending'")
      .all(orderId) as any[];

    if (pending.length === 0) return;

    sqlite.prepare(`
      UPDATE seller_deduction_schedules
      SET status = 'cancelled', cancellation_reason = ?, last_reverified_at = ?, updated_at = ?
      WHERE order_id = ? AND status = 'pending'
    `).run(reason, now, now, orderId);

    for (const sch of pending) {
      this.recordAuditLog({
        actionType: 'schedule_cancelled',
        entityType: 'deduction_schedule',
        entityId: sch.id,
        sellerId: sch.seller_id,
        sellerName: sch.seller_name,
        orderId,
        actorId: 'sys_auto',
        actorName: 'System Automation',
        previousValue: { status: 'pending' },
        newValue: { status: 'cancelled' },
        reason,
      });
    }
  }

  reverifyScheduledDeductionsForOrder(orderId: string, newStatus: string) {
    ensureSellerDeductionTables();
    const now = new Date().toISOString();
    const s = String(newStatus || '').toLowerCase();
    const order = db.findOrderById(orderId);

    if (s === 'cancelled' || s === 'returned' || s === 'rto' || s === 'rejected') {
      this.cancelScheduledDeductionsForOrder(orderId, `Order status changed to ${s}`);
      return;
    }

    if (s === 'shipped' || Boolean(order?.status_history?.shipped_at)) {
      this.cancelScheduledDeductionsForOrder(orderId, 'Order shipped before due date');
      return;
    }

    const pending = sqlite
      .prepare("SELECT * FROM seller_deduction_schedules WHERE order_id = ? AND status = 'pending'")
      .all(orderId) as any[];
    if (pending.length === 0) return;

    // Non-shipped statuses (including Ready for Shipment, Packing, or Delivered/Completed without Shipped)
    // do NOT cancel or exempt the schedule.
    for (const sch of pending) {
      sqlite.prepare(`
        UPDATE seller_deduction_schedules
        SET last_reverified_at = ?, updated_at = ?
        WHERE id = ?
      `).run(now, now, sch.id);
    }
  }

  // 15-Minute Background Job Processor (with strict idempotency, conflict/exemption verification, and retry safety)
  processScheduledDeductionQueue(): { processed: number; executed: number; skipped: number; held: number; failed: number } {
    ensureSellerDeductionTables();
    const nowIso = new Date().toISOString();

    const dueSchedules = sqlite.prepare(`
      SELECT * FROM seller_deduction_schedules
      WHERE (status = 'pending' OR (status = 'failed' AND COALESCE(retry_count, 0) < COALESCE(max_retries, 3)))
        AND scheduled_execution_time <= ?
      ORDER BY scheduled_execution_time ASC
      LIMIT 100
    `).all(nowIso) as any[];

    let executed = 0;
    let skipped = 0;
    let held = 0;
    let failed = 0;

    for (const sch of dueSchedules) {
      // 1. Check schedule hold flag
      if (Boolean(sch.is_held)) {
        held++;
        continue;
      }

      // 2. Check seller existence and exemptions/holds
      const sellerUser = db.findUserById(sch.seller_id);
      if (!sellerUser || sellerUser.role !== 'seller') {
        sqlite.prepare(
          "UPDATE seller_deduction_schedules SET status = 'cancelled', cancellation_reason = 'Seller account not found or inactive', last_reverified_at = ?, updated_at = ? WHERE id = ?"
        ).run(nowIso, nowIso, sch.id);
        skipped++;
        continue;
      }

      const exemption = this.getSellerExemption(sch.seller_id);
      if (exemption.is_exempt) {
        sqlite.prepare(
          "UPDATE seller_deduction_schedules SET status = 'cancelled', cancellation_reason = ?, last_reverified_at = ?, updated_at = ? WHERE id = ?"
        ).run(exemption.reason || 'Seller exempted from automatic deductions', nowIso, nowIso, sch.id);
        skipped++;
        continue;
      }
      if (exemption.is_held) {
        held++;
        continue;
      }

      // 3. Verify rule status & conflict rules
      const settingRow = sqlite.prepare('SELECT * FROM seller_deduction_settings WHERE id = ?').get(sch.setting_id) as any;
      if (!settingRow || !Boolean(settingRow.is_active)) {
        sqlite.prepare(
          "UPDATE seller_deduction_schedules SET status = 'cancelled', cancellation_reason = 'Automatic deduction setting disabled', last_reverified_at = ?, updated_at = ? WHERE id = ?"
        ).run(nowIso, nowIso, sch.id);
        skipped++;
        continue;
      }

      // 4. Re-verify live Order status & permanent Shipped exemption at exact due time
      const order = db.findOrderById(sch.order_id);
      const exemptionCheck = this.checkOrderExemption(order);
      if (exemptionCheck.exempt) {
        const cancelMsg = exemptionCheck.reason || 'Order exempt from automatic deduction';
        sqlite.prepare(
          "UPDATE seller_deduction_schedules SET status = 'cancelled', cancellation_reason = ?, last_reverified_at = ?, updated_at = ? WHERE id = ?"
        ).run(cancelMsg, nowIso, nowIso, sch.id);
        this.recordAuditLog({
          actionType: 'schedule_cancelled',
          entityType: 'deduction_schedule',
          entityId: sch.id,
          sellerId: sch.seller_id,
          sellerName: sch.seller_name,
          orderId: sch.order_id,
          actorId: 'sys_auto',
          actorName: 'System Automation',
          previousValue: { status: sch.status },
          newValue: { status: 'cancelled' },
          reason: cancelMsg,
        });
        skipped++;
        continue;
      }

      // 5. Idempotency / duplicate check for this order + setting
      const existingRecord = sqlite.prepare(`
        SELECT id FROM seller_deduction_records
        WHERE related_order_id = ? AND setting_id = ? AND status != 'reversed'
      `).get(sch.order_id, sch.setting_id) as { id?: string } | undefined;

      if (existingRecord?.id) {
        sqlite.prepare(
          "UPDATE seller_deduction_schedules SET status = 'executed', executed_deduction_id = ?, last_reverified_at = ?, updated_at = ? WHERE id = ?"
        ).run(existingRecord.id, nowIso, nowIso, sch.id);
        skipped++;
        continue;
      }

      // 6. Atomically execute deduction with deterministic idempotency key
      const autoIdempotencyKey = `auto:${sch.order_id}:${sch.setting_id}`;
      try {
        const result = this.executeDeductionAtomic({
          sellerId: sch.seller_id,
          amount: Number(sch.amount),
          deductionType: 'automatic',
          settingId: sch.setting_id,
          settingName: sch.setting_name,
          category: 'Automatic Policy',
          reason: sch.reason,
          description: `Automatic penalty triggered by setting "${sch.setting_name}" for order #${sch.order_id}`,
          relatedOrderId: sch.order_id,
          idempotencyKey: autoIdempotencyKey,
          createdByUser: { id: 'sys_auto', name: 'System Automation' },
        });

        if (result.success && result.deduction) {
          sqlite.prepare(`
            UPDATE seller_deduction_schedules
            SET status = 'executed', executed_deduction_id = ?, last_reverified_at = ?, last_error = NULL, updated_at = ?
            WHERE id = ?
          `).run(result.deduction.id, nowIso, nowIso, sch.id);
          executed++;
        } else {
          const nextRetries = Number(sch.retry_count || 0) + 1;
          sqlite.prepare(`
            UPDATE seller_deduction_schedules
            SET status = 'failed', retry_count = ?, last_error = ?, last_reverified_at = ?, updated_at = ?
            WHERE id = ?
          `).run(nextRetries, result.error || 'Execution failed', nowIso, nowIso, sch.id);
          failed++;
        }
      } catch (err: any) {
        const nextRetries = Number(sch.retry_count || 0) + 1;
        sqlite.prepare(`
          UPDATE seller_deduction_schedules
          SET status = 'failed', retry_count = ?, last_error = ?, last_reverified_at = ?, updated_at = ?
          WHERE id = ?
        `).run(nextRetries, err?.message || 'Exception during execution', nowIso, nowIso, sch.id);
        failed++;
      }
    }

    return { processed: dueSchedules.length, executed, skipped, held, failed };
  }

  // 4. MANUAL PENALTY DEDUCTION & ATOMIC EXECUTION
  executeDeductionAtomic(params: {
    sellerId: string;
    amount: number;
    deductionType: 'automatic' | 'manual';
    settingId?: string;
    settingName?: string;
    category: string;
    reason: string;
    description?: string;
    referenceDoc?: string;
    relatedOrderId?: string;
    deductionDate?: string;
    idempotencyKey?: string;
    createdByUser: { id: string; name: string };
  }): { success: boolean; error?: string; duplicatePrevented?: boolean; deduction?: DeductionRecord; invoice?: DeductionInvoice } {
    ensureSellerDeductionTables();
    const amount = Math.round(Number(params.amount) * 100) / 100;
    if (!Number.isFinite(amount) || amount <= 0) {
      return { success: false, error: 'Deduction amount must be a positive number greater than ৳0.' };
    }
    if (!params.reason || !params.reason.trim()) {
      return { success: false, error: 'Deduction reason is mandatory.' };
    }

    const sellerUser = db.findUserById(params.sellerId);
    if (!sellerUser || sellerUser.role !== 'seller') {
      return { success: false, error: 'Seller account not found.' };
    }

    const cleanIdempotencyKey = params.idempotencyKey?.trim() || null;

    // Pre-check idempotency for manual/automatic retries
    if (cleanIdempotencyKey) {
      const existingByKey = sqlite
        .prepare('SELECT * FROM seller_deduction_records WHERE idempotency_key = ?')
        .get(cleanIdempotencyKey) as any;
      if (existingByKey) {
        const inv = this.getDeductionInvoiceById(existingByKey.invoice_number);
        return {
          success: true,
          duplicatePrevented: true,
          deduction: this.mapRecordRow(existingByKey),
          invoice: inv || undefined,
        };
      }
    }

    const now = new Date().toISOString();
    const effectiveDate = params.deductionDate ? new Date(params.deductionDate).toISOString() : now;
    const transactionId = generateCode('TXN-DED');
    const invoiceNumber = generateCode('INV-DED');
    const deductionId = `ded_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const sellerShopId = sellerUser.shop_id || sellerUser.id;
    const sellerStoreName = sellerUser.store_name || sellerUser.name || 'Store';

    let deductedFromBalance = 0;
    let outstandingCreated = 0;
    let prevBalance = 0;
    let newBalance = 0;
    let status: 'completed' | 'partially_deducted' | 'outstanding_only' = 'completed';
    let invoicePayload: any = null;

    // Atomic SQLite Transaction with BEGIN IMMEDIATE (serializes concurrent deductions!)
    try {
      sqlite.exec('BEGIN IMMEDIATE;');

      // Re-check automatic order+setting uniqueness inside lock
      if (params.deductionType === 'automatic' && params.settingId && params.relatedOrderId) {
        const dupAuto = sqlite.prepare(`
          SELECT id, invoice_number FROM seller_deduction_records
          WHERE related_order_id = ? AND setting_id = ? AND deduction_type = 'automatic' AND status != 'reversed'
        `).get(params.relatedOrderId, params.settingId) as any;
        if (dupAuto) {
          sqlite.exec('ROLLBACK;');
          return { success: false, error: 'Automatic deduction already executed for this order and rule.' };
        }
      }

      // Read live balance inside BEGIN IMMEDIATE lock so concurrent requests never overdraw
      const currentFinancials = this.getSellerAvailableBalance(params.sellerId);
      prevBalance = currentFinancials.availableBalance;

      if (prevBalance >= amount) {
        deductedFromBalance = amount;
        outstandingCreated = 0;
        newBalance = Math.round((prevBalance - amount) * 100) / 100;
        status = 'completed';
      } else if (prevBalance > 0) {
        deductedFromBalance = prevBalance;
        outstandingCreated = Math.round((amount - prevBalance) * 100) / 100;
        newBalance = 0;
        status = 'partially_deducted';
      } else {
        deductedFromBalance = 0;
        outstandingCreated = amount;
        newBalance = 0;
        status = 'outstanding_only';
      }

      // 1. Insert Deduction Record
      sqlite.prepare(`
        INSERT INTO seller_deduction_records (
          id, transaction_id, idempotency_key, seller_id, seller_shop_id, seller_name, seller_store_name, seller_type,
          seller_phone, seller_email, deduction_type, setting_id, setting_name,
          related_order_id, category, total_amount, deducted_from_balance,
          outstanding_amount_created, adjusted_amount_applied, previous_balance, new_balance, reason,
          description, reference_doc, deduction_date, status, invoice_number, created_by_user_id,
          created_by_name, created_at, updated_at
        ) VALUES (
          ?, ?, ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, 0, ?, ?, ?,
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?
        )
      `).run(
        deductionId,
        transactionId,
        cleanIdempotencyKey,
        sellerUser.id,
        sellerShopId,
        sellerUser.name || 'Seller',
        sellerStoreName,
        sellerUser.business_type || 'Retailer',
        sellerUser.phone || '',
        sellerUser.email || '',
        params.deductionType,
        params.settingId || null,
        params.settingName || null,
        params.relatedOrderId?.trim() || null,
        params.category,
        amount,
        deductedFromBalance,
        outstandingCreated,
        prevBalance,
        newBalance,
        params.reason.trim(),
        params.description?.trim() || null,
        params.referenceDoc?.trim() || null,
        effectiveDate,
        status,
        invoiceNumber,
        params.createdByUser.id,
        params.createdByUser.name,
        now,
        now
      );

      // 2. Update Seller Outstanding Ledger
      const currentOutstanding = this.getOutstandingRecord(params.sellerId);
      const newTotalOutstanding = Math.round((currentOutstanding.total_outstanding + outstandingCreated) * 100) / 100;
      const newTotalDeducted = Math.round((currentOutstanding.total_deducted_amount + deductedFromBalance) * 100) / 100;
      const newDeductionsCount = currentOutstanding.total_deductions_count + 1;

      sqlite.prepare(`
        INSERT INTO seller_outstanding_balances (
          seller_id, total_outstanding, total_deductions_count, total_deducted_amount, total_adjusted_amount, last_deduction_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(seller_id) DO UPDATE SET
          total_outstanding = excluded.total_outstanding,
          total_deductions_count = excluded.total_deductions_count,
          total_deducted_amount = excluded.total_deducted_amount,
          last_deduction_at = excluded.last_deduction_at,
          updated_at = excluded.updated_at
      `).run(
        sellerUser.id,
        newTotalOutstanding,
        newDeductionsCount,
        newTotalDeducted,
        currentOutstanding.total_adjusted_amount,
        now,
        now
      );

      // 3. Generate Official Invoice (exactly 1 invoice per successful deduction)
      const invoiceId = `inv_${deductionId}`;
      invoicePayload = {
        invoiceNumber,
        transactionId,
        seller: {
          id: sellerUser.id,
          shopId: sellerShopId,
          name: sellerUser.name,
          storeName: sellerStoreName,
          type: sellerUser.business_type || 'Retailer',
          email: sellerUser.email,
          phone: sellerUser.phone,
        },
        deductionType: params.deductionType,
        settingName: params.settingName || (params.deductionType === 'manual' ? params.category : 'Automatic Policy'),
        category: params.category,
        totalAmount: amount,
        deductedFromBalance,
        outstandingCreated,
        previousBalance: prevBalance,
        newBalance,
        remainingOutstandingAfter: newTotalOutstanding,
        reason: params.reason.trim(),
        description: params.description?.trim() || null,
        referenceDoc: params.referenceDoc?.trim() || null,
        relatedOrderId: params.relatedOrderId?.trim() || null,
        deductionDate: effectiveDate,
        invoiceStatus: status,
        createdBy: params.createdByUser.name,
        createdAt: now,
      };

      sqlite.prepare(`
        INSERT INTO seller_deduction_invoices (
          id, invoice_number, deduction_id, seller_id, seller_name, invoice_type, amount, details_json, created_at
        ) VALUES (?, ?, ?, ?, ?, 'deduction', ?, ?, ?)
      `).run(
        invoiceId,
        invoiceNumber,
        deductionId,
        sellerUser.id,
        sellerUser.name || 'Seller',
        amount,
        JSON.stringify(invoicePayload),
        now
      );

      sqlite.exec('COMMIT;');

      // 4. Record immutable audit log
      this.recordAuditLog({
        actionType: params.deductionType === 'automatic' ? 'automatic_deduction_executed' : 'manual_penalty_executed',
        entityType: 'deduction_record',
        entityId: deductionId,
        sellerId: sellerUser.id,
        sellerName: sellerStoreName,
        orderId: params.relatedOrderId || null,
        actorId: params.createdByUser.id,
        actorName: params.createdByUser.name,
        previousValue: { availableBalance: prevBalance, totalOutstanding: currentOutstanding.total_outstanding },
        newValue: {
          deductionAmount: amount,
          deductedFromBalance,
          outstandingCreated,
          newAvailableBalance: newBalance,
          newTotalOutstanding,
          invoiceNumber,
          transactionId,
        },
        reason: params.reason.trim(),
      });

      // 5. Send Instant In-App Seller Notification
      this.sendSellerDeductionNotification({
        sellerId: sellerUser.id,
        deductionType: params.deductionType,
        amount,
        deductedFromBalance,
        outstandingCreated,
        reason: params.reason.trim(),
        description: params.description,
        transactionId,
        invoiceNumber,
      });

      const deductionRecord: DeductionRecord = {
        id: deductionId,
        transaction_id: transactionId,
        idempotency_key: cleanIdempotencyKey,
        seller_id: sellerUser.id,
        seller_shop_id: sellerShopId,
        seller_name: sellerUser.name,
        seller_store_name: sellerStoreName,
        seller_type: sellerUser.business_type || 'Retailer',
        seller_phone: sellerUser.phone,
        seller_email: sellerUser.email,
        deduction_type: params.deductionType,
        setting_id: params.settingId,
        setting_name: params.settingName,
        related_order_id: params.relatedOrderId || null,
        category: params.category,
        total_amount: amount,
        deducted_from_balance: deductedFromBalance,
        outstanding_amount_created: outstandingCreated,
        adjusted_amount_applied: 0,
        previous_balance: prevBalance,
        new_balance: newBalance,
        reason: params.reason.trim(),
        description: params.description?.trim() || null,
        reference_doc: params.referenceDoc?.trim() || null,
        deduction_date: effectiveDate,
        status,
        invoice_number: invoiceNumber,
        created_by_user_id: params.createdByUser.id,
        created_by_name: params.createdByUser.name,
        created_at: now,
        updated_at: now,
      };

      const invoice: DeductionInvoice = {
        id: invoiceId,
        invoiceNumber,
        deductionId,
        sellerId: sellerUser.id,
        sellerShopId,
        sellerName: sellerUser.name,
        invoiceType: 'deduction',
        amount,
        details: invoicePayload,
        createdAt: now,
      };

      return { success: true, deduction: deductionRecord, invoice };
    } catch (err: any) {
      try {
        sqlite.exec('ROLLBACK;');
      } catch {}
      console.error('Error executing atomic deduction:', err);
      return { success: false, error: err?.message || 'Failed to execute deduction transaction.' };
    }
  }

  // 5. AUTOMATIC & MANUAL OUTSTANDING ADJUSTMENT UPON NEW EARNINGS / CREDITS
  settleOutstandingOnSellerCredit(
    sellerId: string,
    creditAmount: number,
    sourceOrderId?: string,
    opts?: { triggerType?: 'order_earning_credit' | 'manual_settlement'; note?: string; actor?: { id?: string; name?: string } }
  ): {
    adjusted: boolean;
    adjustedAmount: number;
    remainingOutstanding: number;
    adjustmentRecord?: DeductionAdjustment;
  } {
    ensureSellerDeductionTables();
    const credit = Math.round(Number(creditAmount) * 100) / 100;
    if (!Number.isFinite(credit) || credit <= 0) {
      return { adjusted: false, adjustedAmount: 0, remainingOutstanding: this.getOutstandingRecord(sellerId).total_outstanding };
    }

    const triggerType = opts?.triggerType || 'order_earning_credit';

    // Idempotency guard: prevent duplicate adjustment for the same delivered order
    if (triggerType === 'order_earning_credit' && sourceOrderId) {
      const existingAdj = sqlite.prepare(`
        SELECT * FROM seller_deduction_adjustments
        WHERE seller_id = ? AND source_order_id = ? AND trigger_type = 'order_earning_credit'
      `).get(sellerId, sourceOrderId) as any;
      if (existingAdj) {
        return {
          adjusted: false,
          adjustedAmount: 0,
          remainingOutstanding: this.getOutstandingRecord(sellerId).total_outstanding,
        };
      }
    }

    const currentOutstanding = this.getOutstandingRecord(sellerId);
    if (currentOutstanding.total_outstanding <= 0) {
      return { adjusted: false, adjustedAmount: 0, remainingOutstanding: 0 };
    }

    const sellerUser = db.findUserById(sellerId);
    if (!sellerUser) {
      return { adjusted: false, adjustedAmount: 0, remainingOutstanding: currentOutstanding.total_outstanding };
    }

    const settleAmount = Math.min(credit, currentOutstanding.total_outstanding);
    const newOutstanding = Math.max(0, Math.round((currentOutstanding.total_outstanding - settleAmount) * 100) / 100);
    const newTotalAdjusted = Math.round((currentOutstanding.total_adjusted_amount + settleAmount) * 100) / 100;
    const now = new Date().toISOString();

    const adjId = `adj_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`;
    const adjCode = generateCode('ADJ-DED');
    const stmtNumber = generateCode('STMT-ADJ');

    try {
      sqlite.exec('BEGIN IMMEDIATE;');

      // Allocate settlement across open deduction records (FIFO) so per-record reversal remains exact
      const openDeductions = sqlite.prepare(`
        SELECT id, transaction_id, invoice_number, outstanding_amount_created, COALESCE(adjusted_amount_applied, 0) as adjusted_amount_applied
        FROM seller_deduction_records
        WHERE seller_id = ? AND status != 'reversed' AND (outstanding_amount_created - COALESCE(adjusted_amount_applied, 0)) > 0
        ORDER BY created_at ASC
      `).all(sellerId) as any[];

      let remainingToAllocate = settleAmount;
      let primaryDeductionId: string | null = openDeductions[0]?.id || null;
      const linkedDeductions: Array<{ id: string; transactionId: string; invoiceNumber: string; allocated: number }> = [];

      for (const rec of openDeductions) {
        if (remainingToAllocate <= 0) break;
        const openOnRec = Math.max(
          0,
          Math.round((Number(rec.outstanding_amount_created || 0) - Number(rec.adjusted_amount_applied || 0)) * 100) / 100
        );
        if (openOnRec <= 0) continue;
        const alloc = Math.min(remainingToAllocate, openOnRec);
        const nextApplied = Math.round((Number(rec.adjusted_amount_applied || 0) + alloc) * 100) / 100;
        sqlite.prepare(`
          UPDATE seller_deduction_records
          SET adjusted_amount_applied = ?, updated_at = ?
          WHERE id = ?
        `).run(nextApplied, now, rec.id);
        linkedDeductions.push({
          id: rec.id,
          transactionId: rec.transaction_id,
          invoiceNumber: rec.invoice_number,
          allocated: alloc,
        });
        remainingToAllocate = Math.round((remainingToAllocate - alloc) * 100) / 100;
      }

      // 1. Insert Adjustment Ledger Entry
      sqlite.prepare(`
        INSERT INTO seller_deduction_adjustments (
          id, adjustment_code, seller_id, seller_name, deduction_record_id, trigger_type, source_order_id,
          adjusted_amount, previous_outstanding, remaining_outstanding, statement_invoice_number, note, created_by_name, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        adjId,
        adjCode,
        sellerId,
        sellerUser.name || 'Seller',
        primaryDeductionId,
        triggerType,
        sourceOrderId || null,
        settleAmount,
        currentOutstanding.total_outstanding,
        newOutstanding,
        stmtNumber,
        opts?.note?.trim() || null,
        opts?.actor?.name || 'System Automation',
        now
      );

      // 2. Update Outstanding Balances Table
      sqlite.prepare(`
        UPDATE seller_outstanding_balances
        SET total_outstanding = ?, total_adjusted_amount = ?, updated_at = ?
        WHERE seller_id = ?
      `).run(newOutstanding, newTotalAdjusted, now, sellerId);

      // 3. Create Separate Adjustment Statement Invoice linked to original deductions
      const stmtPayload = {
        statementNumber: stmtNumber,
        adjustmentCode: adjCode,
        seller: {
          id: sellerUser.id,
          shopId: sellerUser.shop_id || sellerUser.id,
          name: sellerUser.name,
          storeName: sellerUser.store_name || sellerUser.name,
          type: sellerUser.business_type || 'Retailer',
          email: sellerUser.email,
          phone: sellerUser.phone,
        },
        sellerId,
        sellerName: sellerUser.name,
        triggerType,
        settleAmount,
        previousOutstanding: currentOutstanding.total_outstanding,
        remainingOutstanding: newOutstanding,
        sourceOrderId: sourceOrderId || null,
        linkedDeductions,
        note: opts?.note?.trim() || null,
        createdBy: opts?.actor?.name || 'System Automation',
        createdAt: now,
      };

      sqlite.prepare(`
        INSERT INTO seller_deduction_invoices (
          id, invoice_number, deduction_id, seller_id, seller_name, invoice_type, amount, details_json, created_at
        ) VALUES (?, ?, ?, ?, ?, 'adjustment_statement', ?, ?, ?)
      `).run(
        `inv_${adjId}`,
        stmtNumber,
        adjId,
        sellerId,
        sellerUser.name || 'Seller',
        settleAmount,
        JSON.stringify(stmtPayload),
        now
      );

      sqlite.exec('COMMIT;');

      // Audit Log
      this.recordAuditLog({
        actionType: triggerType === 'manual_settlement' ? 'manual_outstanding_adjustment' : 'outstanding_adjusted',
        entityType: 'deduction_adjustment',
        entityId: adjId,
        sellerId,
        sellerName: sellerUser.store_name || sellerUser.name,
        orderId: sourceOrderId || null,
        actorId: opts?.actor?.id || 'sys_auto',
        actorName: opts?.actor?.name || 'System Automation',
        previousValue: { totalOutstanding: currentOutstanding.total_outstanding },
        newValue: { adjustedAmount: settleAmount, remainingOutstanding: newOutstanding, statementNumber: stmtNumber },
        reason: opts?.note || (sourceOrderId ? `Automatic adjustment from delivered Order #${sourceOrderId}` : 'Outstanding adjustment'),
      });

      // 4. Send Seller Notification for adjustment
      this.sendSellerAdjustmentNotification({
        sellerId,
        settleAmount,
        remainingOutstanding: newOutstanding,
        sourceOrderId,
        adjustmentCode: adjCode,
        statementNumber: stmtNumber,
      });

      const adjustmentRecord: DeductionAdjustment = {
        id: adjId,
        adjustment_code: adjCode,
        seller_id: sellerId,
        seller_name: sellerUser.name,
        deduction_record_id: primaryDeductionId,
        trigger_type: triggerType,
        source_order_id: sourceOrderId,
        adjusted_amount: settleAmount,
        previous_outstanding: currentOutstanding.total_outstanding,
        remaining_outstanding: newOutstanding,
        statement_invoice_number: stmtNumber,
        note: opts?.note || null,
        created_by_name: opts?.actor?.name || 'System Automation',
        created_at: now,
      };

      return {
        adjusted: true,
        adjustedAmount: settleAmount,
        remainingOutstanding: newOutstanding,
        adjustmentRecord,
      };
    } catch (err) {
      try {
        sqlite.exec('ROLLBACK;');
      } catch {}
      console.error('Error settling outstanding deduction:', err);
      return { adjusted: false, adjustedAmount: 0, remainingOutstanding: currentOutstanding.total_outstanding };
    }
  }

  // Triggered when an order transitions to 'delivered' or 'completed'
  onOrderDeliveredSettleOutstanding(orderId: string) {
    ensureSellerDeductionTables();
    const order = db.findOrderById(orderId);
    if (!order) return;

    const sellerIdsSet = new Set<string>();
    if ((order as any).seller_id) sellerIdsSet.add(String((order as any).seller_id));
    if (Array.isArray(order.items)) {
      for (const item of order.items) {
        if (item.seller_id) sellerIdsSet.add(String(item.seller_id));
      }
    }

    for (const sellerId of sellerIdsSet) {
      const snap = db.computeSellerFinancialSnapshot(sellerId);
      const orderItem = snap.recentOrders.find((ro) => ro.orderId === orderId);
      // Settle strictly up to the seller's net earning on this order (after commission & COD fee)
      const orderNetEarning =
        orderItem?.netAmount !== undefined
          ? Number(orderItem.netAmount)
          : orderItem
          ? Number(orderItem.amount)
          : Number(order.total_amount || 0);

      if (orderNetEarning > 0) {
        this.settleOutstandingOnSellerCredit(sellerId, orderNetEarning, order.id);
      }
    }
  }

  // 6. DEDUCTION REVERSAL (Super Admin / Authorized Employee only — NEVER deletes ledger record!)
  reverseDeduction(
    deductionId: string,
    reason: string,
    adminUser: any
  ): {
    success: boolean;
    error?: string;
    reversalInvoiceNumber?: string;
    refundedToBalance?: number;
    reversalInvoice?: any;
  } {
    ensureSellerDeductionTables();
    if (!reason || !reason.trim()) {
      return { success: false, error: 'Reversal reason is mandatory.' };
    }

    const now = new Date().toISOString();
    const adminName = adminUser?.name || 'Super Admin';
    const reversalInvoiceNumber = generateCode('REV-DED');

    try {
      sqlite.exec('BEGIN IMMEDIATE;');

      const rec = sqlite.prepare('SELECT * FROM seller_deduction_records WHERE id = ?').get(deductionId) as any;
      if (!rec) {
        sqlite.exec('ROLLBACK;');
        return { success: false, error: 'Deduction record not found.' };
      }
      if (rec.status === 'reversed') {
        sqlite.exec('ROLLBACK;');
        return { success: false, error: 'This deduction has already been reversed.' };
      }

      // 1. Mark Record Reversed (immutable audit history preserved)
      sqlite.prepare(`
        UPDATE seller_deduction_records
        SET status = 'reversed', reversed_at = ?, reversed_by_name = ?, reversed_reason = ?, updated_at = ?
        WHERE id = ?
      `).run(now, adminName, reason.trim(), now, deductionId);

      // 2. Restore exact balance & outstanding impact
      const currentOutstanding = this.getOutstandingRecord(rec.seller_id);
      const deductedFromBal = Number(rec.deducted_from_balance || 0);
      const adjustedApplied = Number(rec.adjusted_amount_applied || 0);
      const unadjustedOutstanding = Math.max(0, Math.round((Number(rec.outstanding_amount_created || 0) - adjustedApplied) * 100) / 100);

      const newOutstanding = Math.max(0, Math.round((currentOutstanding.total_outstanding - unadjustedOutstanding) * 100) / 100);
      const newDeductedTotal = Math.max(0, Math.round((currentOutstanding.total_deducted_amount - deductedFromBal) * 100) / 100);
      const newAdjustedTotal = Math.max(0, Math.round((currentOutstanding.total_adjusted_amount - adjustedApplied) * 100) / 100);

      sqlite.prepare(`
        UPDATE seller_outstanding_balances
        SET total_outstanding = ?, total_deducted_amount = ?, total_adjusted_amount = ?, updated_at = ?
        WHERE seller_id = ?
      `).run(newOutstanding, newDeductedTotal, newAdjustedTotal, now, rec.seller_id);

      // 3. Create Reversal Credit Invoice linked to original deduction
      const revPayload = {
        invoiceNumber: reversalInvoiceNumber,
        originalInvoiceNumber: rec.invoice_number,
        originalTransactionId: rec.transaction_id,
        seller: {
          id: rec.seller_id,
          shopId: rec.seller_shop_id || rec.seller_id,
          name: rec.seller_name,
          storeName: rec.seller_store_name,
          type: rec.seller_type,
          email: rec.seller_email,
          phone: rec.seller_phone,
        },
        totalReversedAmount: Number(rec.total_amount),
        refundedToBalance: Math.round((deductedFromBal + adjustedApplied) * 100) / 100,
        outstandingWaived: unadjustedOutstanding,
        reason: reason.trim(),
        reversedBy: adminName,
        createdAt: now,
      };

      sqlite.prepare(`
        INSERT INTO seller_deduction_invoices (
          id, invoice_number, deduction_id, seller_id, seller_name, invoice_type, amount, details_json, created_at
        ) VALUES (?, ?, ?, ?, ?, 'reversal', ?, ?, ?)
      `).run(
        `inv_rev_${deductionId}`,
        reversalInvoiceNumber,
        deductionId,
        rec.seller_id,
        rec.seller_name,
        Number(rec.total_amount),
        JSON.stringify(revPayload),
        now
      );

      sqlite.exec('COMMIT;');

      // Audit Log
      this.recordAuditLog({
        actionType: 'deduction_reversed',
        entityType: 'deduction_record',
        entityId: deductionId,
        sellerId: rec.seller_id,
        sellerName: rec.seller_store_name || rec.seller_name,
        orderId: rec.related_order_id || null,
        actorId: adminUser?.id,
        actorName: adminName,
        previousValue: {
          status: rec.status,
          totalOutstanding: currentOutstanding.total_outstanding,
          totalDeducted: currentOutstanding.total_deducted_amount,
        },
        newValue: {
          status: 'reversed',
          totalOutstanding: newOutstanding,
          totalDeducted: newDeductedTotal,
          reversalInvoiceNumber,
        },
        reason: reason.trim(),
      });

      // Notify Seller about reversal
      const seller = db.findUserById(rec.seller_id);
      if (seller) {
        const nextNotifications = [
          {
            id: `notif_${Date.now()}_rev`,
            title: 'Deduction Reversal Notification',
            message: `Deduction ${rec.transaction_id} of ৳${Number(rec.total_amount).toLocaleString()} has been reversed and credited back.\nReason: ${reason.trim()}\nReversal Statement: ${reversalInvoiceNumber}`,
            type: 'info',
            read: false,
            category: 'deduction',
            invoice_number: reversalInvoiceNumber,
            transaction_id: rec.transaction_id,
            target_tab: 'deductions',
            created_at: now,
          } as any,
          ...(Array.isArray(seller.notifications) ? seller.notifications : []),
        ];
        db.updateUser(seller.id, { notifications: nextNotifications });
      }

      return {
        success: true,
        reversalInvoiceNumber,
        refundedToBalance: revPayload.refundedToBalance,
        reversalInvoice: this.getDeductionInvoiceById(reversalInvoiceNumber),
      };
    } catch (err: any) {
      try {
        sqlite.exec('ROLLBACK;');
      } catch {}
      console.error('Error reversing deduction:', err);
      return { success: false, error: err?.message || 'Failed to reverse deduction.' };
    }
  }

  // 7. SELLER DEDUCTION RECORDS DIRECTORY (Filtered strictly to affected sellers only)
  getSellerDeductionRecords(filters?: { search?: string; status?: string; limit?: number }) {
    ensureSellerDeductionTables();
    let query = `
      SELECT o.*, u.name as seller_name, u.store_name, u.business_type, u.phone, u.email, u.shop_id
      FROM seller_outstanding_balances o
      LEFT JOIN users u ON u.id = o.seller_id
      WHERE (o.total_deductions_count > 0 OR o.total_outstanding > 0)
    `;
    const params: any[] = [];

    if (filters?.search && filters.search.trim()) {
      query += ` AND (o.seller_id LIKE ? OR u.shop_id LIKE ? OR u.name LIKE ? OR u.store_name LIKE ? OR u.phone LIKE ? OR u.email LIKE ?)`;
      const term = `%${filters.search.trim()}%`;
      params.push(term, term, term, term, term, term);
    }

    if (filters?.status === 'outstanding') {
      query += ` AND o.total_outstanding > 0`;
    } else if (filters?.status === 'settled') {
      query += ` AND o.total_outstanding <= 0`;
    }

    query += ' ORDER BY o.updated_at DESC LIMIT ?';
    params.push(Math.min(500, Math.max(1, Number(filters?.limit || 100))));

    const rows = sqlite.prepare(query).all(...params) as any[];

    return rows
      .map((r) => {
        const fin = this.getSellerAvailableBalance(r.seller_id);
        const totalNonReversedRow = sqlite.prepare(`
          SELECT COALESCE(SUM(total_amount), 0) as total_gross
          FROM seller_deduction_records
          WHERE seller_id = ? AND status != 'reversed'
        `).get(r.seller_id) as { total_gross?: number } | undefined;
        const totalDeduction = Number(totalNonReversedRow?.total_gross || 0);
        const totalOutstanding = Number(r.total_outstanding || 0);

        // Exclude sellers whose only deductions were reversed and owe ৳0? Wait: keep record if they have historical deductions > 0 or outstanding > 0
        return {
          sellerId: r.seller_id,
          shopId: r.shop_id || r.seller_id,
          sellerName: r.seller_name || 'Seller',
          businessName: r.store_name || r.seller_name || 'Store',
          sellerType: r.business_type || 'Retailer',
          phone: r.phone || '',
          email: r.email || '',
          totalDeduction,
          totalOutstanding,
          totalAdjusted: Number(r.total_adjusted_amount || 0),
          lastDeductionDate: r.last_deduction_at || r.updated_at,
          currentAvailableBalance: fin.availableBalance,
          status: totalOutstanding > 0 ? 'Outstanding Due' : totalDeduction > 0 ? 'Settled' : 'Reversed',
        };
      });
  }

  // Seller Details Drilldown
  getSellerFinancialDetails(sellerId: string) {
    ensureSellerDeductionTables();
    const sellerUser = db.findUserById(sellerId);
    const fin = this.getSellerAvailableBalance(sellerId);
    const outRecord = this.getOutstandingRecord(sellerId);
    const exemption = this.getSellerExemption(sellerId);

    const deductions = sqlite.prepare(`
      SELECT * FROM seller_deduction_records
      WHERE seller_id = ?
      ORDER BY created_at DESC
    `).all(sellerId) as any[];

    const autoTotal = deductions
      .filter((d) => d.deduction_type === 'automatic' && d.status !== 'reversed')
      .reduce((sum, d) => sum + Number(d.total_amount || 0), 0);

    const manualTotal = deductions
      .filter((d) => d.deduction_type === 'manual' && d.status !== 'reversed')
      .reduce((sum, d) => sum + Number(d.total_amount || 0), 0);

    const adjustments = sqlite.prepare(`
      SELECT * FROM seller_deduction_adjustments
      WHERE seller_id = ?
      ORDER BY created_at DESC
    `).all(sellerId) as any[];

    const invoices = this.getDeductionInvoices({ sellerId, limit: 200 });

    return {
      sellerInfo: {
        id: sellerUser?.id || sellerId,
        shopId: sellerUser?.shop_id || sellerId,
        name: sellerUser?.name || 'Seller',
        businessName: sellerUser?.store_name || sellerUser?.name || 'Store',
        type: sellerUser?.business_type || 'Retailer',
        phone: sellerUser?.phone || '',
        email: sellerUser?.email || '',
        status: (sellerUser as any)?.seller_status || 'approved',
      },
      exemption,
      financialSummary: {
        currentAvailableBalance: fin.availableBalance,
        totalEarnings: fin.totalEarnings,
        withdrawnAmount: fin.withdrawnAmount,
        escrowLockedAmount: fin.escrowLockedAmount,
        pendingWithdrawalsAmount: fin.pendingWithdrawalsAmount,
        totalAutomaticDeductions: autoTotal,
        totalManualPenalties: manualTotal,
        totalOutstandingDeduction: outRecord.total_outstanding,
        totalAdjustedAmount: outRecord.total_adjusted_amount,
      },
      deductionsList: deductions.map((d) => this.mapRecordRow(d)),
      adjustmentsList: adjustments.map((a) => ({
        ...a,
        adjusted_amount: Number(a.adjusted_amount),
        previous_outstanding: Number(a.previous_outstanding),
        remaining_outstanding: Number(a.remaining_outstanding),
      })),
      invoices,
    };
  }

  // 8. INVOICE SYSTEM
  getDeductionInvoices(filters?: { search?: string; type?: string; sellerId?: string; limit?: number }): DeductionInvoice[] {
    ensureSellerDeductionTables();
    let query = `
      SELECT i.*, u.shop_id
      FROM seller_deduction_invoices i
      LEFT JOIN users u ON u.id = i.seller_id
      WHERE 1=1
    `;
    const params: any[] = [];

    if (filters?.sellerId) {
      query += ' AND i.seller_id = ?';
      params.push(filters.sellerId);
    }
    if (filters?.type && filters.type !== 'all') {
      query += ' AND i.invoice_type = ?';
      params.push(filters.type);
    }
    if (filters?.search && filters.search.trim()) {
      query += ' AND (i.invoice_number LIKE ? OR i.seller_id LIKE ? OR u.shop_id LIKE ? OR i.seller_name LIKE ?)';
      const t = `%${filters.search.trim()}%`;
      params.push(t, t, t, t);
    }

    query += ' ORDER BY i.created_at DESC LIMIT ?';
    params.push(Math.min(500, Math.max(1, Number(filters?.limit || 100))));

    const rows = sqlite.prepare(query).all(...params) as any[];
    return rows.map((r) => {
      let details: any = {};
      try {
        details = JSON.parse(r.details_json || '{}');
      } catch {}
      return {
        id: r.id,
        invoiceNumber: r.invoice_number,
        deductionId: r.deduction_id,
        sellerId: r.seller_id,
        sellerShopId: r.shop_id || details?.seller?.shopId || r.seller_id,
        sellerName: r.seller_name,
        invoiceType: r.invoice_type,
        amount: Number(r.amount),
        details,
        createdAt: r.created_at,
      };
    });
  }

  getDeductionInvoiceById(invoiceNumOrId: string): DeductionInvoice | null {
    ensureSellerDeductionTables();
    const row = sqlite.prepare(`
      SELECT i.*, u.shop_id
      FROM seller_deduction_invoices i
      LEFT JOIN users u ON u.id = i.seller_id
      WHERE i.invoice_number = ? OR i.id = ? OR i.deduction_id = ?
      LIMIT 1
    `).get(invoiceNumOrId, invoiceNumOrId, invoiceNumOrId) as any;

    if (!row) return null;
    let details: any = {};
    try {
      details = JSON.parse(row.details_json || '{}');
    } catch {}

    return {
      id: row.id,
      invoiceNumber: row.invoice_number,
      deductionId: row.deduction_id,
      sellerId: row.seller_id,
      sellerShopId: row.shop_id || details?.seller?.shopId || row.seller_id,
      sellerName: row.seller_name,
      invoiceType: row.invoice_type,
      amount: Number(row.amount),
      details,
      createdAt: row.created_at,
    };
  }

  private mapRecordRow(r: any): DeductionRecord {
    return {
      ...r,
      total_amount: Number(r.total_amount),
      deducted_from_balance: Number(r.deducted_from_balance),
      outstanding_amount_created: Number(r.outstanding_amount_created),
      adjusted_amount_applied: Number(r.adjusted_amount_applied || 0),
      previous_balance: Number(r.previous_balance),
      new_balance: Number(r.new_balance),
      seller_shop_id: r.seller_shop_id || r.seller_id,
      deduction_date: r.deduction_date || r.created_at,
    };
  }

  // 9. NOTIFICATIONS DISPATCH
  private sendSellerDeductionNotification(data: {
    sellerId: string;
    deductionType: 'automatic' | 'manual';
    amount: number;
    deductedFromBalance: number;
    outstandingCreated: number;
    reason: string;
    description?: string;
    transactionId: string;
    invoiceNumber: string;
  }) {
    const seller = db.findUserById(data.sellerId);
    if (!seller) return;
    if (!Array.isArray(seller.notifications)) seller.notifications = [];

    const now = new Date().toISOString();
    const isAuto = data.deductionType === 'automatic';
    const title = isAuto ? 'Automatic Account Deduction' : 'Account Penalty Deduction';
    const outstandingLine =
      data.outstandingCreated > 0
        ? `\nDeducted from Balance: ৳${data.deductedFromBalance.toLocaleString()} | Outstanding Due: ৳${data.outstandingCreated.toLocaleString()}`
        : '';

    const message = isAuto
      ? `৳${data.amount.toLocaleString()} has been deducted from your Seller Account in accordance with the applicable rules.\n\nDeduction Reason: ${data.reason}${outstandingLine}\nTransaction ID: ${data.transactionId}\nInvoice: ${data.invoiceNumber}`
      : `৳${data.amount.toLocaleString()} has been deducted from your Seller Account as a penalty.\n\nReason: ${data.reason}\nDescription: ${data.description || 'N/A'}${outstandingLine}\nTransaction ID: ${data.transactionId}\nInvoice: ${data.invoiceNumber}`;

    const nextNotifications = [
      {
        id: `notif_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        title,
        message,
        type: 'warning',
        read: false,
        category: 'deduction',
        invoice_number: data.invoiceNumber,
        transaction_id: data.transactionId,
        target_tab: 'deductions',
        created_at: now,
      } as any,
      ...(Array.isArray(seller.notifications) ? seller.notifications : []),
    ];

    db.updateUser(seller.id, { notifications: nextNotifications });
  }

  private sendSellerAdjustmentNotification(data: {
    sellerId: string;
    settleAmount: number;
    remainingOutstanding: number;
    sourceOrderId?: string;
    adjustmentCode: string;
    statementNumber: string;
  }) {
    const seller = db.findUserById(data.sellerId);
    if (!seller) return;

    const now = new Date().toISOString();
    const message = `৳${data.settleAmount.toLocaleString()} has been automatically adjusted towards your outstanding balance from new delivered earnings${
      data.sourceOrderId ? ` (Order #${data.sourceOrderId})` : ''
    }.\n\nRemaining Outstanding: ৳${data.remainingOutstanding.toLocaleString()}\nAdjustment Code: ${data.adjustmentCode}\nStatement: ${data.statementNumber}`;

    const nextNotifications = [
      {
        id: `notif_adj_${Date.now()}_${crypto.randomBytes(3).toString('hex')}`,
        title: 'Outstanding Deduction Adjusted',
        message,
        type: 'success',
        read: false,
        category: 'deduction',
        invoice_number: data.statementNumber,
        transaction_id: data.adjustmentCode,
        target_tab: 'deductions',
        created_at: now,
      } as any,
      ...(Array.isArray(seller.notifications) ? seller.notifications : []),
    ];

    db.updateUser(seller.id, { notifications: nextNotifications });
  }
}

export const sellerDeductionService = new SellerDeductionService();

// Register ESM-safe lifecycle hooks with server/db.ts
registerOrderDeductionHooks({
  onOrderConfirmed: (orderId: string) => sellerDeductionService.scheduleAutomaticDeductionsForConfirmedOrder(orderId),
  onOrderCancelled: (orderId: string, reason?: string) => sellerDeductionService.cancelScheduledDeductionsForOrder(orderId, reason),
  onOrderDelivered: (orderId: string) => sellerDeductionService.onOrderDeliveredSettleOutstanding(orderId),
  onOrderStatusChanged: (orderId: string, newStatus: string) => sellerDeductionService.reverifyScheduledDeductionsForOrder(orderId, newStatus),
});

let deductionQueueTimer: ReturnType<typeof setInterval> | null = null;

export function startSellerDeductionScheduler(): void {
  if (deductionQueueTimer) return;
  try {
    sellerDeductionService.processScheduledDeductionQueue();
  } catch (err) {
    console.error('Initial deduction queue check error:', err);
  }
  deductionQueueTimer = setInterval(() => {
    try {
      sellerDeductionService.processScheduledDeductionQueue();
    } catch (err) {
      console.error('Background deduction scheduler error:', err);
    }
  }, 15 * 60 * 1000);
  deductionQueueTimer.unref();
}

export function stopSellerDeductionScheduler(): void {
  if (deductionQueueTimer) {
    clearInterval(deductionQueueTimer);
    deductionQueueTimer = null;
  }
}
