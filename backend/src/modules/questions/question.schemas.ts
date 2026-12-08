import { z } from 'zod';

const optionSchema = z.object({
  id: z.string().trim().min(1).max(20),
  text: z.string().trim().min(1).max(300),
});

export const createQuestionSchema = z.object({
  subjectId: z.string().trim().min(1),
  topicId: z.string().trim().min(1),
  prompt: z.string().trim().min(5).max(1000),
  options: z.array(optionSchema).min(2).max(6),
  correctOptionId: z.string().trim().min(1).max(20),
  explanation: z.string().trim().max(1000).optional(),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
});

export const listQuestionsQuerySchema = z.object({
  subjectId: z.string().trim().min(1).optional(),
  topicId: z.string().trim().min(1).optional(),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD']).optional(),
  status: z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']).optional(),
});

export type CreateQuestionInput = z.infer<typeof createQuestionSchema>;
export type ListQuestionsQuery = z.infer<typeof listQuestionsQuerySchema>;
