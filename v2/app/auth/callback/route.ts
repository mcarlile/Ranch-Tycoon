import { redirect } from "next/navigation";
import { safeNext, userDb } from "@/lib/supabase";
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, code = q.get("code"), next = safeNext(q.get("next"));
  const failed = !code || (await (await userDb()).auth.exchangeCodeForSession(code)).error;
  // The link was opened in a different browser: the address is confirmed, but they still need to log in.
  redirect(failed ? `/login?confirmed=1&next=${encodeURIComponent(next)}` : next);
}
