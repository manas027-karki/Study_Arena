import type { RequestHandler } from 'express';

import { AppError } from '../../shared/errors/app-error';
import { createQuestionSchema, listQuestionsQuerySchema } from './question.schemas';
import { createQuestion, listQuestions } from './question.service';

export const createQuestionHandler: RequestHandler = async (request, response, next) => {
  try {
    if (request.auth === undefined) {
      next(new AppError(401, 'UNAUTHORIZED', 'Authentication is required.'));
      return;
    }

    const parsed = createQuestionSchema.safeParse(request.body);
    if (!parsed.success) {
      next(new AppError(400, 'VALIDATION_ERROR', 'Invalid question payload.'));
      return;
    }

    const result = await createQuestion(parsed.data, request.auth.userId);
    response.status(201).json(result);
  } catch (error: unknown) {
    next(error);
  }
};

export const listQuestionsHandler: RequestHandler = async (request, response, next) => {
  try {
    const parsed = listQuestionsQuerySchema.safeParse(request.query);
    if (!parsed.success) {
      next(new AppError(400, 'VALIDATION_ERROR', 'Invalid question query.'));
      return;
    }

    const result = await listQuestions(parsed.data);
    response.status(200).json(result);
  } catch (error: unknown) {
    next(error);
  }
};
