import type { RequestHandler } from 'express';

import { AppError } from '../../shared/errors/app-error';
import { createSubjectSchema } from './subject.schemas';
import { createSubject, listActiveSubjects } from './subject.service';

export const listSubjectsHandler: RequestHandler = async (_request, response, next) => {
  try {
    const result = await listActiveSubjects();
    response.status(200).json(result);
  } catch (error: unknown) {
    next(error);
  }
};

export const createSubjectHandler: RequestHandler = async (request, response, next) => {
  try {
    if (request.auth === undefined) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required.'));
      return;
    }

    const parsed = createSubjectSchema.safeParse(request.body);
    if (!parsed.success) {
      next(new AppError(400, 'VALIDATION_ERROR', 'Invalid subject payload.'));
      return;
    }

    const result = await createSubject(parsed.data, request.auth.userId);
    response.status(201).json(result);
  } catch (error: unknown) {
    next(error);
  }
};
