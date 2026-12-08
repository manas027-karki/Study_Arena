import { createApp } from './app';
import { env } from './config/env';

const app = createApp();

const server = app.listen(env.port, () => {
  console.info(`QuizArena API listening on port ${env.port}.`);
});

function shutdown(signal: NodeJS.Signals): void {
  console.info(`Received ${signal}; closing QuizArena API.`);

  server.close((error) => {
    if (error !== undefined) {
      console.error('Failed to close QuizArena API cleanly.', error);
      process.exitCode = 1;
    }

    process.exit();
  });
}

process.once('SIGINT', () => {
  shutdown('SIGINT');
});

process.once('SIGTERM', () => {
  shutdown('SIGTERM');
});
