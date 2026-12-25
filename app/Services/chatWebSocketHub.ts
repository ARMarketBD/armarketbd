import type { Server as HttpServer, IncomingMessage } from 'http';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { database } from '../../database/drizzle';
import { WebSocketServer, WebSocket } from 'ws';
import { JWT_ACCESS_SECRET, JWT_REFRESH_SECRET } from '../../config/app';
import { db, User } from '../Repositories/db';
import {
  hasModuleActionPermission,
  isFullAdminSubject,
  isProtectedSuperAdminSubject,
} from '../../src/utils/rbacCatalog';
import { hydrateUserEffectiveAccess } from './staffRbacService';

export type ChatWsActorKind = 'staff' | 'customer' | 'guest';

interface WsTokenClaims {
  purpose: 'chat_ws';
  actorKind: ChatWsActorKind;
  userId?: string;
  guestSessionId?: string;
}

interface ChatWsClient {
  ws: WebSocket;
  actorKind: ChatWsActorKind;
  userId?: string;
  userName?: string;
  userRole?: string;
  isSuperAdmin?: boolean;
  guestSessionId?: string;
  subscribedSessions: Set<string>;
  isAlive: boolean;
}

export interface TypingBroadcastPayload {
  sessionId: string;
  isTyping: boolean;
  senderKind: 'customer' | 'staff';
  actorName: string;
  actorId?: string;
}

export function isSuperAdminUser(user?: Pick<User, 'role' | 'admin_type' | 'permissions'> | null): boolean {
  return isFullAdminSubject(user);
}

export function hasLiveChatPermission(user?: Pick<User, 'role' | 'admin_type' | 'permissions'> | null): boolean {
  return hasModuleActionPermission(user, 'live-chat', 'view');
}

export function hasChatSettingsPermission(user?: Pick<User, 'role' | 'admin_type' | 'permissions'> | null): boolean {
  return hasModuleActionPermission(user, 'chat-settings', 'view');
}

export function signChatWsToken(claims: Omit<WsTokenClaims, 'purpose'>): string {
  return jwt.sign({ ...claims, purpose: 'chat_ws' }, JWT_ACCESS_SECRET, {
    expiresIn: '30m',
  });
}

function verifyChatWsToken(token: string): WsTokenClaims | null {
  try {
    const decoded = jwt.verify(token, JWT_ACCESS_SECRET) as WsTokenClaims;
    if (decoded && decoded.purpose === 'chat_ws') {
      return decoded;
    }
    return null;
  } catch {
    return null;
  }
}

function parseCookies(cookieHeader?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  const pairs = cookieHeader.split(';');
  for (const pair of pairs) {
    const idx = pair.indexOf('=');
    if (idx <= 0) continue;
    const key = decodeURIComponent(pair.slice(0, idx).trim());
    const val = decodeURIComponent(pair.slice(idx + 1).trim());
    result[key] = val;
  }
  return result;
}

function hashToken(raw: string): string {
  return crypto.createHash('sha256').update(raw).digest('hex');
}

class ChatWebSocketHub {
  private wss: WebSocketServer | null = null;
  private clients = new Set<ChatWsClient>();
  private deliveries: Promise<void> = Promise.resolve();
  private typingTimeouts = new Map<string, NodeJS.Timeout>();
  private heartbeatInterval: NodeJS.Timeout | null = null;
  private guestSessionValidator: ((sessionId: string, tokenHash: string) => Promise<boolean>) | null = null;
  private sessionAccessValidator: ((client: { actorKind: ChatWsActorKind; userId?: string; isSuperAdmin?: boolean; guestSessionId?: string }, sessionId: string) => Promise<boolean>) | null = null;

  public registerValidators(validators: {
    verifyGuestSession: (sessionId: string, tokenHash: string) => Promise<boolean>;
    canSubscribeSession: (
      actor: { actorKind: ChatWsActorKind; userId?: string; isSuperAdmin?: boolean; guestSessionId?: string },
      sessionId: string
    ) => Promise<boolean>;
  }) {
    this.guestSessionValidator = validators.verifyGuestSession;
    this.sessionAccessValidator = validators.canSubscribeSession;
  }

  public attach(httpServer: HttpServer) {
    if (this.wss) {
      try {
        this.wss.close();
      } catch {
        // ignore
      }
      this.wss = null;
    }

    const wss = new WebSocketServer({ noServer: true });
    this.wss = wss;

    httpServer.on('upgrade', async (request: IncomingMessage, socket, head) => {
      try {
        const parsedUrl = new URL(request.url || '/', 'http://localhost');
        if (parsedUrl.pathname !== '/ws/chat') {
          return;
        }

        const identity = await this.authenticateUpgrade(request, parsedUrl);
        if (!identity) {
          socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
          socket.destroy();
          return;
        }

        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request, identity);
        });
      } catch {
        socket.destroy();
      }
    });

    wss.on('connection', (ws: WebSocket, _req: IncomingMessage, identity: Omit<ChatWsClient, 'ws' | 'subscribedSessions' | 'isAlive'>) => {
      const client: ChatWsClient = {
        ws,
        ...identity,
        subscribedSessions: new Set<string>(),
        isAlive: true,
      };

      if (identity.guestSessionId) {
        client.subscribedSessions.add(identity.guestSessionId);
      }

      this.clients.add(client);

      this.sendToClient(client, {
        type: 'connected',
        actorKind: client.actorKind,
        userId: client.userId || null,
        guestSessionId: client.guestSessionId || null,
      });

      ws.on('pong', () => {
        client.isAlive = true;
      });

      // One message at a time, so "subscribe" has finished before the next message relies on it.
      let handled: Promise<void> = Promise.resolve();
      ws.on('message', (raw) => {
        handled = handled
          .then(() => this.handleIncomingMessage(client, String(raw || '')))
          .catch((err) => console.error('[Chat] Message handling failed:', err?.message));
      });

      ws.on('close', () => {
        this.clients.delete(client);
      });

      ws.on('error', () => {
        this.clients.delete(client);
      });
    });

    if (this.heartbeatInterval) {
      clearInterval(this.heartbeatInterval);
    }
    this.heartbeatInterval = setInterval(() => {
      for (const client of Array.from(this.clients)) {
        if (!client.isAlive) {
          this.clients.delete(client);
          try {
            client.ws.terminate();
          } catch {
            // ignore
          }
          continue;
        }
        client.isAlive = false;
        try {
          client.ws.ping();
        } catch {
          // ignore
        }
      }
    }, 30000);
    this.heartbeatInterval.unref();
  }

  private async authenticateUpgrade(
    request: IncomingMessage,
    parsedUrl: URL
  ): Promise<Omit<ChatWsClient, 'ws' | 'subscribedSessions' | 'isAlive'> | null> {
    const cookies = parseCookies(request.headers.cookie);

    // 1. Check short-lived signed wsToken (works cleanly in iframe / Vite dev / tests)
    const wsToken = parsedUrl.searchParams.get('wsToken');
    if (wsToken) {
      const claims = verifyChatWsToken(wsToken);
      if (claims) {
        if (claims.actorKind === 'guest' && claims.guestSessionId) {
          return {
            actorKind: 'guest',
            guestSessionId: claims.guestSessionId,
          };
        }
        if (claims.userId) {
          const rawUser = await db.findUserById(claims.userId);
          const user = rawUser ? await hydrateUserEffectiveAccess(rawUser) || rawUser : undefined;
          const isLockedStatus = Boolean(
            user &&
              !isProtectedSuperAdminSubject(user) &&
              (user.is_banned || (user.role === 'admin' && user.admin_type === 'employee' && user.is_suspended))
          );
          if (user && !isLockedStatus) {
            if (claims.actorKind === 'staff' && hasLiveChatPermission(user)) {
              return {
                actorKind: 'staff',
                userId: user.id,
                userName: user.name,
                userRole: user.role,
                isSuperAdmin: isSuperAdminUser(user),
              };
            }
            return {
              actorKind: 'customer',
              userId: user.id,
              userName: user.name,
              userRole: user.role,
            };
          }
        }
      }
    }

    // 2. Check HttpOnly JWT access_token or refresh_token cookie
    const accessCookie = cookies.access_token;
    const refreshCookie = cookies.refresh_token;
    const authHeader = request.headers.authorization;
    const bearer = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : undefined;
    const rawJwt = bearer || accessCookie;

    let authedUser: User | undefined;
    if (rawJwt) {
      try {
        const decoded = jwt.verify(rawJwt, JWT_ACCESS_SECRET) as { userId?: string; sessionVersion?: number };
        if (decoded?.userId) {
          const candidate = await db.findUserById(decoded.userId);
          if (
            candidate &&
            (decoded.sessionVersion === undefined ||
              Number(candidate.session_version || 1) === Number(decoded.sessionVersion))
          ) {
            authedUser = await hydrateUserEffectiveAccess(candidate) || candidate;
          }
        }
      } catch {
        // fallback to refresh cookie below
      }
    }
    if (!authedUser && refreshCookie) {
      try {
        const decoded = jwt.verify(refreshCookie, JWT_REFRESH_SECRET) as { userId?: string; sessionVersion?: number };
        if (decoded?.userId) {
          const candidate = await db.findUserById(decoded.userId);
          if (
            candidate &&
            (decoded.sessionVersion === undefined ||
              Number(candidate.session_version || 1) === Number(decoded.sessionVersion))
          ) {
            authedUser = await hydrateUserEffectiveAccess(candidate) || candidate;
          }
        }
      } catch {
        // ignore
      }
    }

    const isAuthedLockedStatus = Boolean(
      authedUser &&
        !isProtectedSuperAdminSubject(authedUser) &&
        (authedUser.is_banned ||
          (authedUser.role === 'admin' && authedUser.admin_type === 'employee' && authedUser.is_suspended))
    );

    if (authedUser && !isAuthedLockedStatus) {
      const modeParam = parsedUrl.searchParams.get('mode');
      if (modeParam === 'staff' && hasLiveChatPermission(authedUser)) {
        return {
          actorKind: 'staff',
          userId: authedUser.id,
          userName: authedUser.name,
          userRole: authedUser.role,
          isSuperAdmin: isSuperAdminUser(authedUser),
        };
      }
      if (authedUser.role === 'admin' && hasLiveChatPermission(authedUser) && modeParam !== 'customer') {
        return {
          actorKind: 'staff',
          userId: authedUser.id,
          userName: authedUser.name,
          userRole: authedUser.role,
          isSuperAdmin: isSuperAdminUser(authedUser),
        };
      }
      return {
        actorKind: 'customer',
        userId: authedUser.id,
        userName: authedUser.name,
        userRole: authedUser.role,
      };
    }

    // 3. Check scoped guest token via query params or guest_chat_token cookie
    const guestSessionId = parsedUrl.searchParams.get('guestSessionId') || cookies.guest_chat_session_id;
    const guestToken = parsedUrl.searchParams.get('guestToken') || cookies.guest_chat_token;
    if (guestSessionId && guestToken && this.guestSessionValidator) {
      if (await this.guestSessionValidator(guestSessionId, hashToken(guestToken))) {
        return {
          actorKind: 'guest',
          guestSessionId,
        };
      }
    }

    // 4. Allow anonymous read-only listener ONLY if explicitly subscribing to public config updates (still no session access)
    if (parsedUrl.searchParams.get('publicConfigOnly') === '1') {
      return {
        actorKind: 'guest',
      };
    }

    return null;
  }

  private async handleIncomingMessage(client: ChatWsClient, raw: string): Promise<void> {
    if (!raw || raw.length > 8192) return;
    let parsed: any;
    try {
      parsed = JSON.parse(raw);
    } catch {
      return;
    }

    const type = String(parsed?.type || '');
    if (type === 'ping') {
      this.sendToClient(client, { type: 'pong', ts: Date.now() });
      return;
    }

    if (type === 'subscribe') {
      const sessionId = String(parsed?.sessionId || '').trim();
      if (!sessionId) return;
      if (this.sessionAccessValidator && !(await this.sessionAccessValidator(client, sessionId))) {
        this.sendToClient(client, { type: 'error', error: 'Forbidden session subscription.' });
        return;
      }
      client.subscribedSessions.add(sessionId);
      this.sendToClient(client, { type: 'subscribed', sessionId });
      return;
    }

    if (type === 'unsubscribe') {
      const sessionId = String(parsed?.sessionId || '').trim();
      if (sessionId) client.subscribedSessions.delete(sessionId);
      return;
    }

    if (type === 'typing_start' || type === 'typing_stop') {
      const sessionId = String(parsed?.sessionId || '').trim();
      if (!sessionId) return;
      if (this.sessionAccessValidator && !(await this.sessionAccessValidator(client, sessionId))) {
        return;
      }
      const isTyping = type === 'typing_start';
      const senderKind: 'customer' | 'staff' = client.actorKind === 'staff' ? 'staff' : 'customer';
      const actorName =
        String(parsed?.actorName || '').trim().slice(0, 60) ||
        client.userName ||
        (senderKind === 'staff' ? 'Support Agent' : 'Customer');
      this.emitTyping({
        sessionId,
        isTyping,
        senderKind,
        actorName,
        actorId: client.userId,
      });
    }
  }

  public emitTyping(payload: TypingBroadcastPayload) {
    const timerKey = `${payload.sessionId}:${payload.senderKind}`;
    const existingTimer = this.typingTimeouts.get(timerKey);
    if (existingTimer) {
      clearTimeout(existingTimer);
      this.typingTimeouts.delete(timerKey);
    }

    if (payload.isTyping) {
      const autoClearTimer = setTimeout(() => {
        this.typingTimeouts.delete(timerKey);
        this.broadcastToSessionAndStaff(payload.sessionId, {
          type: 'typing',
          sessionId: payload.sessionId,
          isTyping: false,
          senderKind: payload.senderKind,
          actorName: payload.actorName,
          actorId: payload.actorId || null,
        });
      }, 4500);
      autoClearTimer.unref();
      this.typingTimeouts.set(timerKey, autoClearTimer);
    }

    this.broadcastToSessionAndStaff(payload.sessionId, {
      type: 'typing',
      sessionId: payload.sessionId,
      isTyping: payload.isTyping,
      senderKind: payload.senderKind,
      actorName: payload.actorName,
      actorId: payload.actorId || null,
    });
  }

  public clearTypingForSender(sessionId: string, senderKind: 'customer' | 'staff', actorName?: string) {
    const timerKey = `${sessionId}:${senderKind}`;
    const existingTimer = this.typingTimeouts.get(timerKey);
    if (existingTimer) {
      clearTimeout(existingTimer);
      this.typingTimeouts.delete(timerKey);
    }
    this.broadcastToSessionAndStaff(sessionId, {
      type: 'typing',
      sessionId,
      isTyping: false,
      senderKind,
      actorName: actorName || (senderKind === 'staff' ? 'Support Agent' : 'Customer'),
    });
  }

  public broadcastNewMessage(sessionId: string, message: any, sessionSummary?: any) {
    this.broadcastToSessionAndStaff(sessionId, {
      type: 'new_message',
      sessionId,
      message,
      session: sessionSummary || undefined,
    });
  }

  public broadcastMessageEdited(sessionId: string, message: any, sessionSummary?: any) {
    this.broadcastToSessionAndStaff(sessionId, {
      type: 'message_edited',
      sessionId,
      message,
      session: sessionSummary || undefined,
    });
  }

  public broadcastSessionUpdated(session: any) {
    if (!session?.id) return;
    this.broadcastToSessionAndStaff(session.id, {
      type: 'session_updated',
      sessionId: session.id,
      session,
    });
  }

  public pushStaffNotifications(created: Array<{ userId: string; notification: any }>, sessionSummary?: any) {
    if (!created || created.length === 0) return;
    const byUser = new Map<string, any>();
    for (const entry of created) {
      byUser.set(entry.userId, entry.notification);
    }

    for (const client of this.clients) {
      if (client.actorKind !== 'staff' || !client.userId) continue;
      const notif = byUser.get(client.userId);
      if (notif) {
        this.sendToClient(client, {
          type: 'notification',
          notification: notif,
          session: sessionSummary || undefined,
        });
      }
    }
  }

  public broadcastConfigUpdated(config: { settings: any; faqs: any[] }) {
    for (const client of this.clients) {
      this.sendToClient(client, {
        type: 'chat_config_updated',
        config,
      });
    }
  }

  /** Queued, because access checks query the database and events must still arrive in order. */
  private broadcastToSessionAndStaff(sessionId: string, eventPayload: Record<string, any>) {
    database.afterCommit(() => {
      this.deliveries = this.deliveries
        .then(() => this.deliverToSessionAndStaff(sessionId, eventPayload))
        .catch((err) => console.error('[Chat] Broadcast failed:', err?.message));
    });
  }

  private async deliverToSessionAndStaff(sessionId: string, eventPayload: Record<string, any>): Promise<void> {
    for (const client of this.clients) {
      if (client.ws.readyState !== WebSocket.OPEN) continue;

      if (client.actorKind === 'staff') {
        if (!this.sessionAccessValidator || (await this.sessionAccessValidator(client, sessionId))) {
          this.sendToClient(client, eventPayload);
        }
        continue;
      }

      if (client.subscribedSessions.has(sessionId)) {
        this.sendToClient(client, eventPayload);
      }
    }
  }

  private sendToClient(client: ChatWsClient, payload: Record<string, any>) {
    if (client.ws.readyState !== WebSocket.OPEN) return;
    try {
      client.ws.send(JSON.stringify(payload));
    } catch {
      // ignore send failures on closing sockets
    }
  }
}

export const chatWebSocketHub = new ChatWebSocketHub();

export function attachChatWebSocketServer(httpServer: HttpServer) {
  chatWebSocketHub.attach(httpServer);
}
