import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_KEY as string | undefined;

// The publishable key is meant to be public; row-level security protects the data.
export const supabase: SupabaseClient<any, 'king_jet', any> | null =
  url && key
    ? createClient(url, key, {
        db: { schema: 'king_jet' },
        auth: { persistSession: true, storageKey: 'king-jet-auth', autoRefreshToken: true },
      })
    : null;
