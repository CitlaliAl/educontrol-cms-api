import { env } from '../config/env';
import { mediaRepository } from '../repositories/mediaRepository';
import { generateId } from '../utils/crypto';
import { Errors } from '../utils/errors';

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']);
const MAX_MEDIA_BYTES = 4 * 1024 * 1024; // 4 MB

export const mediaService = {
  async uploadMedia(input: {
    file?: Express.Multer.File;
    alt_text?: string;
    caption?: string;
    uploaded_by: string;
    baseUrl?: string;
  }) {
    if (!input.file) {
      throw Errors.unprocessable('Archivo obligatorio');
    }

    if (!ALLOWED_IMAGE_MIMES.has(input.file.mimetype)) {
      throw Errors.unprocessable(
        'Formato no soportado. Usa JPG, PNG, WEBP o GIF.'
      );
    }

    if (input.file.size <= 0 || input.file.size > MAX_MEDIA_BYTES) {
      throw Errors.unprocessable('El tamaño de la imagen debe ser mayor a 0 y máximo 4 MB');
    }

    const altText = (input.alt_text || '').trim();
    if (!altText) {
      throw Errors.unprocessable('alt_text es obligatorio para imágenes');
    }

    const mediaId = generateId('med');
    const base = (input.baseUrl || env.publicCmsUrl).replace(/\/$/, '');
    const publicUrl = `${base}/api/v1/media/${mediaId}/file`;

    const created = await mediaRepository.create({
      media_id: mediaId,
      filename: input.file.originalname || `${mediaId}.bin`,
      mime_type: input.file.mimetype,
      size_bytes: input.file.size,
      alt_text: altText,
      caption: (input.caption || '').trim(),
      url: publicUrl,
      data: input.file.buffer,
      uploaded_by: input.uploaded_by,
    });

    return {
      media_id: created.media_id,
      filename: created.filename,
      url: created.url,
      mime_type: created.mime_type,
      size_bytes: created.size_bytes,
      alt_text: created.alt_text,
      caption: created.caption,
      created_at: created.created_at,
    };
  },

  async listMedia(options: { page?: number; per_page?: number; q?: string; mime_prefix?: string }) {
    const page = Math.max(1, options.page || 1);
    const per_page = Math.min(100, Math.max(1, options.per_page || 24));
    const { items, total } = await mediaRepository.list({
      page,
      per_page,
      q: options.q,
      mime_prefix: options.mime_prefix,
    });

    return {
      items: items.map((m) => ({
        media_id: m.media_id,
        filename: m.filename,
        url: m.url,
        mime_type: m.mime_type,
        size_bytes: m.size_bytes,
        alt_text: m.alt_text,
        caption: m.caption,
        created_at: m.created_at,
      })),
      page,
      per_page,
      total,
    };
  },

  async getMediaFile(mediaId: string) {
    const media = await mediaRepository.findByIdWithData(mediaId);
    if (!media) throw Errors.notFound('Medio no encontrado');
    return media;
  },

  async deleteMedia(mediaId: string) {
    const deleted = await mediaRepository.deleteById(mediaId);
    if (!deleted) throw Errors.notFound('Medio no encontrado');
    return { media_id: mediaId, deleted: true };
  },
};
