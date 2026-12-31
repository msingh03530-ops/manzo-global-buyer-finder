// CEO AI Agent — executive analysis layer for Manzo Global Enterprise.
// Escalation-only: reads REAL business data from the DB (catalog, saved
// leads, order estimates, outreach queue, email tracking, replies) and
// returns an executive brief: summary, risks, and 2-3 options with
// trade-offs (HR/CFO/Manager framing). Uses an OpenAI-compatible LLM;
// key/model come from server env only (CEO_API_KEY or NVIDIA_API_KEY).
// No values are invented: when data is thin, the brief says so.

import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const DEFAULT_BASE_URL = "https://api.stepfun.ai/v1";
// Model per founder's spec: StepFun Step-5 Preview (env can override).
const DEFAULT_MODEL = "step-5-preview";
const TIMEOUT_MS = 60000;

interface Brief {
  summary: string | null;
  risks: string[];
  options: Array<{ title: string; trade_offs: string } | null>;
  hr_note: string | null;
  cfo_note: string | null;
  manager_note: string | null;
  status: "ok" | "fallback";
}

function fallbackBrief(reason: string): Brief {
  return { summary: null, risks: [], options: [null, null, null], hr_note: null, cfo_note: null, manager_note: null, status: "fallback" as const, reason };
}

function fallbackReason(reason: string): string {
  if (reason.includes("401") || reason.includes("403")) return "The CEO model rejected the credentials (auth error). Check the API key in the server environment.";
  if (reason.includes("404")) return "The configured CEO model was not found on the endpoint. Check the model id in the server environment.";
  if (reason.includes("429")) return "The CEO model is rate-limited right now. Try again shortly.";
  if (reason.includes("timeout") || reason.includes("network")) return "The CEO model request timed out or the network failed. Try again shortly.";
  if (reason.includes("no api key")) return "No CEO agent API key is configured on the server. Set CEO_API_KEY (or NVIDIA_API_KEY).";
  if (reason.includes("no model")) return "No CEO model id is configured on the server. Set CEO_MODEL (defaults to step-5-preview).";
  return "The CEO agent is temporarily unavailable. Try again later.";
}

function asStringOrNull(v: unknown, maxLen = 900): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t.slice(0, maxLen) : null;
}

function asStringList(v: unknown, max = 6): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is string => typeof x === "string")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, max);
}

function normalizeBrief(parsed: Record<string, unknown>): Brief {
  const rawOptions = Array.isArray(parsed.options) ? parsed.options : [];
  const options = rawOptions.slice(0, 3).map((o) => {
    if (typeof o !== "object" || o === null) return null;
    const obj = o as Record<string, unknown>;
    const title = asStringOrNull(obj.title, 200);
    if (!title) return null;
    return { title, trade_offs: asStringOrNull(obj.trade_offs, 600) ?? "" };
  });
  const confidence: unknown = parsed.confidence;
  void confidence;
  return {
    summary: asStringOrNull(parsed.summary),
    risks: asStringList(parsed.risks),
    options: [options[0] ?? null, options[1] ?? null, options[2] ?? null],
    hr_note: asStringOrNull(parsed.hr_note, 600),
    cfo_note: asStringOrNull(parsed.cfo_note, 600),
    manager_note: asStringOrNull(parsed.manager_note, 600),
    status: "ok",
  };
}

function parseModelJson(raw: string): Brief | null {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return normalizeBrief(JSON.parse(match[0]) as Record<string, unknown>);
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
    const input = await req.json().catch(() => ({})) as { question?: unknown };
    const question = typeof input.question === "string" ? input.question.trim().slice(0, 1000) : "";

    // Gather the real business picture (best-effort per table).
    const [
      products, categories, estimates, queue, tracking, replies, leads,
    ] = await Promise.all([
      admin.from("products").select("name, sku, price, wholesale_price, purchase_price, retail_moq, wholesale_moq, stock_quantity, status").limit(200),
      admin.from("product_categories").select("name, keywords").limit(100),
      admin.from("order_estimates").select("reference, buyer_name, tier, quantity, unit_price, line_total, status, created_at").order("created_at", { ascending: false }).limit(50),
      admin.from("outreach_queue").select("status, channel, created_at").limit(200),
      admin.from("email_tracking").select("recipient, subject, open_count, click_count, created_at").order("created_at", { ascending: false }).limit(100),
      admin.from("inbound_replies").select("lead_id, is_hot, received_at, body").order("received_at", { ascending: false }).limit(50),
      admin.from("companies").select("name, business_type, industry, city, country, contact_email").limit(500),
    ]);

    const snapshot = {
      catalog: {
        categories: (categories.data ?? []).map((c: Record<string, unknown>) => c.name),
        products: (products.data ?? []).map((p: Record<string, unknown>) => ({
          name: p.name, sku: p.sku, status: p.status,
          sell: p.price, wholesale: p.wholesale_price, cost: p.purchase_price,
          retail_moq: p.retail_moq, wholesale_moq: p.wholesale_moq, stock: p.stock_quantity,
        })),
      },
      orders: (estimates.data ?? []).map((e: Record<string, unknown>) => ({
        ref: e.reference, buyer: e.buyer_name, tier: e.tier, qty: e.quantity,
        total: e.line_total, status: e.status, date: e.created_at,
      })),
      outreach: {
        queue_statuses: (queue.data ?? []).map((q: Record<string, unknown>) => q.status),
        emails_tracked: (tracking.data ?? []).map((t: Record<string, unknown>) => ({
          recipient: t.recipient, opens: t.open_count, clicks: t.click_count,
        })),
      },
      replies: (replies.data ?? []).map((r: Record<string, unknown>) => ({
        hot: r.is_hot, at: r.received_at, excerpt: String(r.body ?? "").slice(0, 300),
      })),
      leads: (leads.data ?? []).slice(0, 200).map((l: Record<string, unknown>) => ({
        name: l.name, type: l.business_type, industry: l.industry, city: l.city, country: l.country,
        has_email: !!l.contact_email,
      })),
    };

    const prompt = `You are the CEO AI Agent for Manzo Global Enterprise — a new solo venture by Manjit Singh supplying mobile accessories and affordable consumer electronics. You activate ONLY on executive escalation: analyze the business snapshot below and produce a decision brief.

${question ? `Founder's question: ${question}` : "Founder's question: (none — give the general state of the business)"}

Business snapshot (real DB data, may be small — say so honestly if so):
${JSON.stringify(snapshot).slice(0, 60000)}

Produce an executive brief:
1. summary — 3-5 sentences: what is working, what is stalled, overall state. Be honest when data is thin (e.g. single-product catalog, no orders yet). Never invent sales, partners, or reach.
2. risks — up to 5 short bullet strings, each a concrete risk visible in the data (e.g. zero stock, all drafts pending approval, low email engagement).
3. options — 2-3 decision options, each {"title": "...", "trade_offs": "pros vs cons in 1-2 sentences"}.
4. hr_note — people/process/quality angle in 1-2 sentences (solo founder: time, focus, workload).
5. cfo_note — margin/risk angle in 1-2 sentences using ONLY the cost vs selling prices in the snapshot; if costs are missing, say so.
6. manager_note — pipeline/queue/blockers angle in 1-2 sentences, referencing actual queue/tracking counts.

Return STRICT JSON only, no markdown, exact schema:
{"summary":"string","risks":["string"],"options":[{"title":"string","trade_offs":"string"}],"hr_note":"string","cfo_note":"string","manager_note":"string"}`;

    const apiKey = Deno.env.get("CEO_API_KEY") ?? Deno.env.get("STEPFUN_API_KEY") ?? Deno.env.get("NVIDIA_API_KEY") ?? "";
    const model = (Deno.env.get("CEO_MODEL") ?? DEFAULT_MODEL).trim();
    const baseUrl = (Deno.env.get("CEO_BASE_URL") ?? Deno.env.get("NVIDIA_BASE_URL") ?? DEFAULT_BASE_URL).replace(/\/$/, "");

    if (!apiKey) return respond({ brief: fallbackBrief("no api key"), reason: fallbackReason("no api key") });
    if (!model) return respond({ brief: fallbackBrief("no model"), reason: fallbackReason("no model") });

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
          max_tokens: 1200,
        }),
        signal: controller.signal,
      });
    } catch {
      clearTimeout(timer);
      return respond({ brief: fallbackBrief("upstream timeout or network error"), reason: fallbackReason("upstream timeout or network error") });
    }
    clearTimeout(timer);

    if (!res.ok) {
      return respond({ brief: fallbackBrief(`upstream error ${res.status}`), reason: fallbackReason(`upstream error ${res.status}`) });
    }
    const body = await res.json().catch(() => null) as { choices?: Array<{ message?: { content?: string } }> } | null;
    const raw = body?.choices?.[0]?.message?.content ?? "";
    const brief = parseModelJson(raw);
    if (!brief) return respond({ brief: fallbackBrief("unparseable model output"), reason: fallbackReason("unparseable model output") });
    return respond({ brief });
  } catch (err) {
    const message = err instanceof Error ? err.message : "ceo agent failed";
    return respond({ error: message, brief: fallbackBrief(message) });
  }
});
