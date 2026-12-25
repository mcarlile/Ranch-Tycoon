import { handleMcp } from "@/lib/mcp";
import { appUrl, tokenDb } from "@/lib/supabase";
export async function POST(req: Request) {
  const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  const denied = () => Response.json({ error: "unauthorized" }, { status: 401, headers: { "WWW-Authenticate": `Bearer resource_metadata="${appUrl(req)}/.well-known/oauth-protected-resource/mcp"` } });
  if (!token) return denied();
  const { data, error } = await tokenDb().auth.getClaims(token).catch(() => ({ data: null, error: true }));
  if (error || data?.claims.role !== "authenticated") return denied();
  const body = await req.text();
  if (body.length > 4_000_000) return Response.json({ error: "too large" }, { status: 413 });
  let msg; try { msg = JSON.parse(body); } catch { return Response.json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } }, { status: 400 }); }
  const reply = await handleMcp(tokenDb(token), msg);
  return reply ? Response.json(reply) : new Response(null, { status: 202 });
}
const no = () => new Response(null, { status: 405, headers: { Allow: "POST" } });
export { no as GET, no as DELETE };
