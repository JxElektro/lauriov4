export type ItemType = 'consumable' | 'equipment' | 'decoration';

export interface Item {
    id: string;
    name: string;
    description: string;
    type: ItemType;
    effect?: {
        type: 'energy_restore' | 'xp_boost' | 'stat_boost';
        value: number;
        duration?: number; // in minutes, for boosts
    };
    price: number;
    icon: string; // emoji or asset path
}

export interface InventoryItem {
    id: string; // unique instance id
    user_id: string;
    item_id: string;
    quantity: number;
    is_equipped: boolean;
    acquired_at: string;
}

export interface ShopItem extends Item {
    is_available: boolean;
    min_level?: string;
}
