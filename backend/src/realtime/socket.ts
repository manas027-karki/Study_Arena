import type { Server as HttpServer } from 'node:http';

import { Server } from 'socket.io';

import { env } from '../config/env';
import { verifyAccessToken } from '../modules/auth/token';
import { RoomModel } from '../modules/rooms/room.model';
import {
  advanceOrFinish,
  getCurrentQuestionPayload,
  revealCurrentQuestion,
  setRuntimeTimer,
  startGame,
  submitAnswer,
} from '../modules/game/game.service';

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

  async function emitRoomState(code: string): Promise<void> {
    const room = await RoomModel.findOne({ code: code.toUpperCase() }).lean();
    if (room !== null) {
      io.to(`room:${code.toUpperCase()}`).emit('room:state', { data: { room } });
    }
  }

  async function scheduleQuestionAdvance(code: string, deadlineMs: number): Promise<void> {
    const delay = Math.max(0, deadlineMs - Date.now());
    const timer = setTimeout(async () => {
      try {
        const reveal = await revealCurrentQuestion(code);
        io.to(`room:${code.toUpperCase()}`).emit('game:question:result', reveal);

        const next = await advanceOrFinish(code);
        if (next.data.finished) {
          io.to(`room:${code.toUpperCase()}`).emit('game:finished', next);
          await emitRoomState(code);
          return;
        }

        io.to(`room:${code.toUpperCase()}`).emit('game:question', {
          data: { question: next.data.question },
        });
        await scheduleQuestionAdvance(code, new Date(next.data.question.deadlineAt).getTime());
      } catch (error: unknown) {
        io.to(`room:${code.toUpperCase()}`).emit('game:error', {
          error: { code: 'GAME_ERROR', message: 'Game progression failed.' },
        });
        console.error('Game progression error', error);
      }
    }, delay);

    setRuntimeTimer(code, timer);
  }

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

    socket.on('room:ready', async ({ code, isReady }: { code?: string; isReady?: boolean }) => {
      const auth = socket.data.auth;
      if (auth === undefined || typeof code !== 'string' || typeof isReady !== 'boolean') return;
      const normalizedCode = code.trim().toUpperCase();
      const room = await RoomModel.findOne({ code: normalizedCode });
      if (room === null || room.status !== 'WAITING') return;
      const member = room.members.find((m) => String(m.userId) === auth.userId);
      if (member === undefined) return;
      member.isReady = isReady;
      await room.save();
      await emitRoomState(normalizedCode);
    });

    socket.on('game:start', async ({ code }: { code?: string }) => {
      const auth = socket.data.auth;
      if (auth === undefined || typeof code !== 'string') return;
      const normalizedCode = code.trim().toUpperCase();
      try {
        const started = await startGame(normalizedCode, auth.userId);
        await emitRoomState(normalizedCode);
        const questionPayload = getCurrentQuestionPayload(normalizedCode);
        io.to(`room:${normalizedCode}`).emit('game:started', {
          data: { matchId: started.matchId },
        });
        io.to(`room:${normalizedCode}`).emit('game:question', questionPayload);
        const deadline = new Date(questionPayload.data.question.deadlineAt).getTime();
        await scheduleQuestionAdvance(normalizedCode, deadline);
      } catch (error: unknown) {
        const message = error instanceof Error ? error.message : 'Could not start game.';
        socket.emit('game:error', { error: { code: 'GAME_START_FAILED', message } });
      }
    });

    socket.on(
      'game:answer:submit',
      async ({ code, selectedOptionId }: { code?: string; selectedOptionId?: string }) => {
        const auth = socket.data.auth;
        if (auth === undefined || typeof code !== 'string' || typeof selectedOptionId !== 'string')
          return;
        const normalizedCode = code.trim().toUpperCase();
        try {
          const result = await submitAnswer(normalizedCode, auth.userId, selectedOptionId);
          socket.emit('game:answer:ack', result);

          if (result.data.accepted && result.data.allAnswered) {
            const reveal = await revealCurrentQuestion(normalizedCode);
            if (!('alreadyClosed' in reveal.data)) {
              io.to(`room:${normalizedCode}`).emit('game:question:result', reveal);
              const next = await advanceOrFinish(normalizedCode);
              if (next.data.finished) {
                io.to(`room:${normalizedCode}`).emit('game:finished', next);
                await emitRoomState(normalizedCode);
              } else {
                io.to(`room:${normalizedCode}`).emit('game:question', {
                  data: { question: next.data.question },
                });
                await scheduleQuestionAdvance(
                  normalizedCode,
                  new Date(next.data.question.deadlineAt).getTime(),
                );
              }
            }
          }
        } catch (error: unknown) {
          const message = error instanceof Error ? error.message : 'Could not submit answer.';
          socket.emit('game:error', { error: { code: 'ANSWER_SUBMIT_FAILED', message } });
        }
      },
    );
  });

  return io;
}
