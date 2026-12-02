import mongoose, { Schema, Document } from 'mongoose';

export interface ISnapshot extends Document {
  snapshot_id: string;
  article_id: string;
  version: number;
  slug: string;
  payload: Record<string, unknown>;
  checksum_sha256: string;
  created_by: string;
  created_at: Date;
}

const snapshotSchema = new Schema<ISnapshot>(
  {
    snapshot_id: { type: String, required: true, unique: true, index: true },
    article_id: { type: String, required: true, index: true },
    version: { type: Number, required: true, min: 1 },
    slug: { type: String, required: true },
    payload: { type: Schema.Types.Mixed, required: true },
    checksum_sha256: { type: String, required: true },
    created_by: { type: String, required: true },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: false },
    versionKey: false,
  }
);

export const SnapshotModel =
  mongoose.models.Snapshot || mongoose.model<ISnapshot>('Snapshot', snapshotSchema);
