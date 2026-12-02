import { NextFunction, Request, Response } from 'express';
import { isDatabaseConnected } from '../config/database';
import { env } from '../config/env';

export const healthController = {
  async check(_req: Request, res: Response, _next: NextFunction) {
    const dbReady = isDatabaseConnected();
    const statusCode = dbReady ? 200 : 503;

    res.status(statusCode).json({
      status: dbReady ? 'ok' : 'degraded',
      service: 'educontrol-cms-api',
      database: dbReady ? 'connected' : 'disconnected',
      environment: env.nodeEnv,
      timestamp: new Date().toISOString(),
    });
  },
};
