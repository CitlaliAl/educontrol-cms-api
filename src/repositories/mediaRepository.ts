import { FilterQuery } from 'mongoose';
import { IMedia, MediaModel } from '../models/Media';

export const mediaRepository = {
  async create(input: {
    media_id: string;
    filename: string;
    mime_type: string;
    size_bytes: number;
    alt_text: string;
    caption: string;
    url: string;
    data: Buffer;
    uploaded_by: string;
  }): Promise<IMedia> {
    return MediaModel.create(input);
  },

  async list(options: {
    page: number;
    per_page: number;
    q?: string;
    mime_prefix?: string;
  }): Promise<{ items: IMedia[]; total: number }> {
    const query: FilterQuery<IMedia> = {};
    if (options.q) {
      const escaped = options.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { filename: { $regex: escaped, $options: 'i' } },
        { alt_text: { $regex: escaped, $options: 'i' } },
      ];
    }
    if (options.mime_prefix) {
      query.mime_type = { $regex: `^${options.mime_prefix}`, $options: 'i' };
    }

    const skip = (options.page - 1) * options.per_page;
    const [items, total] = await Promise.all([
      MediaModel.find(query).sort({ created_at: -1 }).skip(skip).limit(options.per_page),
      MediaModel.countDocuments(query),
    ]);

    return { items, total };
  },

  async findByIds(ids: string[]): Promise<IMedia[]> {
    if (!ids.length) return [];
    return MediaModel.find({ media_id: { $in: ids } });
  },

  async findByIdWithData(mediaId: string): Promise<IMedia | null> {
    return MediaModel.findOne({ media_id: mediaId }).select('+data');
  },

  async deleteById(mediaId: string): Promise<boolean> {
    const res = await MediaModel.deleteOne({ media_id: mediaId });
    return res.deletedCount > 0;
  },
};
