// AI HR — SOPs, prompt hygiene & agent coaching layer for the 7-agent
// pipeline (Nemotron 3.5 Bolt E4B on the NVIDIA free endpoint,
// OpenAI-compatible). ADVISORY ONLY: drafts SOPs/policies, lints system
// prompts for drift/leakage/tone, coaches weak agent drafts with short
// feedback + retry rules, reviews which agent fits a new task/tool, and
// prepares disclaimer/redaction-clean templates. It NEVER mutates the
// DB, never sends messages, and runs only on the founder's click.

import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const DEFAULT_BASE_URL = "https://integrate.api.nvidia.com/v1";
const DEFAULT_MODEL = "nemotron-3.5-bolt-e4b";
// Fast agentic backup slot — used only when the primary Bolt E4B call
// is rate-limited or the upstream errors out.
const DEFAULT_FALLBACK_MODEL = "nemotron-3.5-lightning-30b-a3b";
const TIMEOUT_MS = 60000;

interface HrReview {
  sop_drafts: Array<{ title: string; rules: string[] }>;
  prompt_lint: { issues: string[]; tone_note: string | null; version_note: string | null };
  agent_coaching: Array<{ agent: string; feedback: string; retry_rule: string }>;
  role_checks: Array<{ task: string; suggested_agent: string; rationale: string }>;
  templates: Array<{ name: string; body: string }>;
  hr_note: string | null;
  status: "ok" | "fallback";
}

function fallbackReview(): HrReview {
  return {
    sop_drafts: [],
    prompt_lint: { issues: [], tone_note: null, version_note: null },
    agent_coaching: [],
    role_checks: [],
    templates: [],
    hr_note: "AI HR unavailable — treat guidance as HOLD until it can review.",
    status: "fallback",
  };
}

function fallbackReason(reason: string): string {
  if (reason.includes("401") || reason.includes("403")) return "The HR model rejected the credentials (auth error). Check the API key in the server environment.";
  if (reason.includes("404")) return "The configured HR model was not found on the endpoint. Check the model id in the server environment.";
  if (reason.includes("429")) return "The HR model is rate-limited right now. Try again shortly.";  if (reason.includes("timeout") || reason.includes("network")) return "The HR request timed out or the network failed. Try again shortly.";
  if (reason.includes("no api key")) return "No HR API key is configured on the server. Set HR_API_KEY (or NVIDIA_API_KEY).";
  if (reason.includes("no model")) return "No HR model id is configured on the server. Set HR_MODEL (defaults to nemotron-3.5-bolt-e4b).";
  return "The AI HR agent is temporarily unavailable. Try again later.";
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

function asPairs(v: unknown, keys: Array<[string, number]>, max = 8): Array<Record<string, string | null>> {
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

function normalize(parsed: Record<string, unknown>): HrReview {
  const lint = (typeof parsed.prompt_lint === "object" && parsed.prompt_lint !== null ? parsed.prompt_lint : {}) as Record<string, unknown>;
  return {
    sop_drafts: asPairs(parsed.sop_drafts, [["title", 200]], 5).map((s, i) => {
      const raw = Array.isArray((parsed.sop_drafts as Array<Record<string, unknown>>)[i]?.rules) ? (parsed.sop_drafts as Array<{ rules: unknown }>)[i].rules : [];
      return { title: s.title ?? "SOP", rules: asStringList(raw, 8) };
    }),
    prompt_lint: {
      issues: asStringList(lint.issues),
      tone_note: asStringOrNull(lint.tone_note, 500),
      version_note: asStringOrNull(lint.version_note, 500),
    },
    agent_coaching: asPairs(parsed.agent_coaching, [["agent", 120], ["feedback", 400], ["retry_rule", 300]], 8)
      .map((c) => ({ agent: c.agent ?? "agent", feedback: c.feedback ?? "", retry_rule: c.retry_rule ?? "" })),
    role_checks: asPairs(parsed.role_checks, [["task", 300], ["suggested_agent", 120], ["rationale", 300]], 8)
      .map((r) => ({ task: r.task ?? "", suggested_agent: r.suggested_agent ?? "", rationale: r.rationale ?? "" })),
    templates: asPairs(parsed.templates, [["name", 150], ["body", 800]], 5)
      .map((t) => ({ name: t.name ?? "template", body: t.body ?? "" })),
    hr_note: asStringOrNull(parsed.hr_note, 800),
    status: "ok",
  };
}

function parseModelJson(raw: string): HrReview | null {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return normalize(JSON.parse(match[0]) as Record<string, unknown>);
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
    const input = await req.json().catch(() => ({})) as { focus?: unknown; prompt_text?: unknown; draft?: unknown };
    const focus = typeof input.focus === "string" ? input.focus.trim().slice(0, 1000) : "";
    const promptText = typeof input.prompt_text === "string" ? input.prompt_text.slice(0, 8000) : "";
    const draft = typeof input.draft === "string" ? input.draft.slice(0, 4000) : "";

    // Light pipeline context so coaching/role checks are grounded in reality.
    const [queue, tracking, replies] = await Promise.all([
      admin.from("outreach_queue").select("status, channel, created_at").limit(100),
      admin.from("email_tracking").select("recipient, open_count, click_count, created_at").limit(100),
      admin.from("inbound_replies").select("is_hot, received_at").limit(50),
    ]);

    const snapshot = {
      agents: ["Lead Finder", "Vision", "Pitch/Catalog", "Outreach", "Tracking", "Triage", "Finance (CFO/CEO)", "Manager"],
      queue_statuses: (queue.data ?? []).map((q: Record<string, unknown>) => q.status),
      emails_with_opens: (tracking.data ?? []).filter((t: Record<string, unknown>) => Number(t.open_count ?? 0) > 0).length,
      emails_tracked: (tracking.data ?? []).length,
      replies_hot: (replies.data ?? []).filter((r: Record<string, unknown>) => r.is_hot).length,
      replies_total: (replies.data ?? []).length,
    };

    const prompt = `You are the AI HR agent for Manzo Global Enterprise (solo founder Manjit Singh; mobile accessories & affordable consumer electronics). You keep a 7-agent B2B lead-gen pipeline disciplined. You are ADVISORY ONLY: you draft, lint, coach and review — you never mutate data, never send messages. Ground everything in the snapshot; never invent volumes.

Focus for this review: ${focus || "(general pipeline hygiene review)"}

Pipeline snapshot:
${JSON.stringify(snapshot).slice(0, 20000)}

${promptText ? `System prompt / rubric to lint:\n"""\n${promptText}\n"""` : "No prompt supplied for linting."}

${draft ? `Agent draft to coach:\n"""\n${draft}\n"""` : "No agent draft supplied for coaching."}

Produce:
1. sop_drafts — up to 3 SOPs the pipeline needs right now (rules, outreach boundaries, escalation guidelines). Each: {"title":"...","rules":["short rule","..."]}. Rules must respect: honest positioning only (new venture, never "international/established/partners"), CTA = simple email reply (never calls), MOQ ₹2,500 bulk framing, "Order Estimate" terminology (never "Kachha Bill"), currency/FX mismatches go to HOLD, no payment/refund/CRM mutations by any agent.
2. prompt_lint — check the supplied prompt (if any) for drift, tone problems, leakage of internal terms (e.g. purchase price, "Kachha Bill"), or missing guardrails: {"issues":["..."],"tone_note":"...","version_note":"what to bump/change in the next version"}. Empty issues if no prompt supplied.
3. agent_coaching — if a draft is supplied, give short concrete feedback + a retry rule: {"agent":"which pipeline agent produced it","feedback":"...","retry_rule":"one measurable rule for the retry"}. Empty if no draft.
4. role_checks — up to 4 candidate new tasks/tools and which existing agent fits them: {"task":"...","suggested_agent":"...","rationale":"..."}.
5. templates — up to 3 clean message templates with disclaimers/redaction hygiene built in: {"name":"...","body":"..."} (buyer-safe, honest, email-reply CTA).
6. hr_note — 2-3 honest sentences on pipeline discipline.

Return STRICT JSON only, no markdown, exact schema:
{"sop_drafts":[{"title":"string","rules":["string"]}],"prompt_lint":{"issues":["string"],"tone_note":"string|null","version_note":"string|null"},"agent_coaching":[{"agent":"string","feedback":"string","retry_rule":"string"}],"role_checks":[{"task":"string","suggested_agent":"string","rationale":"string"}],"templates":[{"name":"string","body":"string"}],"hr_note":"string"}`;

    const apiKey = Deno.env.get("HR_API_KEY") ?? Deno.env.get("NVIDIA_API_KEY") ?? "";
    const model = (Deno.env.get("HR_MODEL") ?? DEFAULT_MODEL).trim();
    const fallbackModel = (Deno.env.get("HR_FALLBACK_MODEL") ?? DEFAULT_FALLBACK_MODEL).trim();
    const baseUrl = (Deno.env.get("HR_BASE_URL") ?? Deno.env.get("NVIDIA_BASE_URL") ?? DEFAULT_BASE_URL).replace(/\/$/, "");

    if (!apiKey) return respond({ review: fallbackReview(), reason: fallbackReason("no api key") });
    if (!model) return respond({ review: fallbackReview(), reason: fallbackReason("no model") });

    const callChat = async (modelId: string): Promise<Response> => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
      try {
        return await fetch(`${baseUrl}/chat/completions`, {
          method: "POST",
          headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: modelId,
            messages: [{ role: "user", content: prompt }],
            temperature: 0.2,
            max_tokens: 1600,
          }),
          signal: controller.signal,
        });
      } finally {
        clearTimeout(timer);
      };
    };

    let res: Response;
    try {
      res = await callChat(model);
      // Rate-limited or upstream failure? Retry once on the backup slot model.
      if (!res.ok && fallbackModel && fallbackModel !== model) {
        res = await callChat(fallbackModel);
      }
    } catch {
      try {
        if (!fallbackModel || fallbackModel === model) throw new Error("no fallback");
        res = await callChat(fallbackModel);
      } catch {
        return respond({ review: fallbackReview(), reason: fallbackReason("upstream timeout or network error") });
      }
    }
    if (!res.ok) {
      return respond({ review: fallbackReview(), reason: fallbackReason(`upstream error ${res.status}`) });
    }
    const body = await res.json().catch(() => null) as { choices?: Array<{ message?: { content?: string } }> } | null;
    const raw = body?.choices?.[0]?.message?.content ?? "";
    const review = parseModelJson(raw);
    if (!review) return respond({ review: fallbackReview(), reason: fallbackReason("unparseable model output") });
    return respond({ review });
  } catch (err) {
    const message = err instanceof Error ? err.message : "ai hr failed";
    return respond({ error: message, review: fallbackReview() });
  }
});
