import { createApp } from './app';
import { prisma } from './config/database';
import { env } from './config/env';
import { logger } from './common/services/logger.service';

async function startServer() {
  try {
    await prisma.$connect();
    logger.info('Connected to PostgreSQL database');

    const app = createApp();
    app.listen(env.PORT, () => {
      logger.info(`${env.APP_NAME} backend listening on port ${env.PORT}`, {
        apiPrefix: env.API_PREFIX,
        swaggerDocs: `http://localhost:${env.PORT}/api/docs`,
      });
    });
  } catch (error) {
    logger.error('Failed to start server', {
      error: error instanceof Error ? error.message : String(error),
    });
    process.exit(1);
  }
}

startServer();
