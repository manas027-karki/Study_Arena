import { z } from 'zod';

export const createRoomSchema = z.object({
  subjectId: z.string().trim().min(1),
  subjectName: z.string().trim().min(1).max(100),
  topicIds: z.array(z.string().trim().min(1)).max(20).default([]),
  topicNames: z.array(z.string().trim().min(1).max(80)).max(20).default([]),
  difficulty: z.enum(['EASY', 'MEDIUM', 'HARD', 'MIXED']),
  questionCount: z.number().int().min(1).max(50),
  timePerQuestionSec: z.number().int().min(5).max(300),
  maxPlayers: z.number().int().min(2).max(20).default(10),
});

export const joinRoomSchema = z.object({
  code: z
    .string()
    .trim()
    .min(4)
    .max(12)
    .transform((v) => v.toUpperCase()),
});

export type CreateRoomInput = z.infer<typeof createRoomSchema>;
export type JoinRoomInput = z.infer<typeof joinRoomSchema>;
