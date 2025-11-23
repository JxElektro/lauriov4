/**
 * Mock Database Service
 * In-memory database for development without Supabase
 */

import type { Profile, Mission, UserMission, AiEvaluation } from '@laurio/shared';

// In-memory storage
const mockData = {
    profiles: new Map<string, Profile>(),
    missions: new Map<string, Mission>(),
    userMissions: new Map<string, UserMission>(),
    aiEvaluations: [] as AiEvaluation[],
};

// Initialize with sample data
function initializeMockData() {
    // Sample mission
    const mission: Mission = {
        id: 'mission_001',
        title: 'Primer día: Responder correo de bienvenida',
        description: 'Tu jefe te ha enviado un correo de bienvenida a la empresa. Debes responder de manera profesional confirmando tu asistencia a la reunión de orientación.',
        role_level: 'intern',
        difficulty: 'easy',
        config: {
            initial_state: {
                mail: [
                    {
                        mail: [
                            {
                                id: 'm1',
                                from: 'jefe@laurio.corp',
                                subject: 'Bienvenido a Laurio Corp',
                                body: 'Hola, bienvenido al equipo. Tendremos una reunión de orientación mañana a las 10:00 AM. Por favor confirma tu asistencia. Saludos, Director de RRHH',
                            },
                        ] as Array<{ id: string; from: string; subject: string; body: string }>,
                    },
                ],
            },
            steps: [
                {
                    id: 'step_1',
                    instruction: 'Responde al correo confirmando tu asistencia de manera profesional',
                    trigger: {
                        type: 'email_reply',
                        expectedRecipient: 'jefe@laurio.corp',
                    },
                    rubric: 'Evalúa: 1) Saludo formal apropiado, 2) Confirmación clara de asistencia, 3) Mención de hora específica, 4) Cierre profesional, 5) Ortografía y gramática correctas',
                },
            ],
        },
        xp_reward: 100,
        energy_cost: 10,
        order_index: 1,
        is_active: true,
        created_at: new Date().toISOString(),
    };

    mockData.missions.set(mission.id, mission);

    // Sample profile
    const profile: Profile = {
        id: 'user_001',
        username: 'demo_user',
        email: 'demo@laurio.corp',
        full_name: 'Usuario Demo',
        level: 'intern',
        xp: 0,
        energy: 100,
        current_streak: 0,
        preferred_npc_tone: 'encouraging',
        difficulty_level: 'easy',
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
    };

    mockData.profiles.set(profile.id, profile);
}

initializeMockData();

export const mockDb = {
    // Missions
    async getMissions(filters?: { level?: string; difficulty?: string }) {
        const missions = Array.from(mockData.missions.values());

        let filtered = missions.filter(m => m.is_active);

        if (filters?.level) {
            filtered = filtered.filter(m => m.role_level === filters.level);
        }

        if (filters?.difficulty) {
            filtered = filtered.filter(m => m.difficulty === filters.difficulty);
        }

        return filtered.sort((a, b) => a.order_index - b.order_index);
    },

    async getMissionById(id: string) {
        return mockData.missions.get(id) || null;
    },

    // User Missions
    async getUserMission(userId: string, missionId: string) {
        return Array.from(mockData.userMissions.values()).find(
            um => um.user_id === userId && um.mission_id === missionId
        ) || null;
    },

    async createUserMission(data: { user_id: string; mission_id: string }) {
        const userMission: UserMission = {
            id: `um_${Date.now()}`,
            user_id: data.user_id,
            mission_id: data.mission_id,
            status: 'active',
            current_step_index: 0,
            step_scores: [],
            started_at: new Date().toISOString(),
            last_activity_at: new Date().toISOString(),
        };

        mockData.userMissions.set(userMission.id, userMission);
        return userMission;
    },

    async updateUserMission(id: string, updates: Partial<UserMission>) {
        const existing = mockData.userMissions.get(id);
        if (!existing) return null;

        const updated = { ...existing, ...updates };
        mockData.userMissions.set(id, updated);
        return updated;
    },

    // AI Evaluations
    async createAiEvaluation(data: Omit<AiEvaluation, 'id' | 'created_at'>) {
        const evaluation: AiEvaluation = {
            ...data,
            id: `eval_${Date.now()}`,
            created_at: new Date().toISOString(),
        };

        mockData.aiEvaluations.push(evaluation);
        return evaluation;
    },

    // Profiles
    async getProfile(userId: string) {
        return mockData.profiles.get(userId) || null;
    },
};
