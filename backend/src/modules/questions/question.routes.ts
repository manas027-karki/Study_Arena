import { Router } from 'express';

import { requireAuth, requireRole } from '../auth/auth.middleware';
import { createQuestionHandler, listQuestionsHandler } from './question.controller';

export const questionRouter = Router();

questionRouter.use(requireAuth, requireRole('ADMIN'));
questionRouter.post('/', createQuestionHandler);
questionRouter.get('/', listQuestionsHandler);
