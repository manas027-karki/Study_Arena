import request from 'supertest';
import { describe, expect, it } from 'vitest';

import { createApp } from '../src/app';
import { signAccessToken } from '../src/modules/auth/token';

describe('Role-protected routes', () => {
  it('rejects question creation without auth', async () => {
    const response = await request(createApp()).post('/api/v1/questions').send({}).expect(401);
    expect(response.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects question creation for non-admin users', async () => {
    const token = signAccessToken({ sub: '665a1d7a7727845c1bba2011', role: 'STUDENT' });
    const response = await request(createApp())
      .post('/api/v1/questions')
      .set('Authorization', `Bearer ${token}`)
      .send({})
      .expect(403);

    expect(response.body).toEqual({
      error: {
        code: 'FORBIDDEN',
        message: 'You do not have permission to perform this action.',
      },
    });
  });

  it('rejects subject creation for non-admin users', async () => {
    const token = signAccessToken({ sub: '665a1d7a7727845c1bba2011', role: 'STUDENT' });
    const response = await request(createApp())
      .post('/api/v1/subjects')
      .set('Authorization', `Bearer ${token}`)
      .send({ name: 'Math', slug: 'math' })
      .expect(403);

    expect(response.body.error.code).toBe('FORBIDDEN');
  });
});
