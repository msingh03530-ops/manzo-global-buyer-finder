// AI Manager — queue & execution orchestration layer for the 7-agent B2B
// pipeline (MiniMax MiniMax-M3.1-Flash, OpenAI-compatible endpoint).
// ADVISORY ONLY: it orders tasks, sets priorities, re-routes stuck jobs
// on paper, plans retries/backoff for 429/timeout, drafts tool-call
// steps and small code patches for review, and escalates visual/high
// context to the CFO gatekeeper or CEO agent. It NEVER mutates the DB,
// sends emails, or executes payments — the founder reviews and acts.
// Runs only when the founder clicks, never in daily chat/retries.

import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const DEFAULT_BASE_URL = "https://api.minimax.io/v1";
const DEFAULT_MODEL = "MiniMax-M3.1-Flash";
const TIMEOUT_MS = 60000;

interface ManagerPlan {
  ordered_tasks: Array<{ agent: string; action: string; priority: string; why: string }>;
  stuck_jobs: Array<{ job: string; issue: string; reroute: string }>;
  rate_limit_plan: { backoff: string | null; fallback_pool: string | null };
  tool_steps: string[];
  ui_ops: string[];
  patch_suggestions: Array<{ target: string; patch: string }>;
  escalations: Array<{ to: string; what: string }>;
  manager_note: string | null;
  status: "ok" | "fallback";
}

function fallbackPlan(): ManagerPlan {
  return {
    ordered_tasks: [],
    stuck_jobs: [],
    rate_limit_plan: { backoff: null, fallback_pool: null },
    tool_steps: [],
    ui_ops: [],
    patch_suggestions: [],
    escalations: [],
    manager_note: "Manager unavailable — treat the pipeline as HOLD until it can review.",
    status: "fallback",
  };
}

function fallbackReason(reason: string): string {
  if (reason.includes("401") || reason.includes("403")) return "The Manager model rejected the credentials (auth error). Check the API key in the server environment.";
  if (reason.includes("404")) return "The configured Manager model was not found on the endpoint. Check the model id in the server environment.";
  if (reason.includes("429")) return "The Manager model is rate-limited right now. Try again shortly.";
  if (reason.includes("timeout") || reason.includes("network")) return "The Manager request timed out or the network failed. Try again shortly.";
  if (reason.includes("no api key")) return "No Manager API key is configured on the server. Set MANAGER_API_KEY (or MINIMAX_API_KEY).";
  if (reason.includes("no model")) return "No Manager model id is configured on the server. Set MANAGER_MODEL (defaults to MiniMax-M3.1-Flash).";
  return "The AI Manager is temporarily unavailable. Try again later.";
}

function asStringOrNull(v: unknown, maxLen = 900): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t.slice(0, maxLen) : null;
}

function asStringList(v: unknown, max = 10): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is string => typeof x === "string").map((s) => s.trim()).filter(Boolean).slice(0, max);
}

function asObjects(v: unknown, keys: Array<[string, number]>, max = 8): Array<Record<string, string | null>> {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null)
    .map((o) => {
      const out: Record<string, string | null> = {};
      for (const [k, len] of keys) out[k] = asStringOrNull(o[k], len);
      return out;
    })
    .slice(0, max);
}

function normalizePlan(parsed: Record<string, unknown>): ManagerPlan {
  const rate = (typeof parsed.rate_limit_plan === "object" && parsed.rate_limit_plan !== null ? parsed.rate_limit_plan : {}) as Record<string, unknown>;
  return {
    ordered_tasks: asObjects(parsed.ordered_tasks, [["agent", 80], ["action", 300], ["priority", 30], ["why", 300]], 10),
    stuck_jobs: asObjects(parsed.stuck_jobs, [["job", 200], ["issue", 300], ["reroute", 300]], 8),
    rate_limit_plan: {
      backoff: asStringOrNull(rate.backoff, 400),
      fallback_pool: asStringOrNull(rate.fallback_pool, 400),
    },
    tool_steps: asStringList(parsed.tool_steps),
    ui_ops: asStringList(parsed.ui_ops),
    patch_suggestions: asObjects(parsed.patch_suggestions, [["target", 200], ["patch", 600]], 5),
    escalations: asObjects(parsed.escalations, [["to", 40], ["what", 400]], 6),
    manager_note: asStringOrNull(parsed.manager_note, 800),
    status: "ok",
  };
}

function parseModelJson(raw: string): ManagerPlan | null {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return normalizePlan(JSON.parse(match[0]) as Record<string, unknown>);
  } catch {
    return null;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });
  const respond = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  try {
    if (req.method !== "POST") return respond({ error: "Use POST" }, 405);

    const admin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );
    const input = await req.json().catch(() => ({})) as { goal?: unknown };
    const goal = typeof input.goal === "string" ? input.goal.trim().slice(0, 1000) : "";

    // Real pipeline state for orchestration (best-effort per table).
    const [queue, tracking, replies, estimates, products, signals] = await Promise.all([
      admin.from("outreach_queue").select("id, status, channel, created_at").order("created_at", { ascending: false }).limit(200),
      admin.from("email_tracking").select("recipient, subject, open_count, click_count, open_count, last_event_at, created_at").order("created_at", { ascending: false }).limit(100),
      admin.from("inbound_replies").select("lead_id, is_hot, received_at").order("received_at", { ascending: false }).limit(50),
      admin.from("order_estimates").select("reference, buyer_name, tier, line_total, status, created_at").order("created_at", { ascending: false }).limit(50),
      admin.from("products").select("name, sku, status, stock_quantity, price, wholesale_price").limit(200),
      admin.from("lead_signals").select("lead_id, signal_type, created_at").order("created_at", { ascending: false }).limit(100),
    ]);

    const snapshot = {
      agents: [
        "1 Lead Finder (live-search)", "2 Vision (vision-extract)", "3 Pitch/Catalog (pitch builder)",
        "4 Outreach (send-outreach)", "5 Tracking (track-email)", "6 Triage (ai-triage / replies)", "7 Finance (CFO gatekeeper / CEO agent)",
      ],
      outreach_queue: (queue.data ?? []).map((q: Record<string, unknown>) => ({ status: q.status, channel: q.channel, at: q.created_at })),
      email_tracking: (tracking.data ?? []).map((t: Record<string, unknown>) => ({ subject: t.subject, opens: t.open_count, clicks: t.click_count, last_event: t.last_event_at })),
      hot_replies: (replies.data ?? []).filter((r: Record<string, unknown>) => r.is_hot).length,
      total_replies: (replies.data ?? []).length,
      orders: (estimates.data ?? []).map((e: Record<string, unknown>) => ({ ref: e.reference, buyer: e.buyer_name, total: e.line_total, status: e.status })),
      products: (products.data ?? []).map((p: Record<string, unknown>) => ({ name: p.name, status: p.status, stock: p.stock_quantity })),
      recent_signals: (signals.data ?? []).slice(0, 30).map((s: Record<string, unknown>) => s.signal_type),
    };

    const prompt = `You are the AI Manager for Manzo Global Enterprise (solo founder Manjit Singh; mobile accessories & affordable consumer electronics). You orchestrate a 7-agent B2B lead-generation pipeline. You are ADVISORY AND ORCHESTRATION ONLY: you never mutate the database, never send emails, never execute payments. You produce an ordered, prioritized execution plan the founder reviews and approves.

Founder's goal for this run: ${goal || "(none — orchestrate the pipeline generally)"}

Live pipeline snapshot (real DB data, may be small — say so honestly):
${JSON.stringify(snapshot).slice(0, 60000)}

Produce the plan:
1. ordered_tasks — order the 7 agents' next concrete actions. Each: {"agent":"...","action":"exact next step","priority":"HIGH|MEDIUM|LOW","why":"1 sentence grounded in the snapshot"}. Skip agents with nothing to do and say why in why.
2. stuck_jobs — pending/stale outreach queue items, cold tracked emails (0 opens/clicks after days), drafted products never published. Each: {"job":"...","issue":"...","reroute":"what to do instead (re-route, re-draft, re-target)"}.
3. rate_limit_plan — {"backoff":"exponential backoff policy for 429/timeout (e.g. base seconds, max attempts, jitter)","fallback_pool":"ordered fallbacks: Bolt E4B, Decision 8B, then external backup providers"}.
4. tool_steps — ordered tool/workflow glue steps (CRM read, enrichment trigger, queue update, status log) as short imperatives. Read-only steps only.
5. ui_ops — only when a headless/API step is genuinely insufficient: form checks, portal navigation, verification steps a human should do in a controlled sandbox. Short checklist items; omit if none.
6. patch_suggestions — small code/parser/schema-validator fixes the pipeline needs, each {"target":"file or script","patch":"what to change"} — drafts only, the founder reviews.
7. escalations — when to hand off to the CFO (Nemotron) or CEO (StepFun) agent, each {"to":"CEO|CFO","what":"trigger condition seen in the data"}.
8. manager_note — 2-3 honest sentences on pipeline health; never invent volumes or results.

Return STRICT JSON only, no markdown, exact schema:
{"ordered_tasks":[{"agent":"string","action":"string","priority":"HIGH|MEDIUM|LOW","why":"string"}],"stuck_jobs":[{"job":"string","issue":"string","reroute":"string"}],"rate_limit_plan":{"backoff":"string","fallback_pool":"string"},"tool_steps":["string"],"ui_ops":["string"],"patch_suggestions":[{"target":"string","patch":"string"}],"escalations":[{"to":"CEO|CFO","what":"string"}],"manager_note":"string"}`;

    const apiKey = Deno.env.get("MANAGER_API_KEY") ?? Deno.env.get("MINIMAX_API_KEY") ?? Deno.env.get("STEPFUN_API_KEY") ?? Deno.env.get("NVIDIA_API_KEY") ?? "";
    const model = (Deno.env.get("MANAGER_MODEL") ?? DEFAULT_MODEL).trim();
    const baseUrl = (Deno.env.get("MANAGER_BASE_URL") ?? Deno.env.get("MINIMAX_BASE_URL") ?? DEFAULT_BASE_URL).replace(/\/$/, "");

    if (!apiKey) return respond({ plan: fallbackPlan(), reason: fallbackReason("no api key") });
    if (!model) return respond({ plan: fallbackPlan(), reason: fallbackReason("no model") });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content: prompt }],
          temperature: 0.2,
          max_tokens: 1600,
        }),
        signal: controller.signal,
      });
    } catch {
      clearTimeout(timer);
      return respond({ plan: fallbackPlan(), reason: fallbackReason("upstream timeout or network error") });
    }
    clearTimeout(timer);

    if (!res.ok) {
      return respond({ plan: fallbackPlan(), reason: fallbackReason(`upstream error ${res.status}`) });
    }
    const body = await res.json().catch(() => null) as { choices?: Array<{ message?: { content?: string } }> } | null;
    const raw = body?.choices?.[0]?.message?.content ?? "";
    const plan = parseModelJson(raw);
    if (!plan) return respond({ plan: fallbackPlan(), reason: fallbackReason("unparseable model output") });
    return respond({ plan });
  } catch (err) {
    const message = err instanceof Error ? err.message : "ai manager failed";
    return respond({ error: message, plan: fallbackPlan() });
  }
});
