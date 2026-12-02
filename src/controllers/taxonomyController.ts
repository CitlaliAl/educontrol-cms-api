import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { taxonomyService } from '../services/taxonomyService';

const createCategorySchema = z.object({
  name: z.string().min(1).max(100),
  slug: z.string().optional(),
  description: z.string().max(300).optional(),
});

const updateCategorySchema = z.object({
  name: z.string().min(1).max(100).optional(),
  slug: z.string().optional(),
  description: z.string().max(300).optional(),
});

const createTagSchema = z.object({
  name: z.string().min(1).max(80),
  slug: z.string().optional(),
});

export const taxonomyController = {
  async listCategories(req: Request, res: Response, next: NextFunction) {
    try {
      const page = req.query.page ? Number(req.query.page) : 1;
      const perPage = req.query.per_page ? Number(req.query.per_page) : 50;
      const includeEmpty = req.query.include_empty !== 'false';
      const result = await taxonomyService.listCategories(page, perPage, includeEmpty);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },

  async createCategory(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = createCategorySchema.parse(req.body);
      const created = await taxonomyService.createCategory(payload);
      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  },

  async updateCategory(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = updateCategorySchema.parse(req.body);
      const updated = await taxonomyService.updateCategory(
        String(req.params.category_id),
        payload
      );
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  },

  async deleteCategory(req: Request, res: Response, next: NextFunction) {
    try {
      const result = await taxonomyService.deactivateCategory(String(req.params.category_id));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },

  async listTags(req: Request, res: Response, next: NextFunction) {
    try {
      const page = req.query.page ? Number(req.query.page) : 1;
      const perPage = req.query.per_page ? Number(req.query.per_page) : 50;
      const q = req.query.q as string | undefined;
      const result = await taxonomyService.listTags(page, perPage, q);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  },

  async createTag(req: Request, res: Response, next: NextFunction) {
    try {
      const payload = createTagSchema.parse(req.body);
      const created = await taxonomyService.createTag(payload);
      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  },
};
