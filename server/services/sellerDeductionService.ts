import { db, User } from '../db';
import { sqlite } from '../db/drizzle';

export interface AutomaticDeductionSetting {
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
  created_at: string;
  updated_at: string;
}

export interface DeductionRecord {
  id: string;
  transaction_id: string;
  seller_id: string;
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
  previous_balance: number;
  new_balance: number;
  reason: string;
  description?: string | null;
  reference_doc?: string | null;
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
  created_at: string;
}

export interface DeductionInvoice {
  id: string;
  invoice_number: string;
  deduction_id: string;
  seller_id: string;
  seller_name: string;
  invoice_type: 'deduction' | 'adjustment_statement' | 'reversal';
  amount: number;
  details_json: string;
  created_at: string;
}

export function ensureSellerDeductionTables() {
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
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE UNIQUE INDEX IF NOT EXISTS idx_deduction_schedule_order_setting 
      ON seller_deduction_schedules(setting_id, order_id);

      CREATE TABLE IF NOT EXISTS seller_deduction_records (
        id TEXT PRIMARY KEY,
        transaction_id TEXT UNIQUE NOT NULL,
        seller_id TEXT NOT NULL,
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
        previous_balance REAL NOT NULL,
        new_balance REAL NOT NULL,
        reason TEXT NOT NULL,
        description TEXT,
        reference_doc TEXT,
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
    `);

    // Seed default automatic setting if none exists
    const row = sqlite.prepare('SELECT count(*) as cnt FROM seller_deduction_settings').get() as { cnt: number };
    if (!row || row.cnt === 0) {
      const now = new Date().toISOString();
      sqlite.prepare(`
        INSERT INTO seller_deduction_settings (
          id, name, trigger_type, duration_value, duration_unit, amount, reason, is_active, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 'System Super Admin', ?, ?)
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
  } catch (err) {
    console.error('Error ensuring seller deduction tables:', err);
  }
}

// Generate human-friendly codes
function generateTransactionId(): string {
  const ts = Date.now().toString().slice(-6);
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `TXN-DED-${ts}${rand}`;
}

function generateInvoiceNumber(): string {
  const ts = Date.now().toString().slice(-6);
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `INV-DED-${ts}${rand}`;
}

function generateAdjustmentCode(): string {
  const ts = Date.now().toString().slice(-6);
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `ADJ-DED-${ts}${rand}`;
}

function generateStatementInvoiceNumber(): string {
  const ts = Date.now().toString().slice(-6);
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `STMT-ADJ-${ts}${rand}`;
}

export class SellerDeductionService {
  constructor() {
    ensureSellerDeductionTables();
  }

  // Calculate live available balance for a seller, considering withdrawals, deductions, and adjustments
  getSellerAvailableBalance(sellerId: string): {
    availableBalance: number;
    totalEarnings: number;
    withdrawnAmount: number;
    totalDeductions: number;
    totalAdjustments: number;
    totalOutstanding: number;
  } {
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

    // Available Balance is strictly positive and reduced by actual deductions from balance
    const availableBalance = Math.max(0, Math.round((netRevenue - withdrawnAmount - totalDeducted) * 100) / 100);

    return {
      availableBalance,
      totalEarnings: netRevenue,
      withdrawnAmount,
      totalDeductions: totalDeducted,
      totalAdjustments: totalAdjusted,
      totalOutstanding,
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
        COUNT(DISTINCT CASE WHEN total_outstanding > 0 OR total_deductions_count > 0 THEN seller_id END) as total_affected_sellers
      FROM seller_outstanding_balances
    `).get() as any;

    return {
      totalDeductionAmount: Number(totalDeductionsRow?.total_amount || 0),
      totalAutomaticDeductions: Number(totalDeductionsRow?.total_automatic || 0),
      totalManualPenalties: Number(totalDeductionsRow?.total_manual || 0),
      totalOutstandingAmount: Number(outstandingRow?.total_outstanding || 0),
      totalAffectedSellers: Number(outstandingRow?.total_affected_sellers || 0),
    };
  }

  getRecentDeductionTransactions(filters?: {
    dateFrom?: string;
    dateTo?: string;
    sellerId?: string;
    deductionType?: string;
    status?: string;
    limit?: number;
  }) {
    ensureSellerDeductionTables();
    let query = 'SELECT * FROM seller_deduction_records WHERE 1=1';
    const params: any[] = [];

    if (filters?.sellerId) {
      query += ' AND (seller_id = ? OR seller_name LIKE ?)';
      params.push(filters.sellerId, `%${filters.sellerId}%`);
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
      query += ' AND created_at <= ?';
      params.push(filters.dateTo);
    }

    query += ' ORDER BY created_at DESC LIMIT ?';
    params.push(filters?.limit || 50);

    const rows = sqlite.prepare(query).all(...params) as any[];
    return rows.map((r) => ({
      ...r,
      total_amount: Number(r.total_amount),
      deducted_from_balance: Number(r.deducted_from_balance),
      outstanding_amount_created: Number(r.outstanding_amount_created),
      previous_balance: Number(r.previous_balance),
      new_balance: Number(r.new_balance),
    }));
  }

  // 2. AUTOMATIC DEDUCTION SETTINGS
  getAutomaticDeductionSettings(): AutomaticDeductionSetting[] {
    ensureSellerDeductionTables();
    const rows = sqlite.prepare('SELECT * FROM seller_deduction_settings ORDER BY created_at DESC').all() as any[];
    return rows.map((r) => ({
      ...r,
      is_active: Boolean(r.is_active),
      amount: Number(r.amount),
      duration_value: Number(r.duration_value),
    }));
  }

  saveAutomaticDeductionSetting(data: {
    id?: string;
    name: string;
    trigger_type?: string;
    duration_value: number;
    duration_unit: 'days' | 'weeks' | 'months';
    amount: number;
    reason: string;
    is_active?: boolean;
  }, adminUser: any): AutomaticDeductionSetting {
    ensureSellerDeductionTables();
    const now = new Date().toISOString();
    const id = data.id || `set_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const adminName = adminUser?.name || 'Super Admin';
    const isActive = data.is_active !== undefined ? (data.is_active ? 1 : 0) : 1;

    sqlite.prepare(`
      INSERT INTO seller_deduction_settings (
        id, name, trigger_type, duration_value, duration_unit, amount, reason, is_active, created_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        trigger_type = excluded.trigger_type,
        duration_value = excluded.duration_value,
        duration_unit = excluded.duration_unit,
        amount = excluded.amount,
        reason = excluded.reason,
        is_active = excluded.is_active,
        updated_at = excluded.updated_at
    `).run(
      id,
      data.name.trim(),
      data.trigger_type || 'order_confirmed',
      Number(data.duration_value || 1),
      data.duration_unit || 'days',
      Math.abs(Number(data.amount || 0)),
      data.reason.trim(),
      isActive,
      adminName,
      now,
      now
    );

    return {
      id,
      name: data.name.trim(),
      trigger_type: data.trigger_type || 'order_confirmed',
      duration_value: Number(data.duration_value || 1),
      duration_unit: data.duration_unit || 'days',
      amount: Math.abs(Number(data.amount || 0)),
      reason: data.reason.trim(),
      is_active: Boolean(isActive),
      created_by: adminName,
      created_at: now,
      updated_at: now,
    };
  }

  toggleAutomaticDeductionSetting(id: string, isActive: boolean) {
    ensureSellerDeductionTables();
    sqlite.prepare('UPDATE seller_deduction_settings SET is_active = ?, updated_at = ? WHERE id = ?')
      .run(isActive ? 1 : 0, new Date().toISOString(), id);
  }

  deleteAutomaticDeductionSetting(id: string) {
    ensureSellerDeductionTables();
    sqlite.prepare('DELETE FROM seller_deduction_settings WHERE id = ?').run(id);
  }

  // 3. AUTOMATIC DEDUCTION WORKFLOW TRIGGER & QUEUE
  scheduleAutomaticDeductionsForConfirmedOrder(orderId: string) {
    ensureSellerDeductionTables();
    const order = db.findOrderById(orderId);
    if (!order) return;

    // Find the seller of this order
    const sellerId = (order as any).seller_id || (order.items && order.items[0]?.seller_id);
    if (!sellerId) return;

    const sellerUser = db.findUserById(sellerId);
    const sellerName = sellerUser?.store_name || sellerUser?.name || 'Seller';

    const activeSettings = this.getAutomaticDeductionSettings().filter((s) => s.is_active);
    if (activeSettings.length === 0) return;

    const now = new Date();
    const nowIso = now.toISOString();

    for (const setting of activeSettings) {
      if (setting.trigger_type !== 'order_confirmed') continue;

      // Compute scheduled time
      const targetDate = new Date(now);
      if (setting.duration_unit === 'months') {
        targetDate.setMonth(targetDate.getMonth() + setting.duration_value);
      } else if (setting.duration_unit === 'weeks') {
        targetDate.setDate(targetDate.getDate() + setting.duration_value * 7);
      } else {
        targetDate.setDate(targetDate.getDate() + setting.duration_value);
      }

      const scheduleId = `sch_${order.id}_${setting.id}`;
      try {
        sqlite.prepare(`
          INSERT INTO seller_deduction_schedules (
            id, setting_id, setting_name, order_id, seller_id, seller_name, amount, reason, trigger_time, scheduled_execution_time, status, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?, ?)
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
          nowIso,
          targetDate.toISOString(),
          nowIso,
          nowIso
        );
      } catch (err) {
        console.warn('Schedule insertion note:', err);
      }
    }
  }

  cancelScheduledDeductionsForOrder(orderId: string, reason = 'Order cancelled') {
    ensureSellerDeductionTables();
    sqlite.prepare(`
      UPDATE seller_deduction_schedules
      SET status = 'cancelled', cancellation_reason = ?, updated_at = ?
      WHERE order_id = ? AND status = 'pending'
    `).run(reason, new Date().toISOString(), orderId);
  }

  // 15-Minute Background Job Processor (with strict idempotency & double deduction shield)
  processScheduledDeductionQueue(): { processed: number; executed: number; skipped: number } {
    ensureSellerDeductionTables();
    const nowIso = new Date().toISOString();

    const dueSchedules = sqlite.prepare(`
      SELECT * FROM seller_deduction_schedules
      WHERE status = 'pending' AND scheduled_execution_time <= ?
      LIMIT 100
    `).all(nowIso) as any[];

    let executed = 0;
    let skipped = 0;

    for (const sch of dueSchedules) {
      // 1. Verify Order still eligible
      const order = db.findOrderById(sch.order_id);
      if (!order) {
        sqlite.prepare("UPDATE seller_deduction_schedules SET status = 'cancelled', cancellation_reason = 'Order not found', updated_at = ? WHERE id = ?")
          .run(nowIso, sch.id);
        skipped++;
        continue;
      }

      const st = String(order.status || '').toLowerCase();
      if (st === 'cancelled' || st === 'returned' || st === 'rto') {
        sqlite.prepare("UPDATE seller_deduction_schedules SET status = 'cancelled', cancellation_reason = 'Order cancelled or returned', updated_at = ? WHERE id = ?")
          .run(nowIso, sch.id);
        skipped++;
        continue;
      }

      // 2. Check if already executed for this order + setting
      const existingRecord = sqlite.prepare(`
        SELECT id FROM seller_deduction_records
        WHERE related_order_id = ? AND setting_id = ? AND status != 'reversed'
      `).get(sch.order_id, sch.setting_id);

      if (existingRecord) {
        sqlite.prepare("UPDATE seller_deduction_schedules SET status = 'executed', updated_at = ? WHERE id = ?")
          .run(nowIso, sch.id);
        skipped++;
        continue;
      }

      // 3. Atomically execute deduction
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
          createdByUser: { id: 'sys_auto', name: 'System Automation' },
        });

        if (result.success && result.deduction) {
          sqlite.prepare(`
            UPDATE seller_deduction_schedules
            SET status = 'executed', executed_deduction_id = ?, updated_at = ?
            WHERE id = ?
          `).run(result.deduction.id, nowIso, sch.id);
          executed++;
        } else {
          sqlite.prepare("UPDATE seller_deduction_schedules SET status = 'failed', cancellation_reason = ?, updated_at = ? WHERE id = ?")
            .run(result.error || 'Execution failed', nowIso, sch.id);
          skipped++;
        }
      } catch (err: any) {
        sqlite.prepare("UPDATE seller_deduction_schedules SET status = 'failed', cancellation_reason = ?, updated_at = ? WHERE id = ?")
          .run(err?.message || 'Exception during execution', nowIso, sch.id);
        skipped++;
      }
    }

    return { processed: dueSchedules.length, executed, skipped };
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
    createdByUser: { id: string; name: string };
  }): { success: boolean; error?: string; deduction?: DeductionRecord; invoice?: DeductionInvoice } {
    ensureSellerDeductionTables();
    const amount = Math.round(Number(params.amount) * 100) / 100;
    if (!Number.isFinite(amount) || amount <= 0) {
      return { success: false, error: 'Deduction amount must be a positive number.' };
    }
    if (!params.reason || !params.reason.trim()) {
      return { success: false, error: 'Deduction reason is mandatory.' };
    }

    const sellerUser = db.findUserById(params.sellerId);
    if (!sellerUser) {
      return { success: false, error: 'Seller account not found.' };
    }

    const now = new Date().toISOString();
    const transactionId = generateTransactionId();
    const invoiceNumber = generateInvoiceNumber();
    const deductionId = `ded_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    // Read live balance
    const currentFinancials = this.getSellerAvailableBalance(params.sellerId);
    const prevBalance = currentFinancials.availableBalance;

    let deductedFromBalance = 0;
    let outstandingCreated = 0;
    let newBalance = prevBalance;
    let status: 'completed' | 'partially_deducted' | 'outstanding_only' = 'completed';

    if (prevBalance >= amount) {
      // Full deduction covered by available balance
      deductedFromBalance = amount;
      outstandingCreated = 0;
      newBalance = Math.round((prevBalance - amount) * 100) / 100;
      status = 'completed';
    } else if (prevBalance > 0) {
      // Partial deduction from balance, remainder becomes outstanding debt
      deductedFromBalance = prevBalance;
      outstandingCreated = Math.round((amount - prevBalance) * 100) / 100;
      newBalance = 0;
      status = 'partially_deducted';
    } else {
      // Balance is 0, full amount becomes outstanding debt
      deductedFromBalance = 0;
      outstandingCreated = amount;
      newBalance = 0;
      status = 'outstanding_only';
    }

    // Atomic SQLite Transaction
    try {
      sqlite.exec('BEGIN IMMEDIATE;');

      // 1. Insert Deduction Record
      sqlite.prepare(`
        INSERT INTO seller_deduction_records (
          id, transaction_id, seller_id, seller_name, seller_store_name, seller_type,
          seller_phone, seller_email, deduction_type, setting_id, setting_name,
          related_order_id, category, total_amount, deducted_from_balance,
          outstanding_amount_created, previous_balance, new_balance, reason,
          description, reference_doc, status, invoice_number, created_by_user_id,
          created_by_name, created_at, updated_at
        ) VALUES (
          ?, ?, ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?,
          ?, ?, ?, ?, ?,
          ?, ?, ?
        )
      `).run(
        deductionId,
        transactionId,
        sellerUser.id,
        sellerUser.name || 'Seller',
        sellerUser.store_name || sellerUser.name || 'Store',
        sellerUser.business_type || 'Retailer',
        sellerUser.phone || '',
        sellerUser.email || '',
        params.deductionType,
        params.settingId || null,
        params.settingName || null,
        params.relatedOrderId || null,
        params.category,
        amount,
        deductedFromBalance,
        outstandingCreated,
        prevBalance,
        newBalance,
        params.reason.trim(),
        params.description?.trim() || null,
        params.referenceDoc?.trim() || null,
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

      // 3. Generate Official Invoice
      const invoiceId = `inv_${deductionId}`;
      const invoicePayload = {
        invoiceNumber,
        transactionId,
        seller: {
          id: sellerUser.id,
          name: sellerUser.name,
          storeName: sellerUser.store_name || sellerUser.name,
          type: sellerUser.business_type || 'Retailer',
          email: sellerUser.email,
          phone: sellerUser.phone,
        },
        deductionType: params.deductionType,
        settingName: params.settingName || 'Manual Penalty',
        category: params.category,
        totalAmount: amount,
        deductedFromBalance,
        outstandingCreated,
        previousBalance: prevBalance,
        newBalance,
        reason: params.reason,
        description: params.description || null,
        relatedOrderId: params.relatedOrderId || null,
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

      // 4. Send Instant In-App Seller Notification
      this.sendSellerDeductionNotification({
        sellerId: sellerUser.id,
        deductionType: params.deductionType,
        amount,
        reason: params.reason,
        description: params.description,
        transactionId,
        invoiceNumber,
      });

      const deductionRecord: DeductionRecord = {
        id: deductionId,
        transaction_id: transactionId,
        seller_id: sellerUser.id,
        seller_name: sellerUser.name,
        seller_store_name: sellerUser.store_name || sellerUser.name,
        seller_type: sellerUser.business_type || 'Retailer',
        seller_phone: sellerUser.phone,
        seller_email: sellerUser.email,
        deduction_type: params.deductionType,
        setting_id: params.settingId,
        setting_name: params.settingName,
        related_order_id: params.relatedOrderId,
        category: params.category,
        total_amount: amount,
        deducted_from_balance: deductedFromBalance,
        outstanding_amount_created: outstandingCreated,
        previous_balance: prevBalance,
        new_balance: newBalance,
        reason: params.reason,
        description: params.description,
        reference_doc: params.referenceDoc,
        status,
        invoice_number: invoiceNumber,
        created_by_user_id: params.createdByUser.id,
        created_by_name: params.createdByUser.name,
        created_at: now,
        updated_at: now,
      };

      const invoice: DeductionInvoice = {
        id: invoiceId,
        invoice_number: invoiceNumber,
        deduction_id: deductionId,
        seller_id: sellerUser.id,
        seller_name: sellerUser.name,
        invoice_type: 'deduction',
        amount,
        details_json: JSON.stringify(invoicePayload),
        created_at: now,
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

  // 5. AUTOMATIC OUTSTANDING ADJUSTMENT UPON NEW EARNINGS / CREDITS
  settleOutstandingOnSellerCredit(sellerId: string, creditAmount: number, sourceOrderId?: string): {
    adjusted: boolean;
    adjustedAmount: number;
    remainingOutstanding: number;
    adjustmentRecord?: DeductionAdjustment;
  } {
    ensureSellerDeductionTables();
    const credit = Math.round(Number(creditAmount) * 100) / 100;
    if (credit <= 0) return { adjusted: false, adjustedAmount: 0, remainingOutstanding: 0 };

    const currentOutstanding = this.getOutstandingRecord(sellerId);
    if (currentOutstanding.total_outstanding <= 0) {
      return { adjusted: false, adjustedAmount: 0, remainingOutstanding: 0 };
    }

    const sellerUser = db.findUserById(sellerId);
    if (!sellerUser) return { adjusted: false, adjustedAmount: 0, remainingOutstanding: currentOutstanding.total_outstanding };

    const settleAmount = Math.min(credit, currentOutstanding.total_outstanding);
    const newOutstanding = Math.max(0, Math.round((currentOutstanding.total_outstanding - settleAmount) * 100) / 100);
    const newTotalAdjusted = Math.round((currentOutstanding.total_adjusted_amount + settleAmount) * 100) / 100;
    const now = new Date().toISOString();

    const adjId = `adj_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const adjCode = generateAdjustmentCode();
    const stmtNumber = generateStatementInvoiceNumber();

    try {
      sqlite.exec('BEGIN IMMEDIATE;');

      // 1. Insert Adjustment Ledger Entry
      sqlite.prepare(`
        INSERT INTO seller_deduction_adjustments (
          id, adjustment_code, seller_id, seller_name, trigger_type, source_order_id,
          adjusted_amount, previous_outstanding, remaining_outstanding, statement_invoice_number, created_at
        ) VALUES (?, ?, ?, ?, 'order_earning_credit', ?, ?, ?, ?, ?, ?)
      `).run(
        adjId,
        adjCode,
        sellerId,
        sellerUser.name || 'Seller',
        sourceOrderId || null,
        settleAmount,
        currentOutstanding.total_outstanding,
        newOutstanding,
        stmtNumber,
        now
      );

      // 2. Update Outstanding Balances Table
      sqlite.prepare(`
        UPDATE seller_outstanding_balances
        SET total_outstanding = ?, total_adjusted_amount = ?, updated_at = ?
        WHERE seller_id = ?
      `).run(newOutstanding, newTotalAdjusted, now, sellerId);

      // 3. Create Statement Invoice
      const stmtPayload = {
        statementNumber: stmtNumber,
        adjustmentCode: adjCode,
        sellerId,
        sellerName: sellerUser.name,
        settleAmount,
        previousOutstanding: currentOutstanding.total_outstanding,
        remainingOutstanding: newOutstanding,
        sourceOrderId: sourceOrderId || null,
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
        trigger_type: 'order_earning_credit',
        source_order_id: sourceOrderId,
        adjusted_amount: settleAmount,
        previous_outstanding: currentOutstanding.total_outstanding,
        remaining_outstanding: newOutstanding,
        statement_invoice_number: stmtNumber,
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
    const order = db.findOrderById(orderId);
    if (!order) return;
    const sellerId = (order as any).seller_id || (order.items && order.items[0]?.seller_id);
    if (!sellerId) return;

    const snap = db.computeSellerFinancialSnapshot(sellerId);
    const orderItem = snap.recentOrders.find((ro) => ro.orderId === orderId);
    const orderGross = orderItem ? orderItem.amount : Number(order.total_amount || 0);

    if (orderGross > 0) {
      this.settleOutstandingOnSellerCredit(sellerId, orderGross, order.id);
    }
  }

  // 6. DEDUCTION REVERSAL (Super Admin / Authorized Employee only)
  reverseDeduction(deductionId: string, reason: string, adminUser: any): { success: boolean; error?: string } {
    ensureSellerDeductionTables();
    if (!reason || !reason.trim()) {
      return { success: false, error: 'Reversal reason is mandatory.' };
    }

    const rec = sqlite.prepare('SELECT * FROM seller_deduction_records WHERE id = ?').get(deductionId) as any;
    if (!rec) {
      return { success: false, error: 'Deduction record not found.' };
    }
    if (rec.status === 'reversed') {
      return { success: false, error: 'This deduction has already been reversed.' };
    }

    const now = new Date().toISOString();
    const adminName = adminUser?.name || 'Super Admin';

    try {
      sqlite.exec('BEGIN IMMEDIATE;');

      // 1. Mark Record Reversed
      sqlite.prepare(`
        UPDATE seller_deduction_records
        SET status = 'reversed', reversed_at = ?, reversed_by_name = ?, reversed_reason = ?, updated_at = ?
        WHERE id = ?
      `).run(now, adminName, reason.trim(), now, deductionId);

      // 2. Adjust Outstanding Balance if deficit was created
      const currentOutstanding = this.getOutstandingRecord(rec.seller_id);
      const outstandingCreated = Number(rec.outstanding_amount_created || 0);
      const deductedFromBal = Number(rec.deducted_from_balance || 0);

      const newOutstanding = Math.max(0, Math.round((currentOutstanding.total_outstanding - outstandingCreated) * 100) / 100);
      const newDeductedTotal = Math.max(0, Math.round((currentOutstanding.total_deducted_amount - deductedFromBal) * 100) / 100);

      sqlite.prepare(`
        UPDATE seller_outstanding_balances
        SET total_outstanding = ?, total_deducted_amount = ?, updated_at = ?
        WHERE seller_id = ?
      `).run(newOutstanding, newDeductedTotal, now, rec.seller_id);

      sqlite.exec('COMMIT;');

      // 3. Notify Seller about reversal
      const seller = db.findUserById(rec.seller_id);
      if (seller) {
        if (!Array.isArray(seller.notifications)) seller.notifications = [];
        seller.notifications.unshift({
          id: `notif_${Date.now()}_rev`,
          title: 'Deduction Reversal Notification',
          message: `Deduction ${rec.transaction_id} of ৳${rec.total_amount} has been reversed. Reason: ${reason}`,
          type: 'info',
          read: false,
          category: 'deduction',
          created_at: now,
        });
        db.saveUsersToDisk();
      }

      return { success: true };
    } catch (err: any) {
      try {
        sqlite.exec('ROLLBACK;');
      } catch {}
      console.error('Error reversing deduction:', err);
      return { success: false, error: err?.message || 'Failed to reverse deduction.' };
    }
  }

  // 7. SELLER DEDUCTION RECORDS DIRECTORY (Filtered to affected sellers only)
  getSellerDeductionRecords(filters?: { search?: string; limit?: number }) {
    ensureSellerDeductionTables();
    let query = `
      SELECT o.*, u.name as seller_name, u.store_name, u.business_type, u.phone, u.email
      FROM seller_outstanding_balances o
      LEFT JOIN users u ON u.id = o.seller_id
      WHERE (o.total_deductions_count > 0 OR o.total_outstanding > 0)
    `;
    const params: any[] = [];

    if (filters?.search && filters.search.trim()) {
      query += ` AND (o.seller_id LIKE ? OR u.name LIKE ? OR u.store_name LIKE ? OR u.phone LIKE ?)`;
      const term = `%${filters.search.trim()}%`;
      params.push(term, term, term, term);
    }

    query += ' ORDER BY o.updated_at DESC LIMIT ?';
    params.push(filters?.limit || 100);

    const rows = sqlite.prepare(query).all(...params) as any[];

    return rows.map((r) => {
      const fin = this.getSellerAvailableBalance(r.seller_id);
      return {
        sellerId: r.seller_id,
        sellerName: r.seller_name || 'Seller',
        businessName: r.store_name || r.seller_name || 'Store',
        sellerType: r.business_type || 'Retailer',
        phone: r.phone || '',
        email: r.email || '',
        totalDeduction: Number(r.total_deducted_amount || 0) + Number(r.total_outstanding || 0),
        totalOutstanding: Number(r.total_outstanding || 0),
        totalAdjusted: Number(r.total_adjusted_amount || 0),
        lastDeductionDate: r.last_deduction_at || r.updated_at,
        currentAvailableBalance: fin.availableBalance,
        status: Number(r.total_outstanding || 0) > 0 ? 'Outstanding Due' : 'Settled',
      };
    });
  }

  // Seller Details Drilldown
  getSellerFinancialDetails(sellerId: string) {
    ensureSellerDeductionTables();
    const sellerUser = db.findUserById(sellerId);
    const fin = this.getSellerAvailableBalance(sellerId);
    const outRecord = this.getOutstandingRecord(sellerId);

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

    return {
      sellerInfo: {
        id: sellerUser?.id || sellerId,
        name: sellerUser?.name || 'Seller',
        businessName: sellerUser?.store_name || sellerUser?.name || 'Store',
        type: sellerUser?.business_type || 'Retailer',
        phone: sellerUser?.phone || '',
        email: sellerUser?.email || '',
        status: (sellerUser as any)?.seller_status || 'approved',
      },
      financialSummary: {
        currentAvailableBalance: fin.availableBalance,
        totalAutomaticDeductions: autoTotal,
        totalManualPenalties: manualTotal,
        totalOutstandingDeduction: outRecord.total_outstanding,
        totalAdjustedAmount: outRecord.total_adjusted_amount,
      },
      deductionsList: deductions.map((d) => ({
        ...d,
        total_amount: Number(d.total_amount),
        deducted_from_balance: Number(d.deducted_from_balance),
        outstanding_amount_created: Number(d.outstanding_amount_created),
        previous_balance: Number(d.previous_balance),
        new_balance: Number(d.new_balance),
      })),
      adjustmentsList: adjustments.map((a) => ({
        ...a,
        adjusted_amount: Number(a.adjusted_amount),
        previous_outstanding: Number(a.previous_outstanding),
        remaining_outstanding: Number(a.remaining_outstanding),
      })),
    };
  }

  // 8. INVOICE SYSTEM
  getDeductionInvoices(filters?: { search?: string; type?: string; limit?: number }) {
    ensureSellerDeductionTables();
    let query = 'SELECT * FROM seller_deduction_invoices WHERE 1=1';
    const params: any[] = [];

    if (filters?.type && filters.type !== 'all') {
      query += ' AND invoice_type = ?';
      params.push(filters.type);
    }
    if (filters?.search && filters.search.trim()) {
      query += ' AND (invoice_number LIKE ? OR seller_id LIKE ? OR seller_name LIKE ?)';
      const t = `%${filters.search.trim()}%`;
      params.push(t, t, t);
    }

    query += ' ORDER BY created_at DESC LIMIT ?';
    params.push(filters?.limit || 100);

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
        sellerName: r.seller_name,
        invoiceType: r.invoice_type,
        amount: Number(r.amount),
        details,
        createdAt: r.created_at,
      };
    });
  }

  getDeductionInvoiceById(invoiceNumOrId: string) {
    ensureSellerDeductionTables();
    const row = sqlite.prepare(`
      SELECT * FROM seller_deduction_invoices
      WHERE invoice_number = ? OR id = ? OR deduction_id = ?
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
      sellerName: row.seller_name,
      invoiceType: row.invoice_type,
      amount: Number(row.amount),
      details,
      createdAt: row.created_at,
    };
  }

  // 9. NOTIFICATIONS DISPATCH
  private sendSellerDeductionNotification(data: {
    sellerId: string;
    deductionType: 'automatic' | 'manual';
    amount: number;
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
    const message = isAuto
      ? `৳${data.amount.toLocaleString()} has been deducted from your Seller Account in accordance with the applicable rules.\n\nDeduction Reason: ${data.reason}\nTransaction ID: ${data.transactionId}\nInvoice: ${data.invoiceNumber}`
      : `৳${data.amount.toLocaleString()} has been deducted from your Seller Account as a penalty.\n\nReason: ${data.reason}\nDescription: ${data.description || 'N/A'}\nTransaction ID: ${data.transactionId}\nInvoice: ${data.invoiceNumber}`;

    seller.notifications.unshift({
      id: `notif_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      title,
      message,
      type: 'warning',
      read: false,
      category: 'deduction',
      created_at: now,
    });

    db.saveUsersToDisk();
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
    if (!Array.isArray(seller.notifications)) seller.notifications = [];

    const now = new Date().toISOString();
    const message = `৳${data.settleAmount.toLocaleString()} has been automatically adjusted towards your outstanding balance from delivered earnings${data.sourceOrderId ? ` (Order #${data.sourceOrderId})` : ''}.\n\nRemaining Outstanding: ৳${data.remainingOutstanding.toLocaleString()}\nAdjustment Code: ${data.adjustmentCode}\nStatement: ${data.statementNumber}`;

    seller.notifications.unshift({
      id: `notif_adj_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      title: 'Outstanding Deduction Adjusted',
      message,
      type: 'success',
      read: false,
      category: 'deduction',
      created_at: now,
    });

    db.saveUsersToDisk();
  }
}

export const sellerDeductionService = new SellerDeductionService();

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

