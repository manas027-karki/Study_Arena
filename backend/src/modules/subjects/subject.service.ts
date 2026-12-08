import { AppError } from '../../shared/errors/app-error';
import { SubjectModel } from './subject.model';
import type { CreateSubjectInput } from './subject.schemas';

export async function listActiveSubjects() {
  const subjects = await SubjectModel.find({ isActive: true })
    .select({
      name: 1,
      slug: 1,
      description: 1,
      topics: 1,
      isActive: 1,
      createdAt: 1,
      updatedAt: 1,
    })
    .sort({ name: 1 })
    .lean();

  return { data: { subjects } };
}

export async function createSubject(input: CreateSubjectInput, createdBy: string) {
  const existing = await SubjectModel.findOne({ $or: [{ slug: input.slug }, { name: input.name }] })
    .select({ _id: 1 })
    .lean();
  if (existing !== null) {
    throw new AppError(
      409,
      'SUBJECT_ALREADY_EXISTS',
      'A subject with this name or slug already exists.',
    );
  }

  const subject = await SubjectModel.create({
    name: input.name,
    slug: input.slug,
    description: input.description ?? '',
    topics: input.topics.map((topic) => ({
      name: topic.name,
      slug: topic.slug,
      isActive: topic.isActive ?? true,
    })),
    isActive: input.isActive ?? true,
    createdBy,
  });

  return { data: { subject } };
}
