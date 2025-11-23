import { Router } from 'express';
import * as missionController from '../controllers/mission.controller';

export const missionsRouter = Router();

missionsRouter.get('/', missionController.getMissions);
missionsRouter.post('/:id/start', missionController.startMission);
missionsRouter.patch('/:id/submit', missionController.submitMissionStep);
