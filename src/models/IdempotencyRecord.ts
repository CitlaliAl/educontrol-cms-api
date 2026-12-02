import mongoose, { Schema, Document } from 'mongoose';

export interface IIdempotencyRecord extends Document {
  scope_key: string;
  key: string;
  method: string;
  path: string;
  request_hash: string;
  status_code: number;
  response_body: unknown;
  expires_at: Date;
  created_at: Date;
}

const idempotencySchema = new Schema<IIdempotencyRecord>(
  {
    scope_key: { type: String, required: true, unique: true, index: true },
    key: { type: String, required: true },
    method: { type: String, required: true },
    path: { type: String, required: true },
    request_hash: { type: String, required: true },
    status_code: { type: Number, required: true },
    response_body: { type: Schema.Types.Mixed, required: true },
    expires_at: { type: Date, required: true },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: false },
    versionKey: false,
  }
);

idempotencySchema.index({ expires_at: 1 }, { expireAfterSeconds: 0 });

export const IdempotencyRecordModel =
  mongoose.models.IdempotencyRecord ||
  mongoose.model<IIdempotencyRecord>('IdempotencyRecord', idempotencySchema);
