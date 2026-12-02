import { Router } from 'express';
import multer from 'multer';
import { articleController } from '../controllers/articleController';
import { authController } from '../controllers/authController';
import { healthController } from '../controllers/healthController';
import { mediaController } from '../controllers/mediaController';
import { metricsProxyController } from '../controllers/metricsProxyController';
import { taxonomyController } from '../controllers/taxonomyController';
import { requireAuth, requireRoles } from '../middlewares/auth';
import { withIdempotency } from '../middlewares/idempotency';
import { createRateLimiter } from '../middlewares/rateLimit';

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 4 * 1024 * 1024 },
});

const loginLimiter = createRateLimiter(20, 15 * 60 * 1000);

export const v1Router = Router();

// 1. Estado del servicio
v1Router.get('/health', healthController.check);

// 2. Autenticación
v1Router.post('/auth/login', loginLimiter, authController.login);
v1Router.get('/auth/me', requireAuth, authController.me);

// 3–13. Artículos del panel, publicación, programación, preview y revisiones
v1Router.get('/articles', requireAuth, articleController.listPanel);
v1Router.post('/articles', requireAuth, withIdempotency, articleController.create);
v1Router.get('/articles/:article_id', requireAuth, articleController.getById);
v1Router.patch('/articles/:article_id', requireAuth, withIdempotency, articleController.update);
v1Router.delete(
  '/articles/:article_id',
  requireAuth,
  requireRoles('admin'),
  withIdempotency,
  articleController.archive
);
v1Router.post(
  '/articles/:article_id/publish',
  requireAuth,
  requireRoles('publisher', 'admin'),
  withIdempotency,
  articleController.publish
);
v1Router.post(
  '/articles/:article_id/schedule',
  requireAuth,
  requireRoles('publisher', 'admin'),
  withIdempotency,
  articleController.schedule
);
v1Router.post(
  '/articles/:article_id/preview',
  requireAuth,
  withIdempotency,
  articleController.createPreview
);
v1Router.delete(
  '/articles/:article_id/preview/:preview_id',
  requireAuth,
  articleController.revokePreview
);
v1Router.get('/previews/:token', articleController.getPreview);
v1Router.get('/articles/:article_id/revisions', requireAuth, articleController.listRevisions);
v1Router.post(
  '/articles/:article_id/revisions/:revision_id/restore',
  requireAuth,
  withIdempotency,
  articleController.restoreRevision
);

// 14–17. Categorías y etiquetas
v1Router.get('/categories', taxonomyController.listCategories);
v1Router.post('/categories', requireAuth, withIdempotency, taxonomyController.createCategory);
v1Router.patch('/categories/:category_id', requireAuth, taxonomyController.updateCategory);
v1Router.delete(
  '/categories/:category_id',
  requireAuth,
  requireRoles('admin'),
  taxonomyController.deleteCategory
);
v1Router.get('/tags', taxonomyController.listTags);
v1Router.post('/tags', requireAuth, withIdempotency, taxonomyController.createTag);

// 18. Biblioteca multimedia
v1Router.get('/media', requireAuth, mediaController.list);
v1Router.post(
  '/media',
  requireAuth,
  upload.single('file'),
  withIdempotency,
  mediaController.upload
);
v1Router.get('/media/:media_id/file', mediaController.serveFile);
v1Router.delete(
  '/media/:media_id',
  requireAuth,
  requireRoles('admin', 'publisher'),
  mediaController.remove
);

// 19–20. Endpoints públicos para Astro
v1Router.get('/public/articles', articleController.listPublic);
v1Router.get('/public/articles/:slug', articleController.getPublicBySlug);

// Worker interno de publicaciones programadas
v1Router.post('/internal/process-scheduled', articleController.processScheduled);

// Monitor de compilación/despliegue (proxy autenticado hacia API Generadora)
v1Router.get('/generations', requireAuth, articleController.listGenerations);
v1Router.get('/generations/:generation_id', requireAuth, articleController.getGeneration);
v1Router.post(
  '/generations/:generation_id/retry',
  requireAuth,
  requireRoles('publisher', 'admin'),
  withIdempotency,
  articleController.retryGeneration
);

// Analítica administrativa (proxy autenticado hacia API de Métricas)
v1Router.get('/admin/metrics/summary', requireAuth, metricsProxyController.summary);
v1Router.get('/admin/metrics/pages', requireAuth, metricsProxyController.pages);
v1Router.get('/admin/metrics/sources', requireAuth, metricsProxyController.sources);
v1Router.get('/admin/metrics/timeseries', requireAuth, metricsProxyController.timeseries);
v1Router.get('/admin/metrics/export', requireAuth, metricsProxyController.exportReport);
