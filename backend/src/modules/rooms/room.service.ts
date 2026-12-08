import crypto from 'node:crypto';

import { AppError } from '../../shared/errors/app-error';
import { UserModel } from '../users/user.model';
import { RoomModel } from './room.model';
import type { CreateRoomInput } from './room.schemas';

function generateRoomCode(): string {
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

async function getDisplayName(userId: string): Promise<string> {
  const user = await UserModel.findById(userId).select({ displayName: 1 }).lean();
  if (user === null) {
    throw new AppError(401, 'UNAUTHORIZED', 'Authentication is required.');
  }
  return user.displayName;
}

export async function createRoom(input: CreateRoomInput, hostId: string) {
  const hostDisplayName = await getDisplayName(hostId);

  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = generateRoomCode();
    const existing = await RoomModel.findOne({ code }).select({ _id: 1 }).lean();
    if (existing !== null) continue;

    const room = await RoomModel.create({
      code,
      hostId,
      status: 'WAITING',
      members: [
        {
          userId: hostId,
          displayNameSnapshot: hostDisplayName,
          joinedAt: new Date(),
          isReady: false,
          disconnectedAt: null,
        },
      ],
      config: {
        subjectId: input.subjectId,
        subjectName: input.subjectName,
        topicIds: input.topicIds,
        topicNames: input.topicNames,
        difficulty: input.difficulty,
        questionCount: input.questionCount,
        timePerQuestionSec: input.timePerQuestionSec,
        maxPlayers: input.maxPlayers,
        scoringVersion: 'v1',
      },
    });

    return { data: { room } };
  }

  throw new AppError(500, 'ROOM_CODE_GENERATION_FAILED', 'Could not generate a unique room code.');
}

export async function joinRoomByCode(code: string, userId: string) {
  const room = await RoomModel.findOne({ code: code.toUpperCase() });
  if (room === null) {
    throw new AppError(404, 'ROOM_NOT_FOUND', 'Room was not found.');
  }
  if (room.status !== 'WAITING') {
    throw new AppError(409, 'ROOM_NOT_JOINABLE', 'Room is not accepting new players.');
  }

  const alreadyMember = room.members.some((member) => String(member.userId) === userId);
  if (!alreadyMember) {
    if (room.members.length >= room.config.maxPlayers) {
      throw new AppError(409, 'ROOM_FULL', 'Room is full.');
    }
    const displayName = await getDisplayName(userId);
    room.members.push({
      userId: userId as never,
      displayNameSnapshot: displayName,
      joinedAt: new Date(),
      isReady: false,
      disconnectedAt: null,
    } as never);
    await room.save();
  }

  return { data: { room } };
}

export async function getRoomByCode(code: string, userId: string) {
  const room = await RoomModel.findOne({ code: code.toUpperCase() }).lean();
  if (room === null) {
    throw new AppError(404, 'ROOM_NOT_FOUND', 'Room was not found.');
  }

  const isMember = room.members.some((member) => String(member.userId) === userId);
  if (!isMember) {
    throw new AppError(403, 'FORBIDDEN', 'You are not a member of this room.');
  }

  return { data: { room } };
}
