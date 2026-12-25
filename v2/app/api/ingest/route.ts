import { toEvents } from "@/lib/ingest";
import { tokenDb } from "@/lib/supabase";
export async function POST(req: Request) {
  const key = req.headers.get("authorization")?.match(/^Bearer ([\da-f]{64})$/)?.[1];
  if (!key) return Response.json({ error: "Missing or malformed key" }, { status: 401 });
  const emails = (await req.json().catch(() => null))?.emails;
  if (!Array.isArray(emails) || emails.length > 25 || !emails.every((m) => ["id", "from", "subject", "date", "html"].every((k) => typeof m?.[k] === "string") && !Number.isNaN(Date.parse(m.date))))
    return Response.json({ error: "Send up to 25 emails" }, { status: 400 });
  const events = toEvents(emails);
  const { error } = await tokenDb().rpc("ingest_events", { p_token: key, p_events: events }); // an empty batch still records the check
  if (error?.code === "28000") return Response.json({ error: "Wrong key" }, { status: 401 });
  if (error) { console.error("ingest", error.code, error.message); return Response.json({ error: "Could not save" }, { status: 500 }); }
  return Response.json({ emails: emails.length, listings: events.length });
}
