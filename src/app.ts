import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import morgan from 'morgan';
import swaggerUi from 'swagger-ui-express';
import { corsOptions } from './config/cors';
import { env } from './config/env';
import { securityMiddleware } from './config/security';
import { swaggerSpec } from './config/swagger';
import { LOCAL_UPLOAD_ROOT } from './integrations/storage/localStorage.adapter';
import { errorHandler } from './middleware/errorHandler';
import { apiRateLimiter } from './middleware/rateLimiter';
import { apiV1Router } from './routes';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);

  app.use(securityMiddleware);
  app.use(cors(corsOptions));
  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());
  app.use(apiRateLimiter);

  if (env.NODE_ENV !== 'test') {
    app.use(morgan('dev', { skip: (req) => /\/(?:media\/files|demos\/assets)\//.test(req.path) }));
  }

  // Serve locally uploaded files (profile photos, certificates, demo videos) when STORAGE_PROVIDER=local
  app.use('/uploads', express.static(LOCAL_UPLOAD_ROOT, { dotfiles: 'deny' }));

  app.get('/', (_req, res) => {
    res.json({
      success: true,
      message: `${env.APP_NAME} API is running`,
      health: `${env.API_PREFIX}/health`,
      ...(env.NODE_ENV !== 'production' ? { docs: '/api/docs' } : {}),
    });
  });

  if (env.NODE_ENV !== 'production') {
    app.use(
      '/api/docs',
      swaggerUi.serve,
      swaggerUi.setup(swaggerSpec, {
        swaggerOptions: {
          tagsSorter: 'alpha',
          docExpansion: 'list',
          persistAuthorization: true,
        },
      }),
    );
  }
  app.use(env.API_PREFIX, apiV1Router);

  app.use((_req, res) => {
    res.status(404).json({
      success: false,
      code: 'ROUTE_NOT_FOUND',
      message: 'API endpoint not found',
    });
  });

  app.use(errorHandler);
  return app;
}
