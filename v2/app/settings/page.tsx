import type { Metadata } from "next";
import { appUrl, requireUser } from "@/lib/supabase";
import { EmailKey } from "../forms";
import { Shell } from "../shell";
export const metadata: Metadata = { title: "Settings" };
export default async function Settings() {
  const { db, email } = await requireUser("/settings");
  const { data } = await db.from("ingest_tokens").select("last_seen_at").maybeSingle();
  return <Shell><h1>Settings</h1><p>Signed in as {email}</p>
    <h2>Land.com emails</h2>
    <p>{!data ? "Not connected. Create a key, then paste it into the Gmail script." : data.last_seen_at ? `Last check: ${new Date(data.last_seen_at).toLocaleString("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Los_Angeles" })} Pacific` : "Key created. Waiting for the Gmail script to run."}</p>
    <EmailKey has={!!data} />
    <h2>Claude</h2><p>Add this address as a custom connector in Claude, then log in here when it asks.</p><code className="key">{appUrl()}/mcp</code>
  </Shell>;
}
