import { NextFunction, Request, Response } from 'express';
import { mediaService } from '../services/mediaService';

export const mediaController = {
  async upload(req: Request, res: Response, next: NextFunction) {
    try {
      const forwardedProto = req.headers['x-forwarded-proto'];
      const proto = Array.isArray(forwardedProto)
        ? forwardedProto[0]
        : forwardedProto || req.protocol;
      const host = req.get('host');
      const inferredBase = host ? `${proto}://${host}` : undefined;

      const created = await mediaService.uploadMedia({
        file: req.file,
        alt_text: req.body?.alt_text,
        caption: req.body?.caption,
        uploaded_by: req.user!.user_id,
        baseUrl: process.env.PUBLIC_CMS_URL || inferredBase,
      });
      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  },

  async list(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await mediaService.listMedia({
        page: req.query.page ? Number(req.query.page) : 1,
        per_page: req.query.per_page ? Number(req.query.per_page) : 24,
        q: req.query.q as string | undefined,
        mime_prefix: req.query.mime_prefix as string | undefined,
      });
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },

  async serveFile(req: Request, res: Response, next: NextFunction) {
    try {
      const media = await mediaService.getMediaFile(String(req.params.media_id));
      res.setHeader('Content-Type', media.mime_type);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
      res.status(200).send(media.data);
    } catch (error) {
      next(error);
    }
  },

  async remove(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await mediaService.deleteMedia(String(req.params.media_id));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },
};
