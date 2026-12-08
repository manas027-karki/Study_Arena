import { createServer } from 'node:http';

import { createApp } from './app';
import { connectDatabase, disconnectDatabase } from './config/database';
import { env } from './config/env';
import { createSocketServer } from './realtime/socket';

async function start(): Promise<void> {
  await connectDatabase();
  console.info('Connected to MongoDB.');

  const app = createApp();
  const httpServer = createServer(app);
  createSocketServer(httpServer);

  const server = httpServer.listen(env.port, () => {
    console.info(`QuizArena API listening on port ${env.port}.`);
  });

  let isShuttingDown = false;

  const shutdown = (signal: NodeJS.Signals): void => {
    if (isShuttingDown) {
      return;
    }

    isShuttingDown = true;
    console.info(`Received ${signal}; closing QuizArena API.`);

    server.close((error) => {
      void (async () => {
        if (error !== undefined) {
          console.error('Failed to close QuizArena API cleanly.', error);
          process.exitCode = 1;
        }

        try {
          await disconnectDatabase();
        } catch (disconnectError: unknown) {
          console.error('Failed to disconnect from MongoDB cleanly.', disconnectError);
          process.exitCode = 1;
        }

        process.exit();
      })();
    });
  };

  process.once('SIGINT', () => {
    shutdown('SIGINT');
  });

  process.once('SIGTERM', () => {
    shutdown('SIGTERM');
  });
}

void start().catch((error: unknown) => {
  console.error('Failed to start QuizArena API.', error);
  process.exit(1);
});
