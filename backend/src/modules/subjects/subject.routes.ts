import { Router } from 'express';

import { requireAuth, requireRole } from '../auth/auth.middleware';
import { createSubjectHandler, listSubjectsHandler } from './subject.controller';

export const subjectRouter = Router();

subjectRouter.get('/', requireAuth, listSubjectsHandler);
subjectRouter.post('/', requireAuth, requireRole('ADMIN'), createSubjectHandler);
