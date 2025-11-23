import { Request, Response } from 'express';
import { supabase } from '../services/supabase.service';

export async function getMissions(req: Request, res: Response) {
    try {
        const { level, difficulty } = req.query;

        let query = supabase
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

        // Check if mission exists
        const { data: mission, error: missionError } = await supabase
            .from('missions')
            .select('*')
            .eq('id', missionId)
            .single();

        if (missionError || !mission) {
            return res.status(404).json({ error: 'Mission not found' });
        }

        // Check if user already started this mission
        const { data: existing } = await supabase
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

        // Create user mission
        const { data: userMission, error: createError } = await supabase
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

        // Get current mission state
        const { data: userMission, error: fetchError } = await supabase
            .from('user_missions')
            .select('*')
            .eq('id', userMissionId)
            .single();

        if (fetchError || !userMission) {
            return res.status(404).json({ error: 'User mission not found' });
        }

        // Add score to step_scores
        const stepScores = userMission.step_scores || [];
        stepScores.push({
            step: userMission.current_step_index,
            score,
            timestamp: new Date().toISOString(),
        });

        // Calculate average
        const scoreAverage =
            stepScores.reduce((sum: number, s: any) => sum + s.score, 0) / stepScores.length;

        // Update user mission
        const { data: updated, error: updateError } = await supabase
            .from('user_missions')
            .update({
                step_scores: stepScores,
                score_average: scoreAverage,
                current_step_index: userMission.current_step_index + 1,
                status: 'completed', // For MVP, we only have 1 step
                completed_at: new Date().toISOString(),
                last_activity_at: new Date().toISOString(),
            })
            .eq('id', userMissionId)
            .select()
            .single();

        if (updateError) throw updateError;

        // Award XP (TODO: update user profile)

        res.json({
            success: true,
            userMission: updated,
            scoreAverage,
        });
    } catch (error: any) {
        res.status(500).json({ error: error.message });
    }
}
