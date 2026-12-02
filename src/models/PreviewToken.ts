import mongoose, { Schema, Document } from 'mongoose';

export interface IPreviewToken extends Document {
  preview_id: string;
  article_id: string;
  token_hash: string;
  expires_at: Date;
  revoked_at: Date | null;
  created_by: string;
  created_at: Date;
}

const previewTokenSchema = new Schema<IPreviewToken>(
  {
    preview_id: { type: String, required: true, unique: true, index: true },
    article_id: { type: String, required: true, index: true },
    token_hash: { type: String, required: true, unique: true, index: true },
    expires_at: { type: Date, required: true, index: true },
    revoked_at: { type: Date, default: null },
    created_by: { type: String, required: true },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: false },
    versionKey: false,
  }
);

export const PreviewTokenModel =
  mongoose.models.PreviewToken ||
  mongoose.model<IPreviewToken>('PreviewToken', previewTokenSchema);
