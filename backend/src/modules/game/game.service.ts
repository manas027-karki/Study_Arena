import { Types } from 'mongoose';

import { AppError } from '../../shared/errors/app-error';
import { AttemptModel } from '../attempts/attempt.model';
import { MatchModel } from '../matches/match.model';
import { QuestionModel } from '../questions/question.model';
import { RoomModel } from '../rooms/room.model';

type RuntimeQuestion = {
  questionId: string;
  version: number;
  position: number;
  prompt: string;
  options: Array<{ id: string; text: string }>;
  correctOptionId: string;
  explanation: string | null;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  startedAt: Date;
  deadlineAt: Date;
  answeredUserIds: Set<string>;
  closed: boolean;
};

type RuntimeMatch = {
  matchId: string;
  roomCode: string;
  questionCount: number;
  timePerQuestionSec: number;
  currentIndex: number;
  questions: RuntimeQuestion[];
  timer: NodeJS.Timeout | null;
};

const runtimes = new Map<string, RuntimeMatch>();

function getRuntime(roomCode: string): RuntimeMatch {
  const runtime = runtimes.get(roomCode.toUpperCase());
  if (runtime === undefined) {
    throw new AppError(409, 'GAME_NOT_RUNNING', 'No active game runtime was found for this room.');
  }
  return runtime;
}

function scoreAnswer(
  isCorrect: boolean,
  responseTimeMs: number,
  timePerQuestionSec: number,
): number {
  if (!isCorrect) return 0;
  const maxMs = timePerQuestionSec * 1000;
  const remaining = Math.max(0, maxMs - responseTimeMs);
  const speedBonus = Math.round((remaining / maxMs) * 50);
  return 100 + speedBonus;
}

export async function startGame(roomCode: string, hostUserId: string) {
  const code = roomCode.toUpperCase();
  const existing = runtimes.get(code);
  if (existing) {
    throw new AppError(409, 'GAME_ALREADY_RUNNING', 'A game is already running for this room.');
  }

  const room = await RoomModel.findOne({ code });
  if (room === null) throw new AppError(404, 'ROOM_NOT_FOUND', 'Room was not found.');
  if (String(room.hostId) !== hostUserId) {
    throw new AppError(403, 'FORBIDDEN', 'Only the host can start the game.');
  }
  if (room.status !== 'WAITING') {
    throw new AppError(409, 'INVALID_ROOM_STATE', 'Room is not in a startable state.');
  }
  if (room.members.length < 2) {
    throw new AppError(409, 'NOT_ENOUGH_PLAYERS', 'At least two players are required to start.');
  }
  const allReady = room.members.every(
    (member) => member.isReady || String(member.userId) === hostUserId,
  );
  if (!allReady) {
    throw new AppError(409, 'PLAYERS_NOT_READY', 'All players must be ready before starting.');
  }

  const questionFilter: Record<string, unknown> = {
    subjectId: room.config.subjectId,
    status: 'PUBLISHED',
  };
  if (room.config.topicIds.length > 0) questionFilter.topicId = { $in: room.config.topicIds };
  if (room.config.difficulty !== 'MIXED') questionFilter.difficulty = room.config.difficulty;

  const questions = await QuestionModel.find(questionFilter)
    .select('+correctOptionId')
    .limit(room.config.questionCount)
    .lean();

  if (questions.length < room.config.questionCount) {
    throw new AppError(
      409,
      'NOT_ENOUGH_QUESTIONS',
      'Not enough published questions match the room configuration.',
    );
  }

  const now = new Date();
  const match = await MatchModel.create({
    roomId: room._id,
    roomCodeSnapshot: room.code,
    status: 'IN_PROGRESS',
    hostId: room.hostId,
    configSnapshot: {
      subjectId: room.config.subjectId,
      subjectName: room.config.subjectName,
      topicIds: room.config.topicIds,
      topicNames: room.config.topicNames,
      difficulty: room.config.difficulty,
      questionCount: room.config.questionCount,
      timePerQuestionSec: room.config.timePerQuestionSec,
      scoringVersion: room.config.scoringVersion,
    },
    questionSnapshots: questions.map((q, index) => ({
      questionId: q._id,
      version: q.version,
      position: index + 1,
      prompt: q.prompt,
      options: q.options,
      correctOptionId: q.correctOptionId,
      explanation: q.explanation ?? null,
      difficulty: q.difficulty,
    })),
    participants: room.members.map((member) => ({
      userId: member.userId,
      displayNameSnapshot: member.displayNameSnapshot,
      score: 0,
      correctCount: 0,
      incorrectCount: 0,
      unansweredCount: 0,
      averageResponseTimeMs: null,
      rank: null,
    })),
    startedAt: now,
    finishedAt: null,
  });

  room.status = 'IN_PROGRESS';
  room.activeMatchId = match._id;
  room.startedAt = now;
  await room.save();

  const runtime: RuntimeMatch = {
    matchId: String(match._id),
    roomCode: code,
    questionCount: questions.length,
    timePerQuestionSec: room.config.timePerQuestionSec,
    currentIndex: 0,
    questions: questions.map((q, index) => ({
      questionId: String(q._id),
      version: q.version,
      position: index + 1,
      prompt: q.prompt,
      options: q.options.map((o) => ({ id: o.id, text: o.text })),
      correctOptionId: q.correctOptionId,
      explanation: q.explanation ?? null,
      difficulty: q.difficulty,
      startedAt: now,
      deadlineAt: new Date(now.getTime() + room.config.timePerQuestionSec * 1000),
      answeredUserIds: new Set<string>(),
      closed: false,
    })),
    timer: null,
  };

  runtimes.set(code, runtime);
  return { runtime, matchId: runtime.matchId };
}

export function getCurrentQuestionPayload(roomCode: string) {
  const runtime = getRuntime(roomCode);
  const q = runtime.questions[runtime.currentIndex];
  if (q === undefined) throw new AppError(409, 'GAME_NOT_RUNNING', 'No active question.');
  return {
    data: {
      matchId: runtime.matchId,
      question: {
        questionId: q.questionId,
        position: q.position,
        total: runtime.questionCount,
        prompt: q.prompt,
        options: q.options,
        difficulty: q.difficulty,
        startedAt: q.startedAt.toISOString(),
        deadlineAt: q.deadlineAt.toISOString(),
        timePerQuestionSec: runtime.timePerQuestionSec,
      },
    },
  };
}

export async function submitAnswer(roomCode: string, userId: string, selectedOptionId: string) {
  const runtime = getRuntime(roomCode);
  const q = runtime.questions[runtime.currentIndex];
  if (q === undefined) throw new AppError(409, 'GAME_NOT_RUNNING', 'No active question.');

  const room = await RoomModel.findOne({ code: runtime.roomCode })
    .select({ members: 1, status: 1 })
    .lean();
  if (room === null) throw new AppError(404, 'ROOM_NOT_FOUND', 'Room was not found.');
  const isMember = room.members.some((m) => String(m.userId) === userId);
  if (!isMember) throw new AppError(403, 'FORBIDDEN', 'You are not a member of this room.');
  if (room.status !== 'IN_PROGRESS')
    throw new AppError(409, 'INVALID_ROOM_STATE', 'Room is not in progress.');

  if (q.closed) {
    return { data: { accepted: false, reason: 'QUESTION_CLOSED' as const, allAnswered: false } };
  }

  if (q.answeredUserIds.has(userId)) {
    return { data: { accepted: false, reason: 'ALREADY_ANSWERED' as const, allAnswered: false } };
  }

  const now = new Date();
  if (now.getTime() > q.deadlineAt.getTime()) {
    return { data: { accepted: false, reason: 'DEADLINE_PASSED' as const, allAnswered: false } };
  }

  const isCorrect = selectedOptionId === q.correctOptionId;
  const responseTimeMs = Math.max(0, now.getTime() - q.startedAt.getTime());
  const scoreAwarded = scoreAnswer(isCorrect, responseTimeMs, runtime.timePerQuestionSec);

  try {
    await AttemptModel.create({
      matchId: runtime.matchId,
      userId,
      questionId: q.questionId,
      questionPosition: q.position,
      selectedOptionId,
      submittedAt: now,
      responseTimeMs,
      isCorrect,
      scoreAwarded,
      timedOut: false,
    });
  } catch (error: unknown) {
    // Unique index guard: one attempt per player/question.
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      (error as { code?: unknown }).code === 11000
    ) {
      return { data: { accepted: false, reason: 'ALREADY_ANSWERED' as const } };
    }
    throw error;
  }

  q.answeredUserIds.add(userId);

  await MatchModel.updateOne(
    { _id: runtime.matchId, 'participants.userId': new Types.ObjectId(userId) },
    {
      $inc: {
        'participants.$.score': scoreAwarded,
        'participants.$.correctCount': isCorrect ? 1 : 0,
        'participants.$.incorrectCount': isCorrect ? 0 : 1,
      },
    },
  );

  const activeMemberCount = room.members.length;
  const allAnswered = q.answeredUserIds.size >= activeMemberCount;
  return {
    data: { accepted: true as const, isCorrect, scoreAwarded, responseTimeMs, allAnswered },
  };
}

export async function revealCurrentQuestion(roomCode: string) {
  const runtime = getRuntime(roomCode);
  const q = runtime.questions[runtime.currentIndex];
  if (q === undefined) throw new AppError(409, 'GAME_NOT_RUNNING', 'No active question.');
  if (q.closed) {
    const match = await MatchModel.findById(runtime.matchId).lean();
    const leaderboard = (match?.participants ?? [])
      .map((p) => ({
        userId: String(p.userId),
        displayName: p.displayNameSnapshot,
        score: p.score,
        correctCount: p.correctCount,
        incorrectCount: p.incorrectCount,
        unansweredCount: p.unansweredCount,
      }))
      .sort((a, b) => b.score - a.score || a.displayName.localeCompare(b.displayName));
    return {
      data: {
        matchId: runtime.matchId,
        questionId: q.questionId,
        position: q.position,
        correctOptionId: q.correctOptionId,
        explanation: q.explanation,
        leaderboard,
        alreadyClosed: true as const,
      },
    };
  }
  q.closed = true;

  const match = await MatchModel.findById(runtime.matchId).lean();
  if (match === null) throw new AppError(404, 'MATCH_NOT_FOUND', 'Match was not found.');

  // Mark unanswered participants as timeout attempts for this question.
  const answered = q.answeredUserIds;
  for (const participant of match.participants) {
    const uid = String(participant.userId);
    if (answered.has(uid)) continue;
    try {
      await AttemptModel.create({
        matchId: runtime.matchId,
        userId: uid,
        questionId: q.questionId,
        questionPosition: q.position,
        selectedOptionId: null,
        submittedAt: null,
        responseTimeMs: null,
        isCorrect: false,
        scoreAwarded: 0,
        timedOut: true,
      });
      await MatchModel.updateOne(
        { _id: runtime.matchId, 'participants.userId': participant.userId },
        { $inc: { 'participants.$.unansweredCount': 1 } },
      );
    } catch (error: unknown) {
      if (
        !(
          typeof error === 'object' &&
          error !== null &&
          'code' in error &&
          (error as { code?: unknown }).code === 11000
        )
      ) {
        throw error;
      }
    }
  }

  const leaderboard =
    (await MatchModel.findById(runtime.matchId).lean())?.participants
      .map((p) => ({
        userId: String(p.userId),
        displayName: p.displayNameSnapshot,
        score: p.score,
        correctCount: p.correctCount,
        incorrectCount: p.incorrectCount,
        unansweredCount: p.unansweredCount,
      }))
      .sort((a, b) => b.score - a.score || a.displayName.localeCompare(b.displayName)) ?? [];

  return {
    data: {
      matchId: runtime.matchId,
      questionId: q.questionId,
      position: q.position,
      correctOptionId: q.correctOptionId,
      explanation: q.explanation,
      leaderboard,
    },
  };
}

export async function advanceOrFinish(roomCode: string) {
  const runtime = getRuntime(roomCode);
  const nextIndex = runtime.currentIndex + 1;
  if (nextIndex >= runtime.questions.length) {
    await finishGame(roomCode);
    return { data: { finished: true as const, matchId: runtime.matchId } };
  }

  runtime.currentIndex = nextIndex;
  const q = runtime.questions[nextIndex];
  if (q === undefined) {
    await finishGame(roomCode);
    return { data: { finished: true as const, matchId: runtime.matchId } };
  }
  const now = new Date();
  q.startedAt = now;
  q.deadlineAt = new Date(now.getTime() + runtime.timePerQuestionSec * 1000);
  q.answeredUserIds = new Set<string>();
  q.closed = false;
  return {
    data: { finished: false as const, question: getCurrentQuestionPayload(roomCode).data.question },
  };
}

export async function finishGame(roomCode: string) {
  const code = roomCode.toUpperCase();
  const runtime = runtimes.get(code);
  if (runtime === undefined) return { data: { finished: true as const } };

  if (runtime.timer) clearTimeout(runtime.timer);
  runtimes.delete(code);

  const match = await MatchModel.findById(runtime.matchId);
  if (match === null) return { data: { finished: true as const } };

  const ranked = [...match.participants]
    .sort((a, b) => b.score - a.score || a.displayNameSnapshot.localeCompare(b.displayNameSnapshot))
    .map((p, index) => ({ ...p, rank: index + 1 }));

  match.participants = ranked as typeof match.participants;
  match.status = 'FINISHED';
  match.finishedAt = new Date();
  await match.save();

  await RoomModel.updateOne(
    { code },
    { $set: { status: 'FINISHED', finishedAt: new Date(), activeMatchId: match._id } },
  );

  return {
    data: {
      finished: true as const,
      matchId: String(match._id),
      leaderboard: ranked.map((p) => ({
        userId: String(p.userId),
        displayName: p.displayNameSnapshot,
        score: p.score,
        correctCount: p.correctCount,
        incorrectCount: p.incorrectCount,
        unansweredCount: p.unansweredCount,
        rank: p.rank,
      })),
    },
  };
}

export function setRuntimeTimer(roomCode: string, timer: NodeJS.Timeout) {
  const runtime = runtimes.get(roomCode.toUpperCase());
  if (runtime) {
    if (runtime.timer) clearTimeout(runtime.timer);
    runtime.timer = timer;
  }
}

export function clearRuntime(roomCode: string) {
  const runtime = runtimes.get(roomCode.toUpperCase());
  if (runtime?.timer) clearTimeout(runtime.timer);
  runtimes.delete(roomCode.toUpperCase());
}
