import {
  Schema,
  model,
  models,
  type HydratedDocument,
  type InferSchemaType,
  type Model,
} from 'mongoose';

const roomMemberSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    displayNameSnapshot: { type: String, required: true, trim: true, maxlength: 40 },
    joinedAt: { type: Date, required: true, default: () => new Date() },
    isReady: { type: Boolean, default: false, required: true },
    disconnectedAt: { type: Date, default: null },
  },
  { _id: false },
);

const roomConfigSchema = new Schema(
  {
    subjectId: { type: Schema.Types.ObjectId, ref: 'Subject', required: true },
    subjectName: { type: String, required: true, trim: true, maxlength: 100 },
    topicIds: { type: [Schema.Types.ObjectId], default: [] },
    topicNames: { type: [String], default: [] },
    difficulty: { type: String, enum: ['EASY', 'MEDIUM', 'HARD', 'MIXED'], required: true },
    questionCount: { type: Number, required: true, min: 1, max: 50 },
    timePerQuestionSec: { type: Number, required: true, min: 5, max: 300 },
    maxPlayers: { type: Number, required: true, min: 2, max: 20 },
    scoringVersion: { type: String, required: true, default: 'v1' },
  },
  { _id: false },
);

const roomSchema = new Schema(
  {
    code: {
      type: String,
      required: true,
      uppercase: true,
      trim: true,
      unique: true,
      maxlength: 12,
    },
    hostId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    status: {
      type: String,
      enum: ['WAITING', 'STARTING', 'IN_PROGRESS', 'FINISHED', 'CANCELLED'],
      default: 'WAITING',
      required: true,
      index: true,
    },
    members: {
      type: [roomMemberSchema],
      default: [],
      validate: {
        validator: (members: unknown[]) => members.length <= 20,
        message: 'A room cannot contain more than 20 members.',
      },
    },
    config: { type: roomConfigSchema, required: true },
    activeMatchId: { type: Schema.Types.ObjectId, ref: 'Match', default: null },
    startedAt: { type: Date, default: null },
    finishedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

roomSchema.index({ status: 1, updatedAt: -1 });
roomSchema.index({ 'members.userId': 1, status: 1 });

export type Room = InferSchemaType<typeof roomSchema>;
export type RoomDocument = HydratedDocument<Room>;

export const RoomModel: Model<Room> =
  (models.Room as Model<Room> | undefined) ?? model<Room>('Room', roomSchema);
