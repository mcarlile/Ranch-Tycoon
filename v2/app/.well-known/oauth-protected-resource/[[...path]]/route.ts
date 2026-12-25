import { appUrl, SUPABASE_URL } from "@/lib/supabase";
export const dynamic = "force-dynamic";
export const GET = (req: Request) => Response.json(
  { resource: `${appUrl(req)}/mcp`, authorization_servers: [`${SUPABASE_URL}/auth/v1`], bearer_methods_supported: ["header"], scopes_supported: ["email"] },
  { headers: { "Access-Control-Allow-Origin": "*" } });
