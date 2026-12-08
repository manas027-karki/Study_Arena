import { Types } from 'mongoose';

import { AppError } from '../../shared/errors/app-error';
import { SubjectModel } from '../subjects/subject.model';
import { QuestionModel } from './question.model';
import type { CreateQuestionInput, ListQuestionsQuery } from './question.schemas';

export async function createQuestion(input: CreateQuestionInput, adminUserId: string) {
  if (!Types.ObjectId.isValid(input.subjectId) || !Types.ObjectId.isValid(input.topicId)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Invalid subject or topic id.');
  }

  const subject = await SubjectModel.findById(input.subjectId).lean();
  if (subject === null) {
    throw new AppError(404, 'SUBJECT_NOT_FOUND', 'Subject was not found.');
  }

  const topicExists = subject.topics.some((topic) => String(topic._id) === input.topicId);
  if (!topicExists) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Topic does not belong to the subject.');
  }

  const optionIds = new Set(input.options.map((option) => option.id));
  if (optionIds.size !== input.options.length) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Question options must have unique ids.');
  }
  if (!optionIds.has(input.correctOptionId)) {
    throw new AppError(400, 'VALIDATION_ERROR', 'correctOptionId must match an option id.');
  }

  const question = await QuestionModel.create({
    subjectId: input.subjectId,
    topicId: input.topicId,
    prompt: input.prompt,
    options: input.options,
    correctOptionId: input.correctOptionId,
    explanation: input.explanation ?? null,
    difficulty: input.difficulty,
    status: input.status ?? 'DRAFT',
    createdBy: adminUserId,
    updatedBy: adminUserId,
  });

  return { data: { question } };
}

export async function listQuestions(query: ListQuestionsQuery) {
  const filter: Record<string, unknown> = {};
  if (query.subjectId !== undefined) {
    if (!Types.ObjectId.isValid(query.subjectId)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid subjectId filter.');
    }
    filter.subjectId = query.subjectId;
  }
  if (query.topicId !== undefined) {
    if (!Types.ObjectId.isValid(query.topicId)) {
      throw new AppError(400, 'VALIDATION_ERROR', 'Invalid topicId filter.');
    }
    filter.topicId = query.topicId;
  }
  if (query.difficulty !== undefined) filter.difficulty = query.difficulty;
  if (query.status !== undefined) filter.status = query.status;

  const questions = await QuestionModel.find(filter)
    .select('+correctOptionId')
    .sort({ updatedAt: -1 })
    .limit(100)
    .lean();

  return { data: { questions } };
}
