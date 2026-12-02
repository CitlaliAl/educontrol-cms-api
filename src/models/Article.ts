import mongoose, { Schema, Document } from 'mongoose';

export type ArticleStatus = 'draft' | 'scheduled' | 'published' | 'archived';
export type PostType = 'bitacora' | 'guia' | 'avance' | 'reflexion' | 'articulo';
export type GenerationStatus =
  | 'none'
  | 'queued'
  | 'building'
  | 'deploying'
  | 'succeeded'
  | 'failed'
  | 'retry_pending';

export interface IArticle extends Document {
  article_id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  post_type: PostType;
  status: ArticleStatus;
  author_id: string;
  author_name: string;
  category_ids: string[];
  tag_ids: string[];
  media_ids: string[];
  featured_image_url: string | null;
  reading_time_minutes: number;
  version: number;
  published_at: Date | null;
  scheduled_for: Date | null;
  deleted_at: Date | null;
  last_snapshot_id: string | null;
  last_generation_id: string | null;
  generation_status: GenerationStatus;
  created_at: Date;
  updated_at: Date;
}

const articleSchema = new Schema<IArticle>(
  {
    article_id: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true, minlength: 1, maxlength: 200, trim: true },
    slug: { type: String, required: true, lowercase: true, trim: true },
    excerpt: { type: String, default: '', maxlength: 500, trim: true },
    content: { type: String, required: true },
    post_type: {
      type: String,
      enum: ['bitacora', 'guia', 'avance', 'reflexion', 'articulo'],
      default: 'bitacora',
      required: true,
    },
    status: {
      type: String,
      enum: ['draft', 'scheduled', 'published', 'archived'],
      default: 'draft',
      required: true,
      index: true,
    },
    author_id: { type: String, required: true, index: true },
    author_name: { type: String, default: 'Equipo EduControl' },
    category_ids: { type: [String], default: [], index: true },
    tag_ids: { type: [String], default: [], index: true },
    media_ids: { type: [String], default: [] },
    featured_image_url: { type: String, default: null },
    reading_time_minutes: { type: Number, default: 1, min: 1 },
    version: { type: Number, default: 1, min: 1, required: true },
    published_at: { type: Date, default: null },
    scheduled_for: { type: Date, default: null },
    deleted_at: { type: Date, default: null },
    last_snapshot_id: { type: String, default: null },
    last_generation_id: { type: String, default: null },
    generation_status: {
      type: String,
      enum: ['none', 'queued', 'building', 'deploying', 'succeeded', 'failed', 'retry_pending'],
      default: 'none',
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    versionKey: false,
  }
);

// Slug unique among non-archived articles
articleSchema.index(
  { slug: 1 },
  {
    unique: true,
    partialFilterExpression: { status: { $ne: 'archived' } },
  }
);

export const ArticleModel =
  mongoose.models.Article || mongoose.model<IArticle>('Article', articleSchema);
