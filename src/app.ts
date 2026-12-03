import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { connectDatabase, isDatabaseConnected } from './config/database';
import { env } from './config/env';
import { errorHandler } from './middlewares/errorHandler';
import { v1Router } from './routes/v1Routes';

export function createApp() {
  const app = express();

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          callback(null, true);
          return;
        }
        if (env.corsOrigins.includes('*') || env.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origen no permitido por CORS: ${origin}`));
      },
      credentials: true,
      allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key', 'X-Cron-Secret'],
      methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    })
  );

  app.use(express.json({ limit: '2mb' }));

  app.use((req, res, next) => {
    req.setTimeout(10000);
    res.setTimeout(10000);
    next();
  });

  // Asegura conexión a MongoDB en entornos serverless antes de procesar /api/v1/*
  app.use('/api/v1', async (req, _res, next) => {
    if (req.path === '/health' && !env.mongoUri) {
      next();
      return;
    }
    if (!isDatabaseConnected() && env.mongoUri) {
      try {
        await connectDatabase();
      } catch (err) {
        if (req.path !== '/health') {
          next(err);
          return;
        }
      }
    }
    next();
  });

  app.get('/', (_req, res) => {
    res.status(200).json({
      service: 'educontrol-cms-api',
      docs: '/api/v1/health',
    });
  });

  app.use('/api/v1', v1Router);
  app.use(errorHandler);

  return app;
}

export default createApp();
