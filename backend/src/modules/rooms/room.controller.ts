import type { RequestHandler } from 'express';

import { AppError } from '../../shared/errors/app-error';
import { createRoomSchema, joinRoomSchema } from './room.schemas';
import { createRoom, getRoomByCode, joinRoomByCode } from './room.service';

export const createRoomHandler: RequestHandler = async (request, response, next) => {
  try {
    if (request.auth === undefined) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required.'));
      return;
    }
    const parsed = createRoomSchema.safeParse(request.body);
    if (!parsed.success) {
      next(new AppError(400, 'VALIDATION_ERROR', 'Invalid room payload.'));
      return;
    }
    const result = await createRoom(parsed.data, request.auth.userId);
    response.status(201).json(result);
  } catch (error: unknown) {
    next(error);
  }
};

export const joinRoomHandler: RequestHandler = async (request, response, next) => {
  try {
    if (request.auth === undefined) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required.'));
      return;
    }
    const parsed = joinRoomSchema.safeParse(request.body);
    if (!parsed.success) {
      next(new AppError(400, 'VALIDATION_ERROR', 'Invalid join payload.'));
      return;
    }
    const result = await joinRoomByCode(parsed.data.code, request.auth.userId);
    response.status(200).json(result);
  } catch (error: unknown) {
    next(error);
  }
};

export const getRoomHandler: RequestHandler = async (request, response, next) => {
  try {
    if (request.auth === undefined) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required.'));
      return;
    }
    const code = typeof request.params.code === 'string' ? request.params.code : '';
    if (code.trim().length === 0) {
      next(new AppError(400, 'VALIDATION_ERROR', 'Room code is required.'));
      return;
    }
    const result = await getRoomByCode(code, request.auth.userId);
    response.status(200).json(result);
  } catch (error: unknown) {
    next(error);
  }
};
