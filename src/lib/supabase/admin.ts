import "server-only"
import { createClient as createSupabaseClient } from "@supabase/supabase-js"
import { getPublicEnv } from "@/lib/env"

/**
 * Client dengan service role key. Melewati RLS, jadi hanya dipakai di server
 * dan hanya setelah memastikan pemanggilnya admin.
 * Mengembalikan null bila SUPABASE_SERVICE_ROLE_KEY tidak diisi (fitur opsional).
 */
export function createAdminClient() {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!serviceKey) return null
  const { supabaseUrl } = getPublicEnv()
  return createSupabaseClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  })
}
