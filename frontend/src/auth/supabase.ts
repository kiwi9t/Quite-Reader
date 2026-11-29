import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Supabase Auth client for sign-in only. The app's data still goes through
// the backend API; the browser never reads the database directly.
// 只用于登录。数据仍然走后端 API，浏览器不直接读数据库。
const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabase: SupabaseClient | null =
  SUPABASE_URL && SUPABASE_ANON_KEY
    ? createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      })
    : null;

export const isAuthAvailable = supabase !== null;

/** Current access token, refreshed by supabase-js when it is about to expire. */
export async function getAccessToken(): Promise<string | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session?.access_token ?? null;
}

function redirectTo(): string {
  return `${window.location.origin}${window.location.pathname}`;
}

export async function signInWithEmail(email: string): Promise<void> {
  if (!supabase) throw new Error("Sign-in is not configured.");
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: redirectTo() },
  });
  if (error) throw error;
}

export async function signInWithGoogle(): Promise<void> {
  if (!supabase) throw new Error("Sign-in is not configured.");
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: redirectTo() },
  });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  if (!supabase) return;
  await supabase.auth.signOut();
}
