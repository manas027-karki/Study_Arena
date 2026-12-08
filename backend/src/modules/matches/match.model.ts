import {
  Schema,
  model,
  models,
  type HydratedDocument,
  type InferSchemaType,
  type Model,
} from 'mongoose';

const matchConfigSnapshotSchema = new Schema(
  {
    subjectId: { type: Schema.Types.ObjectId, ref: 'Subject', required: true },
    subjectName: { type: String, required: true, trim: true },
    topicIds: { type: [Schema.Types.ObjectId], default: [] },
    topicNames: { type: [String], default: [] },
    difficulty: { type: String, enum: ['EASY', 'MEDIUM', 'HARD', 'MIXED'], required: true },
    questionCount: { type: Number, required: true, min: 1, max: 50 },
    timePerQuestionSec: { type: Number, required: true, min: 5, max: 300 },
    scoringVersion: { type: String, required: true, default: 'v1' },
  },
  { _id: false },
);

const matchQuestionOptionSchema = new Schema(
  {
    id: { type: String, required: true },
    text: { type: String, required: true },
  },
  { _id: false },
);

const matchQuestionSnapshotSchema = new Schema(
  {
    questionId: { type: Schema.Types.ObjectId, ref: 'Question', required: true },
    version: { type: Number, required: true, min: 1 },
    position: { type: Number, required: true, min: 1 },
    prompt: { type: String, required: true },
    options: { type: [matchQuestionOptionSchema], required: true },
    correctOptionId: { type: String, required: true, select: false },
    explanation: { type: String, default: null },
    difficulty: { type: String, enum: ['EASY', 'MEDIUM', 'HARD'], required: true },
  },
  { _id: false },
);

const matchParticipantSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    displayNameSnapshot: { type: String, required: true, trim: true, maxlength: 40 },
    score: { type: Number, required: true, default: 0, min: 0 },
    correctCount: { type: Number, required: true, default: 0, min: 0 },
    incorrectCount: { type: Number, required: true, default: 0, min: 0 },
    unansweredCount: { type: Number, required: true, default: 0, min: 0 },
    averageResponseTimeMs: { type: Number, default: null, min: 0 },
    rank: { type: Number, default: null, min: 1 },
  },
  { _id: false },
);

const matchSchema = new Schema(
  {
    roomId: { type: Schema.Types.ObjectId, ref: 'Room', required: true, index: true },
    roomCodeSnapshot: { type: String, required: true, uppercase: true, trim: true },
    status: {
      type: String,
      enum: ['STARTING', 'IN_PROGRESS', 'FINISHED', 'CANCELLED'],
      default: 'STARTING',
      required: true,
      index: true,
    },
    hostId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    configSnapshot: { type: matchConfigSnapshotSchema, required: true },
    questionSnapshots: { type: [matchQuestionSnapshotSchema], default: [] },
    participants: { type: [matchParticipantSchema], default: [] },
    startedAt: { type: Date, default: null },
    finishedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

matchSchema.index({ 'participants.userId': 1, createdAt: -1 });
matchSchema.index({ status: 1, createdAt: -1 });

export type Match = InferSchemaType<typeof matchSchema>;
export type MatchDocument = HydratedDocument<Match>;

export const MatchModel: Model<Match> =
  (models.Match as Model<Match> | undefined) ?? model<Match>('Match', matchSchema);
