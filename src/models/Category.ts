import mongoose, { Schema, Document } from 'mongoose';

export interface ICategory extends Document {
  category_id: string;
  name: string;
  slug: string;
  description: string;
  active: boolean;
  created_at: Date;
  updated_at: Date;
}

const categorySchema = new Schema<ICategory>(
  {
    category_id: { type: String, required: true, unique: true, index: true },
    name: { type: String, required: true, trim: true, maxlength: 100 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    description: { type: String, default: '', maxlength: 300, trim: true },
    active: { type: Boolean, default: true, index: true },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    versionKey: false,
  }
);

export const CategoryModel =
  mongoose.models.Category || mongoose.model<ICategory>('Category', categorySchema);
