import crypto from 'crypto';
import { Request, Response, Router } from 'express';
import { handleIvrCallback, isIvrWebhookReady } from '../app/Services/ivrService';

/** Mounted at /api/ivr. The calling provider reports call progress and key presses here. */
export const ivrWebhookRouter = Router();

function hasValidSecret(req: Request): boolean {
  if (!isIvrWebhookReady()) return false;
  const expected = Buffer.from(process.env.IVR_WEBHOOK_SECRET || '', 'utf8');
  const supplied = Buffer.from(String(req.headers['x-ivr-webhook-secret'] || ''), 'utf8');
  return supplied.length === expected.length && crypto.timingSafeEqual(expected, supplied);
}

ivrWebhookRouter.post('/callback', async (req: Request, res: Response): Promise<void> => {
  if (!hasValidSecret(req)) {
    res.status(401).json({ success: false, error: 'Webhook authentication failed.' });
    return;
  }
  try {
    const { status, ...result } = await handleIvrCallback(req.body || {});
    res.status(status || 200).json(result);
  } catch (err: any) {
    console.error('Error in IVR webhook callback:', err?.name);
    res.status(500).json({ success: false, error: 'Failed to process IVR webhook event.' });
  }
});
