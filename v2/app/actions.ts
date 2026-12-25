"use server";
import { randomBytes, createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { cleanRanch, InputError } from "@/lib/ranch";
import { appUrl, requireUser, safeNext, userDb } from "@/lib/supabase";

export type State = { error?: string; message?: string; token?: string } | null;
const text = (f: FormData, k: string) => String(f.get(k) ?? "");

export async function signIn(_: State, f: FormData): Promise<State> {
  const db = await userDb();
  const { error } = await db.auth.signInWithPassword({ email: text(f, "email").trim(), password: text(f, "password") });
  if (error) return { error: error.code === "email_not_confirmed" ? "Confirm your email first. Check your inbox for the link." : error.status === 429 ? "Too many tries. Wait a few minutes." : "That email and password don't match." };
  redirect(safeNext(f.get("next")));
}
export async function signUp(_: State, f: FormData): Promise<State> {
  const password = text(f, "password");
  if (password.length < 12) return { error: "Use a password of at least 12 characters." };
  const db = await userDb();
  const next = safeNext(f.get("next"));
  const { data, error } = await db.auth.signUp({ email: text(f, "email").trim(), password, options: { emailRedirectTo: `${appUrl()}/auth/callback?next=${encodeURIComponent(next)}` } });
  if (error) return { error: error.code === "signup_disabled" ? "New accounts are turned off." : error.message };
  if (data.session) redirect(next);
  return { message: "Check your email for a link to confirm your account." };
}
export async function signOut() { await (await userDb()).auth.signOut({ scope: "local" }); redirect("/login"); }

export async function saveRanch(_: State, f: FormData): Promise<State> {
  const { db } = await requireUser();
  const id = text(f, "id") || null;
  let to: string;
  try {
    const { id: _id, ...raw } = Object.fromEntries([...f].filter(([k]) => !k.startsWith("$")));
    const { data, error } = await db.rpc("save_ranch", { p_id: id, p: cleanRanch(raw, !id), p_source: "form" });
    if (error) { console.error("save_ranch", error.code); return { error: error.code === "23505" ? "Another ranch already uses that listing." : "Couldn't save. Try again." }; }
    if (!data) return { error: "That ranch no longer exists." };
    to = `/ranches/${data.id}${data.existed ? "?already=1" : ""}`;
  } catch (e) {
    if (e instanceof InputError) return { error: e.message };
    throw e;
  }
  revalidatePath("/", "layout");
  redirect(to);
}
export async function removeRanch(f: FormData) {
  const { db } = await requireUser();
  const { error } = await db.rpc("delete_ranch", { p_id: text(f, "id") });
  if (error) throw new Error("Couldn't remove the ranch.");
  revalidatePath("/", "layout"); redirect("/");
}
export async function newEmailKey(_: State): Promise<State> {
  const { db } = await requireUser("/settings");
  const { data } = await db.auth.getClaims();
  const token = randomBytes(32).toString("hex");
  const { error } = await db.from("ingest_tokens").upsert({ user_id: data!.claims.sub, token_hash: createHash("sha256").update(token).digest("hex"), last_seen_at: null });
  return error ? { error: "Couldn't make a key. Try again." } : { token };
}
export async function decideConsent(f: FormData) {
  const id = text(f, "authorization_id");
  const { db } = await requireUser(`/oauth/consent?authorization_id=${encodeURIComponent(id)}`);
  const { data, error } = f.get("decision") === "approve" ? await db.auth.oauth.approveAuthorization(id, { skipBrowserRedirect: true }) : await db.auth.oauth.denyAuthorization(id, { skipBrowserRedirect: true });
  if (error || !data) throw new Error("This request expired. Start again from Claude.");
  redirect(data.redirect_url);
}
