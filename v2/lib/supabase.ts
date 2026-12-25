import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
export const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;
export const appUrl = (req?: Request) => process.env.APP_URL?.replace(/\/$/, "") || (req ? new URL(req.url).origin : "");

/** The signed-in person's client. Row level security limits it to their own data. */
export async function userDb() {
  const jar = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (all) => { try { all.forEach(({ name, value, options }) => jar.set(name, value, options)); } catch { /* pages cannot set cookies; proxy.ts refreshes them */ } },
    },
  });
}
export async function requireUser(next = "/") {
  const db = await userDb();
  const { data } = await db.auth.getClaims();
  if (!data?.claims) redirect(`/login?next=${encodeURIComponent(next)}`);
  return { db, email: String(data.claims.email ?? "") };
}
/** A client with no cookies: for the Gmail script, or acting with the token Claude sent. */
export const tokenDb = (token?: string) =>
  createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { persistSession: false, autoRefreshToken: false }, ...(token ? { global: { headers: { Authorization: `Bearer ${token}` } } } : {}) });

export const safeNext = (v: unknown) => (typeof v === "string" && /^\/(?![/\\])[^\\\s]*$/.test(v) ? v : "/");
