import { Router } from 'express';

import { loginHandler, meHandler, registerHandler } from './auth.controller';
import { requireAuth } from './auth.middleware';

export const authRouter = Router();

authRouter.post('/register', registerHandler);
authRouter.post('/login', loginHandler);
authRouter.get('/me', requireAuth, meHandler);
