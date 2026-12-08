import type { ErrorRequestHandler, RequestHandler } from 'express';

import { AppError } from '../errors/app-error';

type ErrorResponse = Readonly<{
  error: Readonly<{
    code: string;
    message: string;
  }>;
}>;

export const notFoundHandler: RequestHandler = (request, _response, next) => {
  next(
    new AppError(404, 'NOT_FOUND', `Route ${request.method} ${request.originalUrl} was not found.`),
  );
};

export const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
  const appError =
    error instanceof AppError
      ? error
      : new AppError(500, 'INTERNAL_SERVER_ERROR', 'An unexpected error occurred.');

  const payload: ErrorResponse = {
    error: {
      code: appError.code,
      message: appError.message,
    },
  };

  response.status(appError.statusCode).json(payload);
};
