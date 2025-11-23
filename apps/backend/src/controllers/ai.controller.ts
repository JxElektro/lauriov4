import { Request, Response } from 'express';
import { evaluateAction as evaluateWithOpenAI } from '../services/openai.service';
import { supabase, mockDb } from '../services/supabase.service';
import type { EvaluateActionRequest } from '@laurio/shared';

const USE_MOCK = !supabase;

export async function evaluateAction(req: Request, res: Response) {
    try {
        const startTime = Date.now();
        const { actionType, originalContext, userInput, rubric, missionId, userId } = req.body as EvaluateActionRequest & { userId: string };

        if (!actionType || !userInput || !rubric || !userId) {
            return res.status(400).json({
                error: 'Missing required fields: actionType, userInput, rubric, userId'
            });
        }

        // Call OpenAI (or mock) for evaluation
        const aiResult = await evaluateWithOpenAI({
            actionType,
            userInput,
            context: originalContext,
            rubric,
        });

        const duration = Date.now() - startTime;

        // Save evaluation to database
        if (USE_MOCK) {
            await mockDb.createAiEvaluation({
                user_id: userId,
                mission_id: missionId || null,
                action_type: actionType,
                user_input: userInput,
                context: originalContext,
                score: aiResult.score,
                feedback: aiResult.feedback,
                detected_skill: aiResult.detectedSkill || null,
                detected_issue: aiResult.detectedIssue || null,
                suggested_improvement: aiResult.suggestedImprovement || null,
                model_used: 'gpt-4o-mini',
                temperature: 0.3,
                duration_ms: duration,
            });
        } else {
            const { error: dbError } = await supabase!
                .from('ai_evaluations')
                .insert({
                    user_id: userId,
                    mission_id: missionId || null,
                    action_type: actionType,
                    user_input: userInput,
                    context: originalContext,
                    score: aiResult.score,
                    feedback: aiResult.feedback,
                    detected_skill: aiResult.detectedSkill || null,
                    detected_issue: aiResult.detectedIssue || null,
                    suggested_improvement: aiResult.suggestedImprovement || null,
                    model_used: 'gpt-4o-mini',
                    temperature: 0.3,
                    duration_ms: duration,
                });

            if (dbError) {
                console.error('Failed to save evaluation:', dbError);
            }
        }

        // Determine if passed (score >= 70)
        const passed = aiResult.score >= 70;

        // Response
        res.json({
            score: aiResult.score,
            passed,
            feedback: aiResult.feedback,
            detectedSkill: aiResult.detectedSkill,
            detectedIssue: aiResult.detectedIssue,
            suggestedImprovement: aiResult.suggestedImprovement,
            diagnostics: {
                model: 'gpt-4o-mini',
                temperature: 0.3,
                tokensUsed: 0,
                durationMs: duration,
            },
        });
    } catch (error: any) {
        console.error('Evaluation error:', error);
        res.status(500).json({ error: error.message });
    }
}
