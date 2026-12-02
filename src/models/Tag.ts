import mongoose, { Schema, Document } from 'mongoose';

export interface ITag extends Document {
  tag_id: string;
  name: string;
  slug: string;
  created_at: Date;
  updated_at: Date;
}

const tagSchema = new Schema<ITag>(
  {
    tag_id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    versionKey: false,
  }
);

export const TagModel = mongoose.models.Tag || mongoose.model<ITag>('Tag', tagSchema);
