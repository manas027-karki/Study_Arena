import type { RequestHandler } from 'express';

type HealthResponse = Readonly<{
  data: Readonly<{
    status: 'ok';
    service: 'quizarena-api';
    timestamp: string;
  }>;
}>;

export const getHealth: RequestHandler = (_request, response) => {
  const payload: HealthResponse = {
    data: {
      status: 'ok',
      service: 'quizarena-api',
      timestamp: new Date().toISOString(),
    },
  };

  response.status(200).json(payload);
};
