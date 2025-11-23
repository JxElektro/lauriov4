import { Mission, UserMission } from './database';

export interface EvaluateActionRequest {
    actionType: string;
    originalContext: Record<string, any>;
    userInput: string;
    rubric: string;
    missionId?: string;
}

export interface EvaluateActionResponse {
    score: number;
    passed: boolean;
    feedback: string;
    detectedSkill?: string;
    detectedIssue?: string;
    suggestedImprovement?: string;
    profileUpdates?: {
        strengthsAdded?: string[];
        weaknessesAdded?: string[];
        weaknessesRemoved?: string[];
    };
    diagnostics: {
        model: string;
        temperature: number;
        tokensUsed: number;
        durationMs: number;
    };
}

export interface GetMissionsResponse extends Mission {
    userProgress?: {
        status: string;
        currentStep: number;
        scoreAverage?: number;
    };
}

export interface StartMissionResponse {
    userMissionId: string;
    missionConfig: Mission['config'];
}
