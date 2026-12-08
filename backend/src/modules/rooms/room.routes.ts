import { Router } from 'express';

import { requireAuth } from '../auth/auth.middleware';
import { createRoomHandler, getRoomHandler, joinRoomHandler } from './room.controller';

export const roomRouter = Router();

roomRouter.use(requireAuth);
roomRouter.post('/', createRoomHandler);
roomRouter.post('/join', joinRoomHandler);
roomRouter.get('/:code', getRoomHandler);
