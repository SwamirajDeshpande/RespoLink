/**
 * Socket.IO server.
 *
 * Handshake auth: { token } (JWT access token) or { guestToken } for guest requests.
 * Sockets are placed in their private rooms automatically; joining a request room
 * requires the same access check as GET /api/requests/:id.
 */
import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import { config } from '../config';
import { getDb } from '../db/database';
import { loadAuthUser, verifyAccessToken, type AuthUser } from '../modules/auth/authService';
import { getRequestView, resolveAccess } from '../modules/requests/requestService';
import { isAllowedOrigin } from '../app';
import { attachIo } from './realtime';

interface SocketData {
  user: AuthUser | null;
  guestToken: string | null;
}

export function createSocketServer(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: { origin: (origin, cb) => cb(null, isAllowedOrigin(origin)), credentials: true },
    pingInterval: 10_000,
    pingTimeout: 8_000,
  });

  io.use((socket, next) => {
    const auth = socket.handshake.auth as { token?: string; guestToken?: string };
    const data = socket.data as SocketData;
    data.user = null;
    data.guestToken = typeof auth.guestToken === 'string' ? auth.guestToken : null;
    if (auth.token) {
      try {
        const { userId } = verifyAccessToken(auth.token);
        const user = loadAuthUser(userId);
        if (!user || user.status !== 'ACTIVE') return next(new Error('UNAUTHORIZED'));
        data.user = user;
      } catch {
        return next(new Error('UNAUTHORIZED'));
      }
    }
    next();
  });

  io.on('connection', (socket: Socket) => {
    const { user } = socket.data as SocketData;
    if (user) {
      socket.join(`user:${user.id}`);
      if (user.staff) socket.join(`org:${user.staff.orgId}`);
      if (user.role === 'ADMIN') socket.join('admin');
    }

    socket.on('request:subscribe', (payload: { requestId?: number; guestToken?: string }, ack?: (r: unknown) => void) => {
      const requestId = Number(payload?.requestId);
      const data = socket.data as SocketData;
      const guestToken = payload?.guestToken ?? data.guestToken;
      try {
        const row = getDb().get('SELECT * FROM emergency_requests WHERE id = ?', [requestId]);
        // Re-load the user so suspensions or org changes take effect on resubscribe.
        const fresh = data.user ? loadAuthUser(data.user.id) : null;
        if (!row || !resolveAccess(row, { user: fresh, guestToken })) {
          ack?.({ ok: false, error: 'FORBIDDEN' });
          return;
        }
        socket.join(`request:${requestId}`);
        ack?.({ ok: true, request: getRequestView(requestId, { user: fresh, guestToken }) });
      } catch {
        ack?.({ ok: false, error: 'ERROR' });
      }
    });

    socket.on('request:unsubscribe', (payload: { requestId?: number }) => {
      socket.leave(`request:${Number(payload?.requestId)}`);
    });

    // Latency probe used by the demo/performance page.
    socket.on('ping:latency', (sentAt: number, ack?: (r: { sentAt: number; serverAt: number }) => void) => {
      ack?.({ sentAt, serverAt: Date.now() });
    });
  });

  attachIo(io);
  if (!config.isTest) console.log('[socket] Socket.IO ready');
  return io;
}
