import type { RequestHandler } from 'express';

import { AppError } from '../../shared/errors/app-error';
import { loginSchema, registerSchema } from './auth.schemas';
import { getCurrentUser, login, register } from './auth.service';

export const registerHandler: RequestHandler = async (request, response, next) => {
  try {
    const parsed = registerSchema.safeParse(request.body);
    if (!parsed.success) {
      next(new AppError(400, 'VALIDATION_ERROR', 'Invalid registration payload.'));
      return;
    }

    const result = await register(parsed.data);
    response.status(201).json(result);
  } catch (error: unknown) {
    next(error);
  }
};

export const loginHandler: RequestHandler = async (request, response, next) => {
  try {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      next(new AppError(400, 'VALIDATION_ERROR', 'Invalid login payload.'));
      return;
    }

    const result = await login(parsed.data);
    response.status(200).json(result);
  } catch (error: unknown) {
    next(error);
  }
};

export const meHandler: RequestHandler = async (request, response, next) => {
  try {
    if (request.auth === undefined) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required.'));
      return;
    }

    const result = await getCurrentUser(request.auth.userId);
    response.status(200).json(result);
  } catch (error: unknown) {
    next(error);
  }
};
