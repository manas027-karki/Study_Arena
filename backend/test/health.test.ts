import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../src/app';

describe('GET /api/v1/health', () => {
  it('returns the API health payload', async () => {
    const response = await request(createApp()).get('/api/v1/health').expect(200);

    expect(response.body.data).toMatchObject({
      status: 'ok',
      service: 'quizarena-api',
      database: 'disconnected',
    });
    expect(response.body.data.timestamp).toEqual(expect.any(String));
  });

  it('returns a safe error for an unknown route', async () => {
    const response = await request(createApp()).get('/unknown').expect(404);

    expect(response.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: 'Route GET /unknown was not found.',
      },
    });
  });
});
