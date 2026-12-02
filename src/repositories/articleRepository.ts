import { FilterQuery } from 'mongoose';
import { ArticleModel, ArticleStatus, GenerationStatus, IArticle, PostType } from '../models/Article';

export interface ArticleFilterOptions {
  status?: ArticleStatus;
  category_id?: string;
  tag_id?: string;
  post_type?: PostType;
  q?: string;
  updated_since?: Date;
  page: number;
  per_page: number;
}

export const articleRepository = {
  async create(data: Partial<IArticle>): Promise<IArticle> {
    return ArticleModel.create(data);
  },

  async findById(articleId: string): Promise<IArticle | null> {
    return ArticleModel.findOne({ article_id: articleId });
  },

  async findActiveBySlug(slug: string, excludeArticleId?: string): Promise<IArticle | null> {
    const query: FilterQuery<IArticle> = {
      slug: slug.toLowerCase().trim(),
      status: { $ne: 'archived' },
    };
    if (excludeArticleId) {
      query.article_id = { $ne: excludeArticleId };
    }
    return ArticleModel.findOne(query);
  },

  async findPublishedBySlug(slug: string): Promise<IArticle | null> {
    return ArticleModel.findOne({
      slug: slug.toLowerCase().trim(),
      status: 'published',
    });
  },

  async list(options: ArticleFilterOptions): Promise<{ items: IArticle[]; total: number }> {
    const query: FilterQuery<IArticle> = {};
    if (options.status) query.status = options.status;
    if (options.category_id) query.category_ids = options.category_id;
    if (options.tag_id) query.tag_ids = options.tag_id;
    if (options.post_type) query.post_type = options.post_type;
    if (options.updated_since) query.updated_at = { $gte: options.updated_since };
    if (options.q) {
      const escaped = options.q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      query.$or = [
        { title: { $regex: escaped, $options: 'i' } },
        { excerpt: { $regex: escaped, $options: 'i' } },
        { content: { $regex: escaped, $options: 'i' } },
      ];
    }

    const skip = (options.page - 1) * options.per_page;
    const [items, total] = await Promise.all([
      ArticleModel.find(query)
        .sort({ published_at: -1, updated_at: -1 })
        .skip(skip)
        .limit(options.per_page),
      ArticleModel.countDocuments(query),
    ]);

    return { items, total };
  },

  async updateWithExpectedVersion(
    articleId: string,
    expectedVersion: number,
    updateFields: Partial<IArticle>
  ): Promise<IArticle | null> {
    return ArticleModel.findOneAndUpdate(
      { article_id: articleId, version: expectedVersion },
      {
        $set: updateFields,
        $inc: { version: 1 },
      },
      { new: true }
    );
  },

  async updateGenerationState(
    articleId: string,
    data: { last_generation_id?: string | null; generation_status: GenerationStatus }
  ): Promise<IArticle | null> {
    return ArticleModel.findOneAndUpdate(
      { article_id: articleId },
      { $set: data },
      { new: true }
    );
  },

  async countByStatus(): Promise<Record<ArticleStatus, number>> {
    const rows = await ArticleModel.aggregate<{ _id: ArticleStatus; count: number }>([
      { $group: { _id: '$status', count: { $sum: 1 } } },
    ]);
    const summary: Record<ArticleStatus, number> = {
      draft: 0,
      scheduled: 0,
      published: 0,
      archived: 0,
    };
    for (const row of rows) {
      if (row._id in summary) summary[row._id] = row.count;
    }
    return summary;
  },

  async countPublishedByCategory(): Promise<Map<string, number>> {
    const rows = await ArticleModel.aggregate<{ _id: string; count: number }>([
      { $match: { status: { $ne: 'archived' } } },
      { $unwind: '$category_ids' },
      { $group: { _id: '$category_ids', count: { $sum: 1 } } },
    ]);
    return new Map(rows.map((r) => [r._id, r.count]));
  },
};
