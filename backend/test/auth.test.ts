import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../src/app';

describe('Auth routes', () => {
  it('rejects invalid registration payloads', async () => {
    const response = await request(createApp())
      .post('/api/v1/auth/register')
      .send({ email: 'bad', password: 'short', displayName: 'A' })
      .expect(400);

    expect(response.body).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid registration payload.',
      },
    });
  });

  it('rejects invalid login payloads', async () => {
    const response = await request(createApp())
      .post('/api/v1/auth/login')
      .send({ email: 'not-an-email', password: '' })
      .expect(400);

    expect(response.body).toEqual({
      error: {
        code: 'VALIDATION_ERROR',
        message: 'Invalid login payload.',
      },
    });
  });

  it('requires authentication for /me', async () => {
    const response = await request(createApp()).get('/api/v1/auth/me').expect(401);

    expect(response.body).toEqual({
      error: {
        code: 'UNAUTHORIZED',
        message: 'Authentication is required.',
      },
    });
  });
});
