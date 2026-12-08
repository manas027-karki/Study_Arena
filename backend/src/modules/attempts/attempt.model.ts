import {
  Schema,
  model,
  models,
  type HydratedDocument,
  type InferSchemaType,
  type Model,
} from 'mongoose';

const attemptSchema = new Schema(
  {
    matchId: { type: Schema.Types.ObjectId, ref: 'Match', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    questionId: { type: Schema.Types.ObjectId, ref: 'Question', required: true },
    questionPosition: { type: Number, required: true, min: 1 },
    selectedOptionId: { type: String, default: null },
    submittedAt: { type: Date, default: null },
    responseTimeMs: { type: Number, default: null, min: 0 },
    isCorrect: { type: Boolean, required: true },
    scoreAwarded: { type: Number, required: true, min: 0, default: 0 },
    timedOut: { type: Boolean, required: true, default: false },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  },
);

attemptSchema.index({ matchId: 1, userId: 1, questionPosition: 1 }, { unique: true });
attemptSchema.index({ userId: 1, createdAt: -1 });
attemptSchema.index({ matchId: 1, questionPosition: 1 });

export type Attempt = InferSchemaType<typeof attemptSchema>;
export type AttemptDocument = HydratedDocument<Attempt>;

export const AttemptModel: Model<Attempt> =
  (models.Attempt as Model<Attempt> | undefined) ?? model<Attempt>('Attempt', attemptSchema);
