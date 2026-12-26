import crypto from 'crypto';
import { database } from '../../database/drizzle';
import { DatabaseError } from '../../database/errors';
import { NOTIFICATION_QUEUE_ENABLED } from '../../config/app';
import { emailService, isAllowedNotificationEmailCategory } from './emailService';
import { smsService } from './smsService';
import { recordCommunicationLog } from './communicationSettingsService';
import { maskEmailAddress, maskPhoneNumber } from './cryptoService';

export interface NotificationJobRecord {
  id: string;
  idempotency_key: string;
  channel: 'email' | 'sms';
  category: string;
  recipient_address: string;
  recipient_user_id: string | null;
  subject: string | null;
  payload_json: string;
  status: 'pending' | 'processing' | 'sent' | 'skipped' | 'failed' | 'permanent_failure';
  attempts: number;
  max_attempts: number;
  next_run_at: string;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

const RETRY_DELAYS_MS = [30_000, 120_000, 600_000];
let queueTimer: NodeJS.Timeout | null = null;
let isDraining = false;

export const notificationQueueService = {
  /**
   * Enqueues an Email notification with idempotency protection so duplicate events never spam recipients.
   */
  async enqueueEmailNotification(input: {
    idempotencyKey: string;
    category: string;
    to: string;
    userId?: string | null;
    subject: string;
    html: string;
    text?: string;
    maxAttempts?: number;
    metadata?: Record<string, unknown>;
  }): Promise<{ enqueued: boolean; jobId?: string }> {
    if (!isAllowedNotificationEmailCategory(input.category)) {
      return { enqueued: false };
    }

    const cleanTo = String(input.to || '').trim().toLowerCase();
    if (!cleanTo || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanTo)) {
      return { enqueued: false };
    }

    const id = `njob_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const nowIso = new Date().toISOString();
    const maxAttempts = Math.max(1, Math.min(5, Number(input.maxAttempts || 3)));
    const payloadJson = JSON.stringify({
      html: input.html,
      text: input.text || '',
      metadata: input.metadata || {},
    });

    const result = await database
      .prepare(
        `INSERT OR IGNORE INTO notification_jobs (
          id, idempotency_key, channel, category, recipient_address, recipient_user_id,
          subject, payload_json, status, attempts, max_attempts, next_run_at, last_error, created_at, updated_at
        ) VALUES (?, ?, 'email', ?, ?, ?, ?, ?, 'pending', 0, ?, ?, NULL, ?, ?)`
      )
      .run(
        id,
        input.idempotencyKey,
        input.category,
        cleanTo,
        input.userId || null,
        input.subject,
        payloadJson,
        maxAttempts,
        nowIso,
        nowIso,
        nowIso
      ) as { changes?: number };

    const inserted = Number(result?.changes || 0) > 0;
    if (!inserted) {
      return { enqueued: false };
    }

    if (NOTIFICATION_QUEUE_ENABLED && process.env.VITEST !== 'true') {
      database.afterCommit(() => {
        setImmediate(() => {
          this.processPendingJobs(5).catch((err) => {
            console.error('[NotificationQueue] Immediate flush error:', err);
          });
        });
      });
    }

    return { enqueued: true, jobId: id };
  },

  async enqueueSmsNotification(input: {
    idempotencyKey: string;
    category: string;
    to: string;
    userId?: string | null;
    message: string;
    maxAttempts?: number;
  }): Promise<{ enqueued: boolean; jobId?: string }> {
    const cleanTo = String(input.to || '').trim();
    if (!cleanTo) return { enqueued: false };

    const id = `njob_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const nowIso = new Date().toISOString();
    const maxAttempts = Math.max(1, Math.min(5, Number(input.maxAttempts || 3)));
    const payloadJson = JSON.stringify({ message: input.message });

    const result = await database
      .prepare(
        `INSERT OR IGNORE INTO notification_jobs (
          id, idempotency_key, channel, category, recipient_address, recipient_user_id,
          subject, payload_json, status, attempts, max_attempts, next_run_at, last_error, created_at, updated_at
        ) VALUES (?, ?, 'sms', ?, ?, ?, NULL, ?, 'pending', 0, ?, ?, NULL, ?, ?)`
      )
      .run(
        id,
        input.idempotencyKey,
        input.category,
        cleanTo,
        input.userId || null,
        payloadJson,
        maxAttempts,
        nowIso,
        nowIso,
        nowIso
      ) as { changes?: number };

    return {
      enqueued: Number(result?.changes || 0) > 0,
      jobId: Number(result?.changes || 0) > 0 ? id : undefined,
    };
  },

  async processPendingJobs(limit = 10, forceDueCheck = true): Promise<{ processed: number; sent: number; failed: number }> {
    if (isDraining) return { processed: 0, sent: 0, failed: 0 };
    isDraining = true;

    let processed = 0;
    let sent = 0;
    let failed = 0;

    try {
      const nowIso = new Date().toISOString();
      let dueJobs: NotificationJobRecord[] = [];
      try {
        dueJobs = await database
          .prepare(
            forceDueCheck
              ? `SELECT * FROM notification_jobs
                 WHERE status IN ('pending', 'failed') AND next_run_at <= ?
                 ORDER BY created_at ASC LIMIT ?`
              : `SELECT * FROM notification_jobs
                 WHERE status IN ('pending', 'failed')
                 ORDER BY created_at ASC LIMIT ?`
          )
          .all(...(forceDueCheck ? [nowIso, limit] : [limit])) as unknown as NotificationJobRecord[];
      } catch (queryErr: any) {
        if (queryErr instanceof DatabaseError) {
          console.warn('[NotificationQueue] The database is not available, skipping this run:', queryErr.message);
          return { processed: 0, sent: 0, failed: 0 };
        }
        throw queryErr;
      }

      for (const job of dueJobs) {
        const claim = await database
          .prepare(
            `UPDATE notification_jobs
             SET status = 'processing', updated_at = ?
             WHERE id = ? AND status IN ('pending', 'failed')`
          )
          .run(new Date().toISOString(), job.id) as { changes?: number };

        if (!claim?.changes) continue;
        processed += 1;

        let payload: any = {};
        try {
          payload = JSON.parse(job.payload_json || '{}');
        } catch {}

        const attemptIndex = Number(job.attempts || 0);
        let dispatchResult: { success: boolean; status?: string; message?: string; error?: string; provider?: string; maybeSent?: boolean } = {
          success: false,
          error: 'Unknown channel',
        };

        if (job.channel === 'email' && !isAllowedNotificationEmailCategory(job.category)) {
          await database
            .prepare(
              `UPDATE notification_jobs
               SET status = 'skipped', attempts = ?, last_error = ?, updated_at = ?
               WHERE id = ?`
            )
            .run(attemptIndex, 'Skipped by email notification policy', new Date().toISOString(), job.id);
          continue;
        }

        if (job.channel === 'email') {
          dispatchResult = await emailService.sendEmail({
            to: job.recipient_address,
            subject: job.subject || 'AR Market BD Notification',
            html: String(payload.html || ''),
            text: String(payload.text || ''),
            category: job.category,
            retryCount: attemptIndex,
          });
        } else if (job.channel === 'sms') {
          dispatchResult = await smsService.sendSms({
            to: job.recipient_address,
            message: String(payload.message || ''),
            category: job.category,
            retryCount: attemptIndex,
          });
        }

        const finishNow = new Date().toISOString();
        if (dispatchResult.status === 'skipped') {
          await database
            .prepare(
              `UPDATE notification_jobs
               SET status = 'skipped', attempts = ?, last_error = ?, updated_at = ?
               WHERE id = ?`
            )
            .run(attemptIndex, dispatchResult.message || 'Skipped by email notification policy', finishNow, job.id);
          continue;
        }
        if (dispatchResult.success) {
          await database
            .prepare(
              `UPDATE notification_jobs
               SET status = 'sent', attempts = ?, last_error = NULL, updated_at = ?
               WHERE id = ?`
            )
            .run(attemptIndex + 1, finishNow, job.id);
          sent += 1;
        } else {
          const nextAttempts = attemptIndex + 1;
          // Do not repeat an SMS that may already have been sent.
          const isPermanent = Boolean(dispatchResult.maybeSent) || nextAttempts >= Number(job.max_attempts || 3);
          const delayMs = RETRY_DELAYS_MS[Math.min(attemptIndex, RETRY_DELAYS_MS.length - 1)] || 600_000;
          const nextRunIso = new Date(Date.now() + delayMs).toISOString();
          const nextStatus = isPermanent ? 'permanent_failure' : 'failed';

          await database
            .prepare(
              `UPDATE notification_jobs
               SET status = ?, attempts = ?, next_run_at = ?, last_error = ?, updated_at = ?
               WHERE id = ?`
            )
            .run(nextStatus, nextAttempts, nextRunIso, dispatchResult.error || 'Delivery failed', finishNow, job.id);

          if (isPermanent) {
            await recordCommunicationLog({
              channel: job.channel,
              category: job.category,
              provider: dispatchResult.provider || 'queue',
              recipientMasked:
                job.channel === 'email'
                  ? maskEmailAddress(job.recipient_address)
                  : maskPhoneNumber(job.recipient_address),
              status: 'permanent_failure',
              errorMessage: dispatchResult.error || 'Max retry limit exceeded',
              retryCount: nextAttempts,
            });
          }
          failed += 1;
        }
      }
    } finally {
      isDraining = false;
    }

    return { processed, sent, failed };
  },

  async listJobs(limit = 50): Promise<NotificationJobRecord[]> {
    return await database
      .prepare('SELECT * FROM notification_jobs ORDER BY created_at DESC LIMIT ?')
      .all(limit) as unknown as NotificationJobRecord[];
  },

  async getJobStats(): Promise<{ pending: number; failed: number; permanent_failure: number; sent: number; skipped: number }> {
    const rows = await database
      .prepare('SELECT status, COUNT(*) AS cnt FROM notification_jobs GROUP BY status')
      .all() as Array<{ status: string; cnt: number }>;
    const counts = { pending: 0, failed: 0, permanent_failure: 0, sent: 0, skipped: 0 };
    for (const r of rows) {
      if (r.status in counts) {
        (counts as any)[r.status] = Number(r.cnt || 0);
      }
    }
    return counts;
  },
};

export function startNotificationQueueWorker(): void {
  if (!NOTIFICATION_QUEUE_ENABLED || queueTimer) return;
  queueTimer = setInterval(() => {
    notificationQueueService.processPendingJobs(15).catch((err) => {
      const errMsg = String(err?.message || '');
      if (errMsg.includes('file is not a database') || err?.code === 'ERR_SQLITE_ERROR') {
        console.warn('[NotificationQueue] Worker caught transient database warning, will retry on next tick:', errMsg);
      } else {
        console.error('[NotificationQueue] Worker tick error:', err);
      }
    });
  }, 5000);
  if (typeof queueTimer.unref === 'function') {
    queueTimer.unref();
  }
}

export function stopNotificationQueueWorker(): void {
  if (queueTimer) {
    clearInterval(queueTimer);
    queueTimer = null;
  }
}
