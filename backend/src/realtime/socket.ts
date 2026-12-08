import type { Server as HttpServer } from 'node:http';

import { Server } from 'socket.io';

import { env } from '../config/env';
import { verifyAccessToken } from '../modules/auth/token';
import { RoomModel } from '../modules/rooms/room.model';

type SocketAuthPayload = {
  userId: string;
  role: 'STUDENT' | 'ADMIN';
};

declare module 'socket.io' {
  interface SocketData {
    auth?: SocketAuthPayload;
  }
}

export function createSocketServer(httpServer: HttpServer): Server {
  const io = new Server(httpServer, {
    cors: {
      origin: env.corsOrigin,
      credentials: true,
    },
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth.token;
    if (typeof token !== 'string' || token.trim().length === 0) {
      next(new Error('UNAUTHORIZED'));
      return;
    }

    try {
      const payload = verifyAccessToken(token);
      socket.data.auth = { userId: payload.sub, role: payload.role };
      next();
    } catch {
      next(new Error('UNAUTHORIZED'));
    }
  });

  io.on('connection', (socket) => {
    socket.on('room:join', async ({ code }: { code?: string }) => {
      const auth = socket.data.auth;
      if (auth === undefined || typeof code !== 'string') return;

      const normalizedCode = code.trim().toUpperCase();
      const room = await RoomModel.findOne({ code: normalizedCode }).lean();
      if (room === null) return;

      const isMember = room.members.some((member) => String(member.userId) === auth.userId);
      if (!isMember) return;

      await socket.join(`room:${normalizedCode}`);
      io.to(`room:${normalizedCode}`).emit('room:state', { data: { room } });
    });

    socket.on('room:leave', async ({ code }: { code?: string }) => {
      if (typeof code !== 'string') return;
      await socket.leave(`room:${code.trim().toUpperCase()}`);
    });
  });

  return io;
}
