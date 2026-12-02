import { IPreviewToken, PreviewTokenModel } from '../models/PreviewToken';
import { IRevision, RevisionModel } from '../models/Revision';
import { ISchedule, ScheduleModel } from '../models/Schedule';
import { ISnapshot, SnapshotModel } from '../models/Snapshot';

export const editorialArtifactsRepository = {
  async createRevision(input: Partial<IRevision>): Promise<IRevision> {
    return RevisionModel.create(input);
  },

  async listRevisions(
    articleId: string,
    page: number,
    perPage: number
  ): Promise<{ items: IRevision[]; total: number }> {
    const skip = (page - 1) * perPage;
    const [items, total] = await Promise.all([
      RevisionModel.find({ article_id: articleId })
        .sort({ version: -1, created_at: -1 })
        .skip(skip)
        .limit(perPage),
      RevisionModel.countDocuments({ article_id: articleId }),
    ]);
    return { items, total };
  },

  async findRevisionById(articleId: string, revisionId: string): Promise<IRevision | null> {
    return RevisionModel.findOne({ article_id: articleId, revision_id: revisionId });
  },

  async createSchedule(input: Partial<ISchedule>): Promise<ISchedule> {
    return ScheduleModel.create(input);
  },

  async cancelPendingSchedules(articleId: string): Promise<void> {
    await ScheduleModel.updateMany(
      { article_id: articleId, status: 'pending' },
      { $set: { status: 'cancelled' } }
    );
  },

  async claimNextDueSchedule(now: Date): Promise<ISchedule | null> {
    return ScheduleModel.findOneAndUpdate(
      { status: 'pending', publish_at: { $lte: now } },
      { $set: { status: 'processing' } },
      { sort: { publish_at: 1 }, new: true }
    );
  },

  async markScheduleExecuted(scheduleId: string): Promise<void> {
    await ScheduleModel.updateOne(
      { schedule_id: scheduleId },
      { $set: { status: 'executed', executed_at: new Date() } }
    );
  },

  async markScheduleFailed(scheduleId: string, errorMessage: string): Promise<void> {
    await ScheduleModel.updateOne(
      { schedule_id: scheduleId },
      { $set: { status: 'failed', error_message: errorMessage } }
    );
  },

  async createPreviewToken(input: Partial<IPreviewToken>): Promise<IPreviewToken> {
    return PreviewTokenModel.create(input);
  },

  async findValidPreviewByHash(tokenHash: string): Promise<IPreviewToken | null> {
    return PreviewTokenModel.findOne({
      token_hash: tokenHash,
      revoked_at: null,
      expires_at: { $gt: new Date() },
    });
  },

  async revokePreview(articleId: string, previewId: string): Promise<boolean> {
    const res = await PreviewTokenModel.updateOne(
      { article_id: articleId, preview_id: previewId, revoked_at: null },
      { $set: { revoked_at: new Date() } }
    );
    return res.modifiedCount > 0;
  },

  async createSnapshot(input: Partial<ISnapshot>): Promise<ISnapshot> {
    return SnapshotModel.create(input);
  },
};
