import Anthropic from "@anthropic-ai/sdk";
import { createClient } from "@supabase/supabase-js";
import { analyzeMeal } from "./core.ts";

const json = (status: number, body: unknown) => Response.json(body, { status });

/** Newer projects list their keys as JSON. Older ones have a single service role key. */
function serverKey(): string {
  const many = Deno.env.get("SUPABASE_SECRET_KEYS");
  const first = many ? JSON.parse(many).default : null;
  return first ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
}
const db = createClient(Deno.env.get("SUPABASE_URL")!, serverKey(), {
  auth: { persistSession: false, autoRefreshToken: false },
});

Deno.serve(async (req) => {
  if (req.method !== "POST") return json(405, { error: "bad_request" });
  try {
    const token = req.headers.get("Authorization")?.replace(/^Bearer /i, "") ?? "";
    const { data } = await db.auth.getUser(token);
    if (!data.user) return json(401, { error: "signed_out" });

    const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!apiKey) return json(503, { error: "not_set_up" });
    const cap = Number(Deno.env.get("DAILY_AI_CAP_USD") ?? 2);
    const { status, body } = await analyzeMeal({
      db,
      // Kept under the time limit for one function call.
      claude: new Anthropic({ apiKey, timeout: 100_000, maxRetries: 1 }),
      user: { id: data.user.id, consented: !!data.user.user_metadata?.ai_consent_at },
      capUsd: Number.isFinite(cap) ? cap : 2,
    }, await req.json().catch(() => null));
    return json(status, body);
  } catch (e) {
    console.error("analyze-meal crashed:", e instanceof Error ? e.message : e);
    return json(500, { error: "server_error" });
  }
});
