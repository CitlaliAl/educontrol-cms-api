import mongoose, { Schema, Document } from 'mongoose';

export interface IMedia extends Document {
  media_id: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  alt_text: string;
  caption: string;
  url: string;
  data: Buffer;
  uploaded_by: string;
  created_at: Date;
  updated_at: Date;
}

const mediaSchema = new Schema<IMedia>(
  {
    media_id: { type: String, required: true, unique: true, index: true },
    filename: { type: String, required: true, trim: true },
    mime_type: { type: String, required: true },
    size_bytes: { type: Number, required: true, min: 1 },
    alt_text: { type: String, default: '', trim: true },
    caption: { type: String, default: '', trim: true },
    url: { type: String, required: true },
    data: { type: Buffer, required: true, select: false },
    uploaded_by: { type: String, required: true },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    versionKey: false,
  }
);

export const MediaModel = mongoose.models.Media || mongoose.model<IMedia>('Media', mediaSchema);
