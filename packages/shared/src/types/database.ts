export type UserLevel = 'intern' | 'junior' | 'mid';
export type MissionDifficulty = 'easy' | 'medium' | 'hard';
export type MissionStatus = 'active' | 'completed' | 'failed' | 'abandoned';
export type CommunicationStyle = 'informal' | 'formal' | 'mixed';
export type NpcTone = 'encouraging' | 'strict' | 'neutral';

export interface Profile {
    id: string;
    username: string;
    email: string;
    full_name?: string;
    avatar_url?: string;
    level: UserLevel;
    xp: number;
    coins: number;
    energy: number;
    current_streak: number;
    communication_style?: CommunicationStyle;
    strengths?: string[];
    weaknesses?: string[];
    behavior_pattern?: string;
    preferred_npc_tone: NpcTone;
    difficulty_level: MissionDifficulty;
    created_at: string;
    updated_at: string;
    last_login_at?: string;
}

export interface MissionConfig {
    initial_state: {
        mail?: Array<{ id: string; from: string; subject: string; body: string }>;
        files?: Array<{ id: string; name: string; content: string }>;
    };
    steps: Array<{
        id: string;
        instruction: string;
        trigger: Record<string, any>;
        rubric: string;
    }>;
}

export interface Mission {
    id: string;
    title: string;
    description: string;
    role_level: UserLevel;
    difficulty: MissionDifficulty;
    config: MissionConfig;
    xp_reward: number;
    coin_reward: number;
    energy_cost: number;
    order_index: number;
    is_active: boolean;
    created_at: string;
}

export interface UserMission {
    id: string;
    user_id: string;
    mission_id: string;
    status: MissionStatus;
    current_step_index: number;
    step_scores: Array<{ step: number; score: number; timestamp: string }>;
    score_average?: number;
    started_at: string;
    completed_at?: string;
    last_activity_at: string;
}

export interface GameEvent {
    id: string;
    user_id: string;
    event_type: string;
    metadata: Record<string, any>;
    created_at: string;
}

export interface AiEvaluation {
    id: string;
    user_id: string;
    mission_id?: string;
    action_type: string;
    user_input: string;
    context?: Record<string, any>;
    score?: number;
    feedback?: string;
    detected_skill?: string;
    detected_issue?: string;
    suggested_improvement?: string;
    profile_updates_applied?: Record<string, any>;
    model_used: string;
    temperature: number;
    tokens_used?: number;
    duration_ms?: number;
    created_at: string;
}
