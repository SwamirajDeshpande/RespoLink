/**
 * Thin wrapper around the Socket.IO server so domain services can publish
 * events without depending on the transport. When no server is attached
 * (unit tests), emits are recorded in memory instead.
 *
 * Rooms
 *   user:{id}      private notifications for one account
 *   org:{id}       staff of one provider organisation (offers, unit updates)
 *   request:{id}   everyone authorised to follow one emergency request
 *   admin          platform administrators
 */
import type { Server } from 'socket.io';

let io: Server | null = null;
export const emitted: { room: string; event: string; payload: unknown }[] = [];

export function attachIo(server: Server | null): void {
  io = server;
}

function emit(room: string, event: string, payload: unknown): void {
  if (io) io.to(room).emit(event, payload);
  else if (process.env.NODE_ENV === 'test') emitted.push({ room, event, payload });
}

export const realtime = {
  toUser: (userId: number, event: string, payload: unknown) => emit(`user:${userId}`, event, payload),
  toOrg: (orgId: number, event: string, payload: unknown) => emit(`org:${orgId}`, event, payload),
  toRequest: (requestId: number, event: string, payload: unknown) => emit(`request:${requestId}`, event, payload),
  toAdmins: (event: string, payload: unknown) => emit('admin', event, payload),
  /** Remove every socket from a request room (e.g. a provider whose offer expired loses access). */
  evictOrgFromRequest: (orgId: number, requestId: number) => {
    if (io) io.in(`org:${orgId}`).socketsLeave(`request:${requestId}`);
  },
};
