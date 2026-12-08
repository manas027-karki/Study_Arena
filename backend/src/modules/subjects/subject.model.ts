import {
  Schema,
  model,
  models,
  type HydratedDocument,
  type InferSchemaType,
  type Model,
} from 'mongoose';

const topicSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    slug: { type: String, required: true, trim: true, lowercase: true, maxlength: 80 },
    isActive: { type: Boolean, default: true, required: true },
  },
  { _id: true },
);

const subjectSchema = new Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 100 },
    slug: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 100,
      unique: true,
    },
    description: { type: String, default: '', trim: true, maxlength: 300 },
    topics: {
      type: [topicSchema],
      default: [],
      validate: {
        validator: (topics: unknown[]) => topics.length <= 100,
        message: 'A subject cannot contain more than 100 topics.',
      },
    },
    isActive: { type: Boolean, default: true, required: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
  },
  {
    timestamps: true,
    versionKey: false,
  },
);

subjectSchema.index({ name: 1 }, { unique: true });
subjectSchema.index({ isActive: 1, name: 1 });

export type Subject = InferSchemaType<typeof subjectSchema>;
export type SubjectDocument = HydratedDocument<Subject>;
export type Topic = InferSchemaType<typeof topicSchema>;

export const SubjectModel: Model<Subject> =
  (models.Subject as Model<Subject> | undefined) ?? model<Subject>('Subject', subjectSchema);
