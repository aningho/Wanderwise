import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Service-role Supabase client. Server only.
 *
 * The llm_usage and llm_cache tables are shared across every instance and every
 * user, so they are NOT governed by the user-facing RLS policies that protect
 * `trips`. They carry no user data at all and are reachable only with the
 * service role key. Never import this module from a Client Component.
 */
export function serviceClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!url || !key) return null;

  const globalStore = globalThis as typeof globalThis & {
    __wanderwiseServiceClient?: SupabaseClient;
  };

  if (!globalStore.__wanderwiseServiceClient) {
    globalStore.__wanderwiseServiceClient = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return globalStore.__wanderwiseServiceClient;
}

export function hasServiceRoleKey(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
  );
}
