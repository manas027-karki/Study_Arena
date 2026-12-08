import 'dotenv/config';

import { z } from 'zod';

const environmentSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(4000),
  CORS_ORIGIN: z.string().url().default('http://localhost:5173'),
  MONGODB_URI: z.string().min(1).default('mongodb://127.0.0.1:27017/quizarena'),
  JWT_ACCESS_SECRET: z.string().min(16).default('dev-access-secret-change-me'),
  JWT_ACCESS_EXPIRES_IN: z.string().min(1).default('15m'),
});

export type Environment = Readonly<{
  nodeEnv: 'development' | 'test' | 'production';
  port: number;
  corsOrigin: string;
  mongodbUri: string;
  jwtAccessSecret: string;
  jwtAccessExpiresIn: string;
}>;

export function parseEnvironment(environment: NodeJS.ProcessEnv): Environment {
  const result = environmentSchema.safeParse(environment);

  if (!result.success) {
    throw new Error(`Invalid environment configuration: ${result.error.message}`);
  }

  return {
    nodeEnv: result.data.NODE_ENV,
    port: result.data.PORT,
    corsOrigin: result.data.CORS_ORIGIN,
    mongodbUri: result.data.MONGODB_URI,
    jwtAccessSecret: result.data.JWT_ACCESS_SECRET,
    jwtAccessExpiresIn: result.data.JWT_ACCESS_EXPIRES_IN,
  };
}

export const env = parseEnvironment(process.env);
