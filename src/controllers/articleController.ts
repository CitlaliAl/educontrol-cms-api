import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { env } from '../config/env';
import { articleService } from '../services/articleService';
import { generatorClientService } from '../services/generatorClientService';
import { Errors } from '../utils/errors';
import { processDueSchedules } from '../workers/scheduleWorker';

const postTypeEnum = z.enum(['bitacora', 'guia', 'avance', 'reflexion', 'articulo']);

const createArticleSchema = z.object({
  title: z.string().min(1).max(200),
  slug: z.string().optional(),
  excerpt: z.string().max(500).optional(),
  content: z.string().min(1),
  post_type: postTypeEnum.optional(),
  category_ids: z.array(z.string()).optional(),
  tag_ids: z.array(z.string()).optional(),
  media_ids: z.array(z.string()).optional(),
  featured_image_url: z.string().nullable().optional(),
});

const updateArticleSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  slug: z.string().optional(),
  excerpt: z.string().max(500).optional(),
  content: z.string().min(1).optional(),
  post_type: postTypeEnum.optional(),
  category_ids: z.array(z.string()).optional(),
  tag_ids: z.array(z.string()).optional(),
  media_ids: z.array(z.string()).optional(),
  featured_image_url: z.string().nullable().optional(),
  expected_version: z.number().int().min(1),
});

const expectedVersionSchema = z.object({
  expected_version: z.number().int().min(1),
});

const scheduleSchema = z.object({
  publish_at: z.string().min(1),
  expected_version: z.number().int().min(1),
});

const previewSchema = z.object({
  expires_in: z.number().int().min(60).max(7 * 86400).optional(),
});

const restoreSchema = z.object({
  expected_version: z.number().int().min(1),
});

export const articleController = {
  async listPanel(req: Request, res: Response, next: NextFunction) {
    try {
      await processDueSchedules().catch(() => undefined);
      const result = await articleService.listPanelArticles({
        page: req.query.page ? Number(req.query.page) : 1,
        per_page: req.query.per_page ? Number(req.query.per_page) : 20,
        status: req.query.status as 'draft' | 'scheduled' | 'published' | 'archived' | undefined,
        category_id: req.query.category_id as string | undefined,
        tag_id: req.query.tag_id as string | undefined,
        post_type: req.query.post_type as
          | 'bitacora'
          | 'guia'
          | 'avance'
          | 'reflexion'
          | 'articulo'
          | undefined,
        q: req.query.q as string | undefined,
      });
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },

  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = createArticleSchema.parse(req.body);
      const created = await articleService.createDraft(payload, {
        user_id: req.user!.user_id,
        name: req.user!.name,
      });
      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  },

  async getById(req: Request, res: Response, next: NextFunction) {
    try {
      const article = await articleService.getArticle(String(req.params.article_id));
      res.status(200).json(article);
    } catch (error) {
      next(error);
    }
  },

  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = updateArticleSchema.parse(req.body);
      const updated = await articleService.updateArticle(
        String(req.params.article_id),
        payload,
        req.user!.user_id
      );
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  },

  async archive(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await articleService.archiveArticle(String(req.params.article_id));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },

  async publish(req: Request, res: Response, next: NextFunction) {
    try {
      const { expected_version } = expectedVersionSchema.parse(req.body);
      const rawKey = req.headers['idempotency-key'];
      const idempotencyKey = Array.isArray(rawKey) ? rawKey[0] : rawKey;
      const result = await articleService.publishArticle(
        String(req.params.article_id),
        expected_version,
        req.user!.user_id,
        idempotencyKey
      );
      res.status(202).json(result);
    } catch (error) {
      next(error);
    }
  },

  async schedule(req: Request, res: Response, next: NextFunction) {
    try {
      const { publish_at, expected_version } = scheduleSchema.parse(req.body);
      const result = await articleService.scheduleArticle(
        String(req.params.article_id),
        publish_at,
        expected_version,
        req.user!.user_id
      );
      res.status(202).json(result);
    } catch (error) {
      next(error);
    }
  },

  async createPreview(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = previewSchema.parse(req.body ?? {});
      const result = await articleService.createPreview(
        String(req.params.article_id),
        req.user!.user_id,
        parsed.expires_in
      );
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  },

  async getPreview(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await articleService.getPreviewByToken(String(req.params.token));
      res.setHeader('X-Robots-Tag', 'noindex, nofollow');
      res.setHeader('Cache-Control', 'no-store');
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },

  async revokePreview(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await articleService.revokePreview(
        String(req.params.article_id),
        String(req.params.preview_id)
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },

  async listRevisions(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await articleService.listRevisions(
        String(req.params.article_id),
        req.query.page ? Number(req.query.page) : 1,
        req.query.per_page ? Number(req.query.per_page) : 20
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },

  async restoreRevision(req: Request, res: Response, next: NextFunction) {
    try {
      const { expected_version } = restoreSchema.parse(req.body);
      const result = await articleService.restoreRevision(
        String(req.params.article_id),
        String(req.params.revision_id),
        expected_version,
        req.user!.user_id
      );
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  },

  async listPublic(req: Request, res: Response, next: NextFunction) {
    try {
      await processDueSchedules().catch(() => undefined);
      const result = await articleService.listPublicArticles({
        page: req.query.page ? Number(req.query.page) : 1,
        per_page: req.query.per_page ? Number(req.query.per_page) : 20,
        category_id: req.query.category_id as string | undefined,
        category_slug: req.query.category_slug as string | undefined,
        tag_id: req.query.tag_id as string | undefined,
        q: req.query.q as string | undefined,
        updated_since: req.query.updated_since as string | undefined,
      });
      res.setHeader('Cache-Control', 'public, max-age=60');
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },

  async getPublicBySlug(req: Request, res: Response, next: NextFunction) {
    try {
      await processDueSchedules().catch(() => undefined);
      const article = await articleService.getPublicArticleBySlug(String(req.params.slug));
      res.setHeader('Cache-Control', 'public, max-age=60');
      res.status(200).json(article);
    } catch (error) {
      next(error);
    }
  },

  async processScheduled(req: Request, res: Response, next: NextFunction) {
    try {
      const secret = req.headers['x-cron-secret'];
      if (env.internalCronSecret && secret !== env.internalCronSecret) {
        throw Errors.unauthorized('Secreto interno inválido');
      }
      const result = await processDueSchedules();
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },

  async listGenerations(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await generatorClientService.listGenerations({
        article_id: req.query.article_id as string | undefined,
        status: req.query.status as string | undefined,
        limit: req.query.limit ? Number(req.query.limit) : 15,
      });
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },

  async getGeneration(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await generatorClientService.getGeneration(
        String(req.params.generation_id)
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },

  async retryGeneration(req: Request, res: Response, next: NextFunction) {
    try {
      const rawKey = req.headers['idempotency-key'];
      const idempotencyKey = Array.isArray(rawKey) ? rawKey[0] : rawKey;
      const reason = typeof req.body?.reason === 'string' ? req.body.reason : undefined;
      const { statusCode, body } = await generatorClientService.retryGeneration(
        String(req.params.generation_id),
        reason,
        idempotencyKey
      );
      res.status(statusCode).json(body);
    } catch (error) {
      next(error);
    }
  },
};
