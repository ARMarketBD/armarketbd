import http from 'node:http';
import type { AddressInfo } from 'node:net';

export type Reply = { status?: number; body: unknown } | 'drop';

/**
 * Base for the provider sandboxes: a small local web server.
 * Routes under /_sandbox let end-to-end tests read and steer it from another process.
 */
export abstract class SandboxServer {
  private server: http.Server | null = null;
  /** Every request to the provider's own API, so tests can check what was sent. */
  requests: Array<{ path: string; body: any }> = [];
  private failures = new Map<string, Reply>();

  protected abstract handle(path: string, body: any, headers: http.IncomingHttpHeaders): Reply;
  protected abstract control(path: string, body: any): unknown;
  protected abstract clear(): void;

  get url(): string {
    return `http://127.0.0.1:${(this.server!.address() as AddressInfo).port}`;
  }

  reset(): void {
    this.requests = [];
    this.failures.clear();
    this.clear();
  }

  /** Makes the next request to a path fail. "drop" does the work, but closes the connection without an answer. */
  failNext(path: string, reply: Reply): void {
    this.failures.set(path, reply);
  }

  async start(port = 0): Promise<this> {
    this.server = http.createServer((req, res) => {
      let text = '';
      req.on('data', (chunk) => (text += chunk));
      req.on('end', () => {
        const path = new URL(req.url || '/', 'http://sandbox').pathname;
        let body: any = {};
        try {
          body = text ? JSON.parse(text) : {};
        } catch {
          res.writeHead(400).end('Invalid JSON');
          return;
        }
        const send = (reply: { status?: number; body: unknown }) => {
          res.writeHead(reply.status || 200, { 'Content-Type': 'application/json' });
          res.end(typeof reply.body === 'string' ? reply.body : JSON.stringify(reply.body));
        };
        if (path.startsWith('/_sandbox/')) {
          send({ body: this.control(path.slice('/_sandbox/'.length), body) ?? { ok: true } });
          return;
        }
        this.requests.push({ path, body });
        if (req.method !== 'POST') {
          send({ status: 405, body: { error: 'Use POST' } });
          return;
        }
        const failure = this.failures.get(path);
        this.failures.delete(path);
        if (failure && failure !== 'drop') {
          send(failure);
          return;
        }
        const reply = this.handle(path, body, req.headers);
        if (failure === 'drop' || reply === 'drop') req.socket.destroy();
        else send(reply);
      });
    });
    await new Promise<void>((resolve) => this.server!.listen(port, '127.0.0.1', resolve));
    return this;
  }

  async stop(): Promise<void> {
    this.server?.closeAllConnections();
    await new Promise((resolve) => this.server?.close(resolve));
  }
}
