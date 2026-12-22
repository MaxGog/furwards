// Supabase browser client. Use only the public anon/publishable key here.
// Never put the service_role key in frontend code.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const config = window.FURWARDS_CONFIG || {};
export const isSupabaseConfigured = Boolean(config.supabaseUrl && config.supabaseAnonKey);
export const supabase = isSupabaseConfigured
  ? createClient(config.supabaseUrl, config.supabaseAnonKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    })
  : null;
