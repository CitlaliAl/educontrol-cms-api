import { env } from '../config/env';
import { ArticleStatus, IArticle, PostType } from '../models/Article';
import { articleRepository } from '../repositories/articleRepository';
import { editorialArtifactsRepository } from '../repositories/editorialArtifactsRepository';
import { mediaRepository } from '../repositories/mediaRepository';
import { taxonomyRepository } from '../repositories/taxonomyRepository';
import { generateId, generateOpaqueToken, sha256Hex } from '../utils/crypto';
import { Errors } from '../utils/errors';
import { estimateReadingMinutes, toSlug } from '../utils/slug';
import { generatorClientService } from './generatorClientService';

function serializeArticleSummary(article: IArticle) {
  return {
    article_id: article.article_id,
    title: article.title,
    slug: article.slug,
    excerpt: article.excerpt,
    post_type: article.post_type,
    status: article.status,
    author_id: article.author_id,
    author_name: article.author_name,
    category_ids: article.category_ids,
    tag_ids: article.tag_ids,
    media_ids: article.media_ids,
    featured_image_url: article.featured_image_url,
    reading_time_minutes: article.reading_time_minutes,
    version: article.version,
    published_at: article.published_at,
    scheduled_for: article.scheduled_for,
    last_snapshot_id: article.last_snapshot_id,
    last_generation_id: article.last_generation_id,
    generation_status: article.generation_status,
    created_at: article.created_at,
    updated_at: article.updated_at,
  };
}

async function hydrateArticleRelations(article: IArticle) {
  const [categories, tags, media] = await Promise.all([
    taxonomyRepository.findCategoriesByIds(article.category_ids),
    taxonomyRepository.findTagsByIds(article.tag_ids),
    mediaRepository.findByIds(article.media_ids),
  ]);

  return {
    ...serializeArticleSummary(article),
    content: article.content,
    categories: categories.map((c) => ({
      category_id: c.category_id,
      name: c.name,
      slug: c.slug,
      description: c.description,
    })),
    tags: tags.map((t) => ({
      tag_id: t.tag_id,
      name: t.name,
      slug: t.slug,
    })),
    media: media.map((m) => ({
      media_id: m.media_id,
      url: m.url,
      alt_text: m.alt_text,
      caption: m.caption,
      mime_type: m.mime_type,
    })),
  };
}

const ISO_WITH_TZ_REGEX = /(Z|[+-]\d{2}:\d{2})$/;

export const articleService = {
  async listPanelArticles(options: {
    page?: number;
    per_page?: number;
    status?: ArticleStatus;
    category_id?: string;
    tag_id?: string;
    post_type?: PostType;
    q?: string;
  }) {
    await this.processDueSchedules().catch(() => undefined);

    const page = Math.max(1, options.page || 1);
    const per_page = Math.min(100, Math.max(1, options.per_page || 20));
    const [{ items, total }, counts] = await Promise.all([
      articleRepository.list({
        page,
        per_page,
        status: options.status,
        category_id: options.category_id,
        tag_id: options.tag_id,
        post_type: options.post_type,
        q: options.q,
      }),
      articleRepository.countByStatus(),
    ]);

    return {
      items: items.map(serializeArticleSummary),
      page,
      per_page,
      total,
      counts,
    };
  },

  async createDraft(
    input: {
      title: string;
      slug?: string;
      excerpt?: string;
      content: string;
      post_type?: PostType;
      category_ids?: string[];
      tag_ids?: string[];
      media_ids?: string[];
      featured_image_url?: string | null;
    },
    author: { user_id: string; name: string }
  ) {
    const title = input.title.trim();
    if (!title || title.length > 200) {
      throw Errors.unprocessable('El título debe tener entre 1 y 200 caracteres');
    }
    const content = input.content.trim();
    if (!content) {
      throw Errors.unprocessable('El contenido no puede estar vacío');
    }

    const slug = toSlug(input.slug?.trim() || title);
    if (!slug) {
      throw Errors.unprocessable('No se pudo generar un slug válido');
    }

    const existing = await articleRepository.findActiveBySlug(slug);
    if (existing) {
      throw Errors.conflict('Ya existe un artículo activo con ese slug');
    }

    const articleId = generateId('art');
    const excerpt = (input.excerpt || content.replace(/[#*_`>\[\]]/g, '').slice(0, 160)).trim();
    const article = await articleRepository.create({
      article_id: articleId,
      title,
      slug,
      excerpt,
      content,
      post_type: input.post_type || 'bitacora',
      status: 'draft',
      author_id: author.user_id,
      author_name: author.name,
      category_ids: input.category_ids || [],
      tag_ids: input.tag_ids || [],
      media_ids: input.media_ids || [],
      featured_image_url: input.featured_image_url ?? null,
      reading_time_minutes: estimateReadingMinutes(content),
      version: 1,
    });

    await editorialArtifactsRepository.createRevision({
      revision_id: generateId('rev'),
      article_id: article.article_id,
      version: 1,
      title: article.title,
      slug: article.slug,
      excerpt: article.excerpt,
      content: article.content,
      post_type: article.post_type,
      category_ids: article.category_ids,
      tag_ids: article.tag_ids,
      media_ids: article.media_ids,
      featured_image_url: article.featured_image_url,
      author_id: author.user_id,
      note: 'Creación inicial',
    });

    return {
      article_id: article.article_id,
      title: article.title,
      slug: article.slug,
      status: article.status,
      post_type: article.post_type,
      version: article.version,
      created_at: article.created_at,
    };
  },

  async getArticle(articleId: string) {
    const article = await articleRepository.findById(articleId);
    if (!article) throw Errors.notFound('Artículo no encontrado');
    return hydrateArticleRelations(article);
  },

  async updateArticle(
    articleId: string,
    input: {
      title?: string;
      slug?: string;
      excerpt?: string;
      content?: string;
      post_type?: PostType;
      category_ids?: string[];
      tag_ids?: string[];
      media_ids?: string[];
      featured_image_url?: string | null;
      expected_version: number;
    },
    editorId: string
  ) {
    const current = await articleRepository.findById(articleId);
    if (!current) throw Errors.notFound('Artículo no encontrado');
    if (current.status === 'archived') {
      throw Errors.conflict('No se puede editar un artículo archivado');
    }

    if (current.version !== input.expected_version) {
      throw Errors.conflict('Conflicto de versión: el artículo fue actualizado previamente', {
        current_version: current.version,
      });
    }

    const nextFields: Partial<IArticle> = {};
    if (input.title !== undefined) {
      const title = input.title.trim();
      if (!title || title.length > 200) {
        throw Errors.unprocessable('El título debe tener entre 1 y 200 caracteres');
      }
      nextFields.title = title;
    }

    if (input.slug !== undefined) {
      const slug = toSlug(input.slug);
      if (!slug) throw Errors.unprocessable('Slug inválido');
      const duplicate = await articleRepository.findActiveBySlug(slug, articleId);
      if (duplicate) throw Errors.conflict('Ya existe otro artículo activo con ese slug');
      nextFields.slug = slug;
    }

    if (input.excerpt !== undefined) nextFields.excerpt = input.excerpt.trim();
    if (input.content !== undefined) {
      const content = input.content.trim();
      if (!content) throw Errors.unprocessable('El contenido no puede estar vacío');
      nextFields.content = content;
      nextFields.reading_time_minutes = estimateReadingMinutes(content);
    }
    if (input.post_type !== undefined) nextFields.post_type = input.post_type;
    if (input.category_ids !== undefined) nextFields.category_ids = input.category_ids;
    if (input.tag_ids !== undefined) nextFields.tag_ids = input.tag_ids;
    if (input.media_ids !== undefined) nextFields.media_ids = input.media_ids;
    if (input.featured_image_url !== undefined) {
      nextFields.featured_image_url = input.featured_image_url;
    }

    const updated = await articleRepository.updateWithExpectedVersion(
      articleId,
      input.expected_version,
      nextFields
    );

    if (!updated) {
      throw Errors.conflict('Conflicto de concurrencia al actualizar el artículo');
    }

    await editorialArtifactsRepository.createRevision({
      revision_id: generateId('rev'),
      article_id: updated.article_id,
      version: updated.version,
      title: updated.title,
      slug: updated.slug,
      excerpt: updated.excerpt,
      content: updated.content,
      post_type: updated.post_type,
      category_ids: updated.category_ids,
      tag_ids: updated.tag_ids,
      media_ids: updated.media_ids,
      featured_image_url: updated.featured_image_url,
      author_id: editorId,
      note: `Edición versión ${updated.version}`,
    });

    return hydrateArticleRelations(updated);
  },

  async archiveArticle(articleId: string) {
    const current = await articleRepository.findById(articleId);
    if (!current) throw Errors.notFound('Artículo no encontrado');

    await editorialArtifactsRepository.cancelPendingSchedules(articleId);

    const deletedAt = new Date();
    const updated = await articleRepository.updateWithExpectedVersion(articleId, current.version, {
      status: 'archived',
      deleted_at: deletedAt,
    });

    if (!updated) throw Errors.conflict('No se pudo archivar el artículo por cambio concurrente');

    return {
      article_id: updated.article_id,
      status: updated.status,
      deleted_at: updated.deleted_at,
    };
  },

  async publishArticle(
    articleId: string,
    expectedVersion: number,
    actorId: string,
    idempotencyKey?: string
  ) {
    const current = await articleRepository.findById(articleId);
    if (!current) throw Errors.notFound('Artículo no encontrado');
    if (current.status === 'archived') {
      throw Errors.conflict('Un artículo archivado no puede publicarse');
    }
    if (current.version !== expectedVersion) {
      throw Errors.conflict('Conflicto de versión antes de publicar', {
        current_version: current.version,
      });
    }
    if (!current.title.trim() || !current.content.trim()) {
      throw Errors.unprocessable('El artículo requiere título y contenido para publicarse');
    }

    await editorialArtifactsRepository.cancelPendingSchedules(articleId);

    const hydrated = await hydrateArticleRelations(current);
    const snapshotId = generateId('snap');
    const publishedAt = current.published_at || new Date();

    const snapshotPayload = {
      snapshot_id: snapshotId,
      article_id: current.article_id,
      version: current.version,
      title: current.title,
      slug: current.slug,
      excerpt: current.excerpt,
      content: current.content,
      post_type: current.post_type,
      author_name: current.author_name,
      categories: hydrated.categories,
      tags: hydrated.tags,
      featured_image_url: current.featured_image_url,
      reading_time_minutes: current.reading_time_minutes,
      published_at: publishedAt.toISOString(),
    };

    const checksum = sha256Hex(snapshotPayload);

    await editorialArtifactsRepository.createSnapshot({
      snapshot_id: snapshotId,
      article_id: current.article_id,
      version: current.version,
      slug: current.slug,
      payload: snapshotPayload,
      checksum_sha256: checksum,
      created_by: actorId,
    });

    const published = await articleRepository.updateWithExpectedVersion(articleId, expectedVersion, {
      status: 'published',
      published_at: publishedAt,
      scheduled_for: null,
      last_snapshot_id: snapshotId,
      generation_status: 'queued',
    });

    if (!published) {
      throw Errors.conflict('Conflicto de versión al confirmar publicación');
    }

    const genKey = idempotencyKey || `cms-publish-${articleId}-v${published.version}`;
    const generationResult = await generatorClientService.requestGeneration({
      article_id: published.article_id,
      snapshot_id: snapshotId,
      slug: published.slug,
      content_snapshot: snapshotPayload,
      checksum_sha256: checksum,
      idempotency_key: genKey,
    });

    const finalGenStatus = generationResult.ok ? 'queued' : 'retry_pending';
    await articleRepository.updateGenerationState(published.article_id, {
      last_generation_id: generationResult.generation_id ?? null,
      generation_status: finalGenStatus,
    });

    return {
      article_id: published.article_id,
      status: published.status,
      version: published.version,
      snapshot_id: snapshotId,
      generation_status: finalGenStatus,
      generation_id: generationResult.generation_id ?? null,
    };
  },

  async scheduleArticle(
    articleId: string,
    publishAtRaw: string,
    expectedVersion: number,
    actorId: string
  ) {
    if (!ISO_WITH_TZ_REGEX.test(publishAtRaw.trim())) {
      throw Errors.unprocessable(
        'publish_at debe incluir zona horaria explícita en formato ISO-8601 (ej. Z o -06:00)'
      );
    }

    const publishDate = new Date(publishAtRaw);
    if (Number.isNaN(publishDate.getTime())) {
      throw Errors.unprocessable('Fecha publish_at inválida');
    }

    if (publishDate.getTime() <= Date.now()) {
      throw Errors.unprocessable('publish_at debe ser una fecha futura en UTC');
    }

    const current = await articleRepository.findById(articleId);
    if (!current) throw Errors.notFound('Artículo no encontrado');
    if (current.status === 'archived') {
      throw Errors.conflict('Un artículo archivado no puede programarse');
    }
    if (current.version !== expectedVersion) {
      throw Errors.conflict('Conflicto de versión al programar publicación', {
        current_version: current.version,
      });
    }

    await editorialArtifactsRepository.cancelPendingSchedules(articleId);

    const scheduleId = generateId('sch');
    await editorialArtifactsRepository.createSchedule({
      schedule_id: scheduleId,
      article_id: articleId,
      publish_at: publishDate,
      expected_version: expectedVersion + 1,
      status: 'pending',
      requested_by: actorId,
    });

    const updated = await articleRepository.updateWithExpectedVersion(articleId, expectedVersion, {
      status: 'scheduled',
      scheduled_for: publishDate,
    });

    if (!updated) {
      throw Errors.conflict('Conflicto de concurrencia al guardar programación');
    }

    return {
      article_id: updated.article_id,
      status: updated.status,
      version: updated.version,
      schedule_id: scheduleId,
      publish_at: publishDate.toISOString(),
    };
  },

  async processDueSchedules(): Promise<{ processed: number }> {
    let processed = 0;
    while (true) {
      const due = await editorialArtifactsRepository.claimNextDueSchedule(new Date());
      if (!due) break;

      try {
        const article = await articleRepository.findById(due.article_id);
        if (!article || article.status !== 'scheduled') {
          await editorialArtifactsRepository.markScheduleExecuted(due.schedule_id);
          continue;
        }
        await this.publishArticle(
          article.article_id,
          article.version,
          due.requested_by,
          `schedule-${due.schedule_id}`
        );
        await editorialArtifactsRepository.markScheduleExecuted(due.schedule_id);
        processed += 1;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Error desconocido';
        await editorialArtifactsRepository.markScheduleFailed(due.schedule_id, msg);
      }
    }
    return { processed };
  },

  async createPreview(articleId: string, actorId: string, expiresInSeconds = 86400) {
    const article = await articleRepository.findById(articleId);
    if (!article) throw Errors.notFound('Artículo no encontrado');

    const ttlSeconds = Math.min(7 * 86400, Math.max(60, expiresInSeconds));
    const token = generateOpaqueToken(24);
    const tokenHash = sha256Hex(token);
    const expiresAt = new Date(Date.now() + ttlSeconds * 1000);
    const previewId = generateId('prv');

    await editorialArtifactsRepository.createPreviewToken({
      preview_id: previewId,
      article_id: articleId,
      token_hash: tokenHash,
      expires_at: expiresAt,
      created_by: actorId,
    });

    return {
      preview_id: previewId,
      token,
      preview_url: `${env.frontendUrl}/preview/${token}`,
      expires_at: expiresAt.toISOString(),
    };
  },

  async getPreviewByToken(token: string) {
    const tokenHash = sha256Hex(token);
    const record = await editorialArtifactsRepository.findValidPreviewByHash(tokenHash);
    if (!record) {
      throw Errors.notFound('Vista previa inválida o expirada');
    }

    const article = await articleRepository.findById(record.article_id);
    if (!article || article.status === 'archived') {
      throw Errors.notFound('Artículo de vista previa no disponible');
    }

    const hydrated = await hydrateArticleRelations(article);
    return {
      preview_id: record.preview_id,
      expires_at: record.expires_at,
      noindex: true,
      article: hydrated,
    };
  },

  async revokePreview(articleId: string, previewId: string) {
    const ok = await editorialArtifactsRepository.revokePreview(articleId, previewId);
    if (!ok) throw Errors.notFound('Enlace de vista previa no encontrado');
    return { preview_id: previewId, revoked: true };
  },

  async listRevisions(articleId: string, page = 1, perPage = 20) {
    const article = await articleRepository.findById(articleId);
    if (!article) throw Errors.notFound('Artículo no encontrado');

    const { items, total } = await editorialArtifactsRepository.listRevisions(
      articleId,
      Math.max(1, page),
      Math.min(100, Math.max(1, perPage))
    );

    return {
      items: items.map((r) => ({
        revision_id: r.revision_id,
        article_id: r.article_id,
        version: r.version,
        title: r.title,
        slug: r.slug,
        excerpt: r.excerpt,
        post_type: r.post_type,
        author_id: r.author_id,
        note: r.note,
        created_at: r.created_at,
      })),
      total,
    };
  },

  async restoreRevision(
    articleId: string,
    revisionId: string,
    expectedVersion: number,
    actorId: string
  ) {
    const current = await articleRepository.findById(articleId);
    if (!current) throw Errors.notFound('Artículo no encontrado');
    if (current.status === 'archived') {
      throw Errors.conflict('No se puede restaurar una revisión de un artículo archivado');
    }
    if (current.version !== expectedVersion) {
      throw Errors.conflict('La versión actual del artículo cambió antes de restaurar', {
        current_version: current.version,
      });
    }

    const revision = await editorialArtifactsRepository.findRevisionById(articleId, revisionId);
    if (!revision) throw Errors.notFound('Revisión no encontrada');

    const updated = await articleRepository.updateWithExpectedVersion(articleId, expectedVersion, {
      title: revision.title,
      excerpt: revision.excerpt,
      content: revision.content,
      post_type: revision.post_type,
      category_ids: revision.category_ids,
      tag_ids: revision.tag_ids,
      media_ids: revision.media_ids,
      featured_image_url: revision.featured_image_url,
      reading_time_minutes: estimateReadingMinutes(revision.content),
    });

    if (!updated) throw Errors.conflict('Conflicto de concurrencia al restaurar revisión');

    const newRevId = generateId('rev');
    await editorialArtifactsRepository.createRevision({
      revision_id: newRevId,
      article_id: updated.article_id,
      version: updated.version,
      title: updated.title,
      slug: updated.slug,
      excerpt: updated.excerpt,
      content: updated.content,
      post_type: updated.post_type,
      category_ids: updated.category_ids,
      tag_ids: updated.tag_ids,
      media_ids: updated.media_ids,
      featured_image_url: updated.featured_image_url,
      author_id: actorId,
      note: `Restauración desde versión ${revision.version}`,
    });

    return {
      article: await hydrateArticleRelations(updated),
      version: updated.version,
      revision_id: newRevId,
    };
  },

  async listPublicArticles(options: {
    page?: number;
    per_page?: number;
    category_id?: string;
    category_slug?: string;
    tag_id?: string;
    q?: string;
    updated_since?: string;
  }) {
    await this.processDueSchedules().catch(() => undefined);

    let resolvedCategoryId = options.category_id;
    if (!resolvedCategoryId && options.category_slug) {
      const cat = await taxonomyRepository.findCategoryBySlug(options.category_slug);
      if (!cat) {
        return { items: [], page: 1, per_page: 20, total: 0 };
      }
      resolvedCategoryId = cat.category_id;
    }

    let updatedSinceDate: Date | undefined;
    if (options.updated_since) {
      const parsed = new Date(options.updated_since);
      if (!Number.isNaN(parsed.getTime())) updatedSinceDate = parsed;
    }

    const page = Math.max(1, options.page || 1);
    const per_page = Math.min(100, Math.max(1, options.per_page || 20));

    const { items, total } = await articleRepository.list({
      status: 'published',
      category_id: resolvedCategoryId,
      tag_id: options.tag_id,
      q: options.q,
      updated_since: updatedSinceDate,
      page,
      per_page,
    });

    const hydrated = await Promise.all(items.map((item) => hydrateArticleRelations(item)));
    return { items: hydrated, page, per_page, total };
  },

  async getPublicArticleBySlug(slug: string) {
    await this.processDueSchedules().catch(() => undefined);

    const article = await articleRepository.findPublishedBySlug(slug);
    if (!article) throw Errors.notFound('Artículo público no encontrado');
    return hydrateArticleRelations(article);
  },
};
