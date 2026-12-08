import type { RequestHandler } from 'express';

import { isDatabaseConnected } from '../../config/database';

type HealthResponse = Readonly<{
  data: Readonly<{
    status: 'ok';
    service: 'quizarena-api';
    database: 'connected' | 'disconnected';
    timestamp: string;
  }>;
}>;

export const getHealth: RequestHandler = (_request, response) => {
  const payload: HealthResponse = {
    data: {
      status: 'ok',
      service: 'quizarena-api',
      database: isDatabaseConnected() ? 'connected' : 'disconnected',
      timestamp: new Date().toISOString(),
    },
  };

  response.status(200).json(payload);
};
