import mongoose, { Schema, Document } from 'mongoose';

export type ScheduleStatus = 'pending' | 'processing' | 'executed' | 'cancelled' | 'failed';

export interface ISchedule extends Document {
  schedule_id: string;
  article_id: string;
  publish_at: Date;
  expected_version: number;
  status: ScheduleStatus;
  requested_by: string;
  executed_at: Date | null;
  error_message: string | null;
  created_at: Date;
  updated_at: Date;
}

const scheduleSchema = new Schema<ISchedule>(
  {
    schedule_id: { type: String, required: true, unique: true, index: true },
    article_id: { type: String, required: true, index: true },
    publish_at: { type: Date, required: true, index: true },
    expected_version: { type: Number, required: true, min: 1 },
    status: {
      type: String,
      enum: ['pending', 'processing', 'executed', 'cancelled', 'failed'],
      default: 'pending',
      index: true,
    },
    requested_by: { type: String, required: true },
    executed_at: { type: Date, default: null },
    error_message: { type: String, default: null },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
    versionKey: false,
  }
);

export const ScheduleModel =
  mongoose.models.Schedule || mongoose.model<ISchedule>('Schedule', scheduleSchema);
