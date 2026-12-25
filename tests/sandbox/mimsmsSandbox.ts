import { Reply, SandboxServer } from './server';

/** Made-up credentials that only this sandbox accepts. */
export const MIMSMS_SANDBOX_LOGIN = { username: 'sms-sandbox@example.test', api_key: 'SANDBOXKEY123456', sender_id: 'ARMARKET' };

interface SandboxMessage {
  trackingId: string;
  to: string;
  text: string;
  status: string;
}

/** Behaves as the MiMSMS API v2.1 documentation describes. It keeps messages instead of sending them. */
export class MimsmsSandbox extends SandboxServer {
  messages: SandboxMessage[] = [];
  balance = 1000;
  expiresOn = '2030-01-01';

  protected clear(): void {
    this.messages = [];
    this.balance = 1000;
    this.expiresOn = '2030-01-01';
  }

  /** Sets the delivery result of every message to a number. */
  deliver(to: string, status = 'Delivered'): void {
    this.messages.filter((message) => message.to === to).forEach((message) => (message.status = status));
  }

  lastCodeFor(to: string): string | undefined {
    return this.messages.filter((message) => message.to === to).pop()?.text.match(/\b\d{6}\b/)?.[0];
  }

  protected control(path: string, body: any): unknown {
    if (path === 'deliver') this.deliver(body.to, body.status);
    else if (path === 'reset') this.reset();
    else return { messages: this.messages, balance: this.balance };
    return undefined;
  }

  protected handle(path: string, body: Record<string, string>): Reply {
    // Like the real API, a refused request still answers HTTP 200.
    const refuse = (statusCode: string, responseResult: string): Reply => ({ body: { statusCode, status: 'Failed', responseResult } });
    if (body.apiKey !== MIMSMS_SANDBOX_LOGIN.api_key || body.userName !== MIMSMS_SANDBOX_LOGIN.username) {
      return refuse('401', 'Invalid username or API key');
    }
    if (path === '/api/V2/SMS') {
      if (body.senderName !== MIMSMS_SANDBOX_LOGIN.sender_id) return refuse('206', 'Invalid Sender ID');
      if (body.transactionType !== 'T') return refuse('400', 'Invalid transactionType');
      if (!/^8801[3-9]\d{8}$/.test(body.mobileNumber || '')) return refuse('400', 'Invalid mobileNumber');
      if (!body.message) return refuse('400', 'message is required');
      if (this.balance <= 0) return refuse('402', 'Insufficient balance');
      this.balance -= 1;
      const trackingId = `TRK${this.messages.length + 1}`;
      this.messages.push({ trackingId, to: body.mobileNumber, text: body.message, status: 'Pending' });
      return {
        body: {
          statusCode: '200',
          status: 'Success',
          trxnId: `TRX${this.messages.length}`,
          responseResult: 'SMS Send Successfully',
          numberQty: '1',
          success_Data: [{ mobNumber: body.mobileNumber, trackingId, sms_Count: 1, lang_Type: 'English' }],
          error_Data: [{ res_Code: '200', error: '' }],
        },
      };
    }
    if (path === '/api/V2/DlrApi') {
      const message = this.messages.find((item) => item.trackingId === body.trackingId && item.to === body.mobileNumber);
      if (!message) return refuse('404', 'Tracking ID not found');
      return {
        body: { statusCode: '200', status: 'Success', trackingId: message.trackingId, dlrCode: '0', operatorStatus: message.status, mobileNumber: message.to },
      };
    }
    if (path === '/api/V2/BalanceCheck') {
      return { body: { statusCode: '200', status: 'Success', data: [{ balance: String(this.balance), expair_Date: this.expiresOn }] } };
    }
    return { status: 404, body: { statusCode: '404', status: 'Failed' } };
  }
}
