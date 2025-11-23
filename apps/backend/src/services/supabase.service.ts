import { createClient } from '@supabase/supabase-js';
import { mockDb } from './supabase.mock';

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

const USE_MOCK = !supabaseUrl || !supabaseServiceKey ||
    supabaseUrl === 'your_supabase_url' ||
    supabaseServiceKey === 'your_supabase_service_role_key';

if (USE_MOCK) {
    console.log('⚠️  Supabase not configured. Using mock database.');
}

export const supabase = USE_MOCK ? null : createClient(supabaseUrl!, supabaseServiceKey!, {
    auth: {
        autoRefreshToken: false,
        persistSession: false,
    },
});

// Export mock for use in controllers
export { mockDb };
