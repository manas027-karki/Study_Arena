import {
  Schema,
  model,
  models,
  type HydratedDocument,
  type InferSchemaType,
  type Model,
} from 'mongoose';

const optionSchema = new Schema(
  {
    id: { type: String, required: true, trim: true, maxlength: 20 },
    text: { type: String, required: true, trim: true, maxlength: 300 },
  },
  { _id: false },
);

const questionSchema = new Schema(
  {
    subjectId: { type: Schema.Types.ObjectId, ref: 'Subject', required: true, index: true },
    topicId: { type: Schema.Types.ObjectId, required: true, index: true },
    prompt: { type: String, required: true, trim: true, maxlength: 1000 },
    options: {
      type: [optionSchema],
      required: true,
      validate: {
        validator: (options: Array<{ id: string }>) =>
          options.length >= 2 &&
          options.length <= 6 &&
          new Set(options.map((option) => option.id)).size === options.length,
        message: 'Questions must contain 2-6 options with unique ids.',
      },
    },
    correctOptionId: { type: String, required: true, trim: true, select: false },
    explanation: { type: String, default: null, trim: true, maxlength: 1000 },
    difficulty: {
      type: String,
      enum: ['EASY', 'MEDIUM', 'HARD'],
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ['DRAFT', 'PUBLISHED', 'ARCHIVED'],
      default: 'DRAFT',
      required: true,
      index: true,
    },
    version: { type: Number, default: 1, min: 1, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

questionSchema.index({ subjectId: 1, topicId: 1, difficulty: 1, status: 1 });
questionSchema.index({ status: 1, updatedAt: -1 });

questionSchema.pre('validate', function validateCorrectOption() {
  const optionIds = new Set(this.options.map((option) => option.id));
  if (!optionIds.has(this.correctOptionId)) {
    this.invalidate('correctOptionId', 'correctOptionId must match one of the option ids.');
  }
});

export type Question = InferSchemaType<typeof questionSchema>;
export type QuestionDocument = HydratedDocument<Question>;

export const QuestionModel: Model<Question> =
  (models.Question as Model<Question> | undefined) ?? model<Question>('Question', questionSchema);
