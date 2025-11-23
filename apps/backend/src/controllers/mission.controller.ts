import { Request, Response } from 'express';
import { supabase, mockDb } from '../services/supabase.service';

const USE_MOCK = !supabase;

export async function getMissions(req: Request, res: Response) {
    try {
        const { level, difficulty } = req.query;

        if (USE_MOCK) {
            const missions = await mockDb.getMissions({
                level: level as string,
                difficulty: difficulty as string,
            });
            return res.json(missions);
        }

        let query = supabase!
            .from('missions')
            .select('*')
            .eq('is_active', true)
            .order('order_index');

        if (level) {
            query = query.eq('role_level', level);
        }
        if (difficulty) {
            query = query.eq('difficulty', difficulty);
        }

        const { data: missions, error } = await query;

        if (error) throw error;

        res.json(missions);
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
}

export async function startMission(req: Request, res: Response) {
    try {
        const { id: missionId } = req.params;
        const { userId } = req.body;

        if (!userId) {
            return res.status(400).json({ error: 'userId is required' });
        }

        if (USE_MOCK) {
            const mission = await mockDb.getMissionById(missionId);
            if (!mission) {
                return res.status(404).json({ error: 'Mission not found' });
            }

            const existing = await mockDb.getUserMission(userId, missionId);
            if (existing) {
                return res.json({
                    userMissionId: existing.id,
                    missionConfig: mission.config,
                    message: 'Mission already started',
                });
            }

            const userMission = await mockDb.createUserMission({
                user_id: userId,
                mission_id: missionId,
            });

            return res.json({
                userMissionId: userMission.id,
                missionConfig: mission.config,
            });
        }

        // Supabase implementation
        const { data: mission, error: missionError } = await supabase!
            .from('missions')
            .select('*')
            .eq('id', missionId)
            .single();

        if (missionError || !mission) {
            return res.status(404).json({ error: 'Mission not found' });
        }

        const { data: existing } = await supabase!
            .from('user_missions')
            .select('*')
            .eq('user_id', userId)
            .eq('mission_id', missionId)
            .single();

        if (existing) {
            return res.json({
                userMissionId: existing.id,
                missionConfig: mission.config,
                message: 'Mission already started',
            });
        }

        const { data: userMission, error: createError } = await supabase!
            .from('user_missions')
            .insert({
                user_id: userId,
                mission_id: missionId,
                status: 'active',
                current_step_index: 0,
            })
            .select()
            .single();

        if (createError) throw createError;

        res.json({
            userMissionId: userMission.id,
            missionConfig: mission.config,
        });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
}

export async function submitMissionStep(req: Request, res: Response) {
    try {
        const { id: userMissionId } = req.params;
        const { userInput, score } = req.body;

        if (USE_MOCK) {
            const userMission = await mockDb.updateUserMission(userMissionId, {
                step_scores: [{ step: 0, score, timestamp: new Date().toISOString() }],
                score_average: score,
                current_step_index: 1,
                status: 'completed',
                completed_at: new Date().toISOString(),
                last_activity_at: new Date().toISOString(),
            });

            if (!userMission) {
                return res.status(404).json({ error: 'User mission not found' });
            }

            return res.json({
                success: true,
                userMission,
                scoreAverage: score,
            });
        }

        // Supabase implementation
        const { data: userMission, error: fetchError } = await supabase!
            .from('user_missions')
            .select('*')
            .eq('id', userMissionId)
            .single();

        if (fetchError || !userMission) {
            return res.status(404).json({ error: 'User mission not found' });
        }

        const stepScores = userMission.step_scores || [];
        stepScores.push({
            step: userMission.current_step_index,
            score,
            timestamp: new Date().toISOString(),
        });

        const scoreAverage =
            stepScores.reduce((sum: number, s: any) => sum + s.score, 0) / stepScores.length;

        const { data: updated, error: updateError } = await supabase!
            .from('user_missions')
            .update({
                step_scores: stepScores,
                score_average: scoreAverage,
                current_step_index: userMission.current_step_index + 1,
                status: 'completed',
                completed_at: new Date().toISOString(),
                last_activity_at: new Date().toISOString(),
            })
            .eq('id', userMissionId)
            .select()
            .single();

        if (updateError) throw updateError;

        res.json({
            success: true,
            userMission: updated,
            scoreAverage,
        });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
}
