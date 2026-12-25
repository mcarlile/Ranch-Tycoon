import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/supabase";
import { decideConsent } from "../../actions";
export const metadata: Metadata = { title: "Connect an app" };
export default async function Consent({ searchParams }: { searchParams: Promise<{ authorization_id?: string }> }) {
  const id = (await searchParams).authorization_id;
  const bad = <main className="narrow"><h1>This request expired</h1><p>Start again from Claude.</p></main>;
  if (!id) return bad;
  const { db, email } = await requireUser(`/oauth/consent?authorization_id=${encodeURIComponent(id)}`);
  const { data, error } = await db.auth.oauth.getAuthorizationDetails(id);
  if (error || !data) return bad;
  if (!("authorization_id" in data)) redirect(data.redirect_url);
  const host = URL.canParse(data.redirect_uri) ? new URL(data.redirect_uri).hostname : data.redirect_uri;
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(host);
  return <main className="narrow"><h1>Let {data.client.name} use your ranches?</h1>
    <p>It will be able to see, add, change and remove ranches in {email}'s account.</p>
    <p>Access goes to <strong>{host}</strong>. The app chose its own name, so check that this address is one you expect.</p>
    {local && <p className="error">This sends access to a program on your computer. Continue only if you just started this.</p>}
    <form action={decideConsent} className="row"><input type="hidden" name="authorization_id" value={id} /><button name="decision" value="approve">Allow</button><button name="decision" value="deny" className="quiet">Don't allow</button></form></main>;
}
