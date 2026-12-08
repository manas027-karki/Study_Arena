import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';

import { env, type Environment } from './config/env';
import { authRouter } from './modules/auth/auth.routes';
import { healthRouter } from './modules/health/health.routes';
import { questionRouter } from './modules/questions/question.routes';
import { roomRouter } from './modules/rooms/room.routes';
import { subjectRouter } from './modules/subjects/subject.routes';
import { errorHandler, notFoundHandler } from './shared/http/error.middleware';

export type CreateAppOptions = Readonly<{
  environment?: Environment;
}>;

export function createApp(options: CreateAppOptions = {}): Express {
  const environment = options.environment ?? env;
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  app.use(
    cors({
      origin: environment.corsOrigin,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '16kb' }));

  app.use('/api/v1/health', healthRouter);
  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/subjects', subjectRouter);
  app.use('/api/v1/questions', questionRouter);
  app.use('/api/v1/rooms', roomRouter);

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
