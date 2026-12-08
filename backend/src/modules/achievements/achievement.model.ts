import {
  Schema,
  model,
  models,
  type HydratedDocument,
  type InferSchemaType,
  type Model,
} from 'mongoose';

const achievementSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    achievementCode: { type: String, required: true, trim: true, uppercase: true, maxlength: 64 },
    awardedAt: { type: Date, required: true, default: () => new Date() },
    sourceMatchId: { type: Schema.Types.ObjectId, ref: 'Match', default: null },
    metadata: { type: Schema.Types.Mixed, default: {} },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

achievementSchema.index({ userId: 1, achievementCode: 1 }, { unique: true });
achievementSchema.index({ userId: 1, awardedAt: -1 });

export type Achievement = InferSchemaType<typeof achievementSchema>;
export type AchievementDocument = HydratedDocument<Achievement>;

export const AchievementModel: Model<Achievement> =
  (models.Achievement as Model<Achievement> | undefined) ??
  model<Achievement>('Achievement', achievementSchema);
