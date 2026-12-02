import mongoose, { Schema, Document } from 'mongoose';
import { PostType } from './Article';

export interface IRevision extends Document {
  revision_id: string;
  article_id: string;
  version: number;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  post_type: PostType;
  category_ids: string[];
  tag_ids: string[];
  media_ids: string[];
  featured_image_url: string | null;
  author_id: string;
  note: string;
  created_at: Date;
}

const revisionSchema = new Schema<IRevision>(
  {
    revision_id: { type: String, required: true, unique: true, index: true },
    article_id: { type: String, required: true, index: true },
    version: { type: Number, required: true, min: 1 },
    title: { type: String, required: true },
    slug: { type: String, required: true },
    excerpt: { type: String, default: '' },
    content: { type: String, required: true },
    post_type: { type: String, default: 'bitacora' },
    category_ids: { type: [String], default: [] },
    tag_ids: { type: [String], default: [] },
    media_ids: { type: [String], default: [] },
    featured_image_url: { type: String, default: null },
    author_id: { type: String, required: true },
    note: { type: String, default: '' },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: false },
    versionKey: false,
  }
);

revisionSchema.index({ article_id: 1, version: -1 });

export const RevisionModel =
  mongoose.models.Revision || mongoose.model<IRevision>('Revision', revisionSchema);
