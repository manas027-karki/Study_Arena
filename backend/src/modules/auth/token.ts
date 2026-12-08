import jwt from 'jsonwebtoken';

import { env } from '../../config/env';
import type { AuthTokenPayload } from './auth.types';

export function signAccessToken(payload: AuthTokenPayload): string {
  return jwt.sign(payload, env.jwtAccessSecret, {
    expiresIn: env.jwtAccessExpiresIn,
  } as jwt.SignOptions);
}

export function verifyAccessToken(token: string): AuthTokenPayload {
  const decoded = jwt.verify(token, env.jwtAccessSecret);

  if (
    typeof decoded !== 'object' ||
    decoded === null ||
    !('sub' in decoded) ||
    !('role' in decoded)
  ) {
    throw new Error('Invalid token payload.');
  }

  const sub = decoded.sub;
  const role = decoded.role;

  if (typeof sub !== 'string' || (role !== 'STUDENT' && role !== 'ADMIN')) {
    throw new Error('Invalid token payload.');
  }

  return { sub, role };
}
