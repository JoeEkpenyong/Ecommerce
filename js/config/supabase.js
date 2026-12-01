/*
 * Supabase setup.
 * Supply the project URL and anon key through the page configuration.
 * Never put a Supabase service-role key in browser code.
 */
export const SUPABASE_URL = window.SHOPCO_SUPABASE_URL || "";
export const SUPABASE_ANON_KEY = window.SHOPCO_SUPABASE_ANON_KEY || "";
export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);
export const supabase = window.supabase?.createClient && isSupabaseConfigured
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

export function requireSupabase() {
  if (!supabase) throw new Error("Supabase is not configured. Add the project URL, anon key and official browser client.");
  return supabase;
}
