import crypto from 'crypto';
import { sqlite } from '../../database/drizzle';
import { maskPhoneNumber } from './cryptoService';

/**
 * starting: the request is being sent · unknown: the provider gave no clear answer, so the call may have happened
 */
export type CallStatus =
  | 'starting'
  | 'initiated'
  | 'ringing'
  | 'answered'
  | 'completed'
  | 'no_answer'
  | 'busy'
  | 'failed'
  | 'unknown';

export interface CallLog {
  id: string;
  provider_call_id: string | null;
  direction: 'outbound' | 'inbound';
  purpose: 'confirmation' | 'retry' | 'test' | 'inbound';
  order_id: string | null;
  phone_masked: string;
  status: CallStatus;
  digits: string | null;
  duration_seconds: number | null;
  error: string | null;
  initiated_by: string | null;
  answered_at: string | null;
  ended_at: string | null;
  created_at: string;
  updated_at: string;
}

const PROGRESS: CallStatus[] = ['starting', 'initiated', 'ringing', 'answered'];
export const OPEN_CALL_STATUSES = PROGRESS;
const OPEN_SQL = PROGRESS.map((status) => `'${status}'`).join(', ');

export function createCallLog(input: {
  direction: CallLog['direction'];
  purpose: CallLog['purpose'];
  phone: string;
  orderId?: string | null;
  providerCallId?: string | null;
  status?: CallStatus;
  initiatedBy?: string | null;
}): CallLog {
  const id = `call_${crypto.randomUUID()}`;
  const now = new Date().toISOString();
  sqlite
    .prepare(
      `INSERT INTO call_logs (id, provider_call_id, direction, purpose, order_id, phone_masked, status, initiated_by, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      id,
      input.providerCallId || null,
      input.direction,
      input.purpose,
      input.orderId || null,
      maskPhoneNumber(input.phone),
      input.status || 'starting',
      input.initiatedBy || null,
      now,
      now
    );
  return findCall(id)!;
}

/** Finds a call by our own ID or by the provider's. */
export function findCall(callId: string): CallLog | undefined {
  return sqlite
    .prepare('SELECT * FROM call_logs WHERE id = ? OR provider_call_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(callId, callId) as unknown as CallLog | undefined;
}

export function latestCallForOrder(orderId: string): CallLog | undefined {
  return sqlite
    .prepare('SELECT * FROM call_logs WHERE order_id = ? ORDER BY created_at DESC, rowid DESC LIMIT 1')
    .get(orderId) as unknown as CallLog | undefined;
}

export function listOpenCalls(before?: string): CallLog[] {
  return sqlite
    .prepare(`SELECT * FROM call_logs WHERE status IN (${OPEN_SQL}) ${before ? 'AND updated_at < ?' : ''}`)
    .all(...(before ? [before] : [])) as unknown as CallLog[];
}

/** Saves progress. A finished call never goes back to an earlier state. */
export function updateCall(
  id: string,
  changes: { status?: CallStatus; providerCallId?: string; digits?: string; durationSeconds?: number; error?: string | null }
): CallLog {
  const call = findCall(id)!;
  const now = new Date().toISOString();
  const isOpen = PROGRESS.includes(call.status);
  const next = changes.status;
  // A late result may still replace "unknown".
  const canMove =
    next !== undefined &&
    (isOpen ? !PROGRESS.includes(next) || PROGRESS.indexOf(next) > PROGRESS.indexOf(call.status) : call.status === 'unknown');
  const status = canMove ? next : call.status;
  sqlite
    .prepare(
      `UPDATE call_logs SET status = ?, provider_call_id = ?, digits = ?, duration_seconds = ?, error = ?, answered_at = ?, ended_at = ?, updated_at = ?
       WHERE id = ?`
    )
    .run(
      status,
      call.provider_call_id || changes.providerCallId || null,
      changes.digits || call.digits,
      changes.durationSeconds ?? call.duration_seconds,
      changes.error !== undefined ? changes.error : call.error,
      call.answered_at || (status === 'answered' ? now : null),
      call.ended_at || (!PROGRESS.includes(status) && status !== 'unknown' ? now : null),
      now,
      call.id
    );
  return findCall(call.id)!;
}

/** Returns false when this event was already handled. */
export function claimCallEvent(callId: string, eventKey: string): boolean {
  const result = sqlite
    .prepare('INSERT OR IGNORE INTO call_events (call_id, event_key, created_at) VALUES (?, ?, ?)')
    .run(callId, eventKey, new Date().toISOString()) as { changes?: number };
  return Number(result.changes) > 0;
}

/** Lets the provider send an event again after we failed to handle it. */
export function releaseCallEvent(callId: string, eventKey: string): void {
  sqlite.prepare('DELETE FROM call_events WHERE call_id = ? AND event_key = ?').run(callId, eventKey);
}

export function listCalls(filter: { search?: string; page?: number; pageSize?: number }) {
  const pageSize = Math.min(100, Math.max(1, Number(filter.pageSize) || 25));
  const page = Math.max(1, Number(filter.page) || 1);
  const where = filter.search ? "WHERE order_id LIKE ? ESCAPE '\\'" : '';
  const params = filter.search ? [`%${filter.search.replace(/[\\%_]/g, '\\$&')}%`] : [];
  const { count } = sqlite.prepare(`SELECT COUNT(*) AS count FROM call_logs ${where}`).get(...params) as any;
  const calls = sqlite
    .prepare(`SELECT * FROM call_logs ${where} ORDER BY created_at DESC, rowid DESC LIMIT ? OFFSET ?`)
    .all(...params, pageSize, (page - 1) * pageSize) as unknown as CallLog[];
  return { calls, total: Number(count), page, page_size: pageSize };
}
