/**
 * Mock Database Service
 * In-memory database for development without Supabase
 */

import type { Profile, Mission, UserMission, AiEvaluation, MissionConfig, ShopItem, InventoryItem } from '@laurio/shared';

// In-memory storage
const mockData = {
    profiles: new Map<string, Profile>(),
    missions: new Map<string, Mission>(),
    userMissions: new Map<string, UserMission>(),
    aiEvaluations: [] as AiEvaluation[],
    shopItems: new Map<string, ShopItem>(),
    inventory: new Map<string, InventoryItem>(),
};

// Initialize with sample data
function initializeMockData() {
    // Sample mission
    const missionConfig: MissionConfig = {
        initial_state: {
            mail: [
                {
                    id: 'm1',
                    from: 'jefe@laurio.corp',
                    subject: 'Bienvenido a Laurio Corp',
                    body: 'Hola, bienvenido al equipo. Tendremos una reunión de orientación mañana a las 10:00 AM. Por favor confirma tu asistencia. Saludos, Director de RRHH',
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
    };

    const mission1: Mission = {
        id: 'mission_001',
        title: 'Día 1: Correo de Bienvenida',
        description: 'Tu jefe te ha enviado un correo de bienvenida. Responde confirmando tu asistencia a la reunión de orientación.',
        role_level: 'intern',
        difficulty: 'easy',
        config: missionConfig,
        xp_reward: 100,
        coin_reward: 50,
        energy_cost: 10,
        order_index: 1,
        is_active: true,
        created_at: new Date().toISOString(),
    };
    mockData.missions.set(mission1.id, mission1);

    const mission2: Mission = {
        id: 'mission_002',
        title: 'Día 2: Solicitud Urgente',
        description: 'Un cliente está molesto por un retraso. Redacta una respuesta empática y profesional para calmar la situación.',
        role_level: 'intern',
        difficulty: 'medium',
        config: {
            initial_state: {
                mail: [{
                    id: 'm2',
                    from: 'cliente@empresa.com',
                    subject: 'URGENTE: ¿Dónde está mi pedido?',
                    body: 'Llevo esperando 3 días y nadie me contesta. Necesito una solución YA o cancelo el contrato.',
                }] as Array<{ id: string; from: string; subject: string; body: string }>,
            },
            steps: [{
                id: 'step_1',
                instruction: 'Responde al cliente calmando la situación',
                trigger: { type: 'email_reply', expectedRecipient: 'cliente@empresa.com' },
                rubric: 'Evalúa: 1) Empatía, 2) Disculpa profesional (sin admitir culpa legal), 3) Solución propuesta, 4) Tono calmado',
            }],
        },
        xp_reward: 150,
        coin_reward: 75,
        energy_cost: 15,
        order_index: 2,
        is_active: true,
        created_at: new Date().toISOString(),
    };
    mockData.missions.set(mission2.id, mission2);

    const mission3: Mission = {
        id: 'mission_003',
        title: 'Día 3: Reporte de Avance',
        description: 'Tu supervisor pide un breve reporte de tus actividades de la semana. Sé conciso y resalta tus logros.',
        role_level: 'intern',
        difficulty: 'hard',
        config: {
            initial_state: {
                mail: [{
                    id: 'm3',
                    from: 'supervisor@laurio.corp',
                    subject: 'Update semanal',
                    body: 'Hola, por favor envíame un resumen de lo que has avanzado esta semana antes de las 5 PM.',
                }] as Array<{ id: string; from: string; subject: string; body: string }>,
            },
            steps: [{
                id: 'step_1',
                instruction: 'Envía el reporte semanal',
                trigger: { type: 'email_reply', expectedRecipient: 'supervisor@laurio.corp' },
                rubric: 'Evalúa: 1) Estructura clara (bullet points), 2) Logros concretos, 3) Bloqueos identificados, 4) Brevedad',
            }],
        },
        xp_reward: 200,
        coin_reward: 100,
        energy_cost: 20,
        order_index: 3,
        is_active: true,
        created_at: new Date().toISOString(),
    };
    mockData.missions.set(mission3.id, mission3);

    // Sample Shop Items
    const items: ShopItem[] = [
        {
            id: 'item_coffee',
            name: 'Espresso Doble',
            description: 'Recupera 20 de energía instantáneamente.',
            type: 'consumable',
            effect: { type: 'energy_restore', value: 20 },
            price: 50,
            icon: '☕',
            is_available: true,
        },
        {
            id: 'item_suit',
            name: 'Traje Formal',
            description: 'Aumenta la ganancia de XP en un 10%.',
            type: 'equipment',
            effect: { type: 'xp_boost', value: 10 },
            price: 500,
            icon: '👔',
            is_available: true,
        },
        {
            id: 'item_plant',
            name: 'Planta de Escritorio',
            description: 'Una pequeña suculenta para alegrar tu día.',
            type: 'decoration',
            price: 100,
            icon: '🌵',
            is_available: true,
        },
    ];

    items.forEach(item => mockData.shopItems.set(item.id, item));

    // Sample profile
    const profile: Profile = {
        id: 'user_001',
        username: 'demo_user',
        email: 'demo@laurio.corp',
        full_name: 'Usuario Demo',
        level: 'intern',
        xp: 0,
        coins: 100, // Starting coins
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

    // Shop & Inventory
    async getShopItems() {
        return Array.from(mockData.shopItems.values());
    },

    async getInventory(userId: string) {
        return Array.from(mockData.inventory.values()).filter(i => i.user_id === userId);
    },

    async buyItem(userId: string, itemId: string) {
        const profile = mockData.profiles.get(userId);
        const item = mockData.shopItems.get(itemId);

        if (!profile || !item) throw new Error('User or Item not found');
        if (profile.coins < item.price) throw new Error('Insufficient coins');

        // Deduct coins
        profile.coins -= item.price;
        mockData.profiles.set(userId, profile);

        // Add to inventory
        const inventoryItem: InventoryItem = {
            id: `inv_${Date.now()}`,
            user_id: userId,
            item_id: itemId,
            quantity: 1,
            is_equipped: false,
            acquired_at: new Date().toISOString(),
        };

        mockData.inventory.set(inventoryItem.id, inventoryItem);

        return { success: true, newBalance: profile.coins, item: inventoryItem };
    },
};
