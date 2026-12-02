import { NextFunction, Request, Response } from 'express';
import { metricsProxyService } from '../services/metricsProxyService';

export const metricsProxyController = {
  async summary(req: Request, res: Response, next: NextFunction) {
    try {
      const { statusCode, body } = await metricsProxyService.forwardJson('summary', {
        from: req.query.from as string | undefined,
        to: req.query.to as string | undefined,
        site_id: req.query.site_id as string | undefined,
      });
      res.status(statusCode).json(body);
    } catch (error) {
      next(error);
    }
  },

  async pages(req: Request, res: Response, next: NextFunction) {
    try {
      const { statusCode, body } = await metricsProxyService.forwardJson('pages', {
        from: req.query.from as string | undefined,
        to: req.query.to as string | undefined,
        limit: req.query.limit as string | undefined,
      });
      res.status(statusCode).json(body);
    } catch (error) {
      next(error);
    }
  },

  async sources(req: Request, res: Response, next: NextFunction) {
    try {
      const { statusCode, body } = await metricsProxyService.forwardJson('sources', {
        from: req.query.from as string | undefined,
        to: req.query.to as string | undefined,
        limit: req.query.limit as string | undefined,
      });
      res.status(statusCode).json(body);
    } catch (error) {
      next(error);
    }
  },

  async timeseries(req: Request, res: Response, next: NextFunction) {
    try {
      const { statusCode, body } = await metricsProxyService.forwardJson('timeseries', {
        from: req.query.from as string | undefined,
        to: req.query.to as string | undefined,
        interval: req.query.interval as string | undefined,
      });
      res.status(statusCode).json(body);
    } catch (error) {
      next(error);
    }
  },

  async exportReport(req: Request, res: Response, next: NextFunction) {
    try {
      const { statusCode, contentType, text } = await metricsProxyService.forwardExport({
        from: req.query.from as string | undefined,
        to: req.query.to as string | undefined,
        interval: req.query.interval as string | undefined,
        format: req.query.format as string | undefined,
      });
      res.setHeader('Content-Type', contentType);
      if (req.query.format === 'csv') {
        res.setHeader('Content-Disposition', 'attachment; filename="educontrol-metrics.csv"');
      }
      res.status(statusCode).send(text);
    } catch (error) {
      next(error);
    }
  },
};
