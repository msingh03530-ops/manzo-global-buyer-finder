// AI CFO / Risk Gatekeeper — advisory & gating layer ONLY.
// Reads supplier invoices, tax/GST bills, payment screenshots, packing
// slips and catalog/product screenshots (images) plus optional text, and
// cross-checks them against the real catalog (prices, MOQ) from the DB.
// Verdict is one of: CLEAR | HOLD | ESCALATE_TO_FOUNDER.
// STRICT GUARDRAILS: advisory/gating only — never a payment, refund or
// CRM mutation; not called automatically in normal chat/retries.
// Model: nemotron-3.5-super-vl-120b-a12b (NVIDIA free endpoint),
// overridable via CFO_MODEL / CFO_BASE_URL / CFO_API_KEY. Keys come
// from server env only. No values are invented; unclear inputs → HOLD.

import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const DEFAULT_BASE_URL = "https://integrate.api.nvidia.com/v1";
const DEFAULT_MODEL = "nemotron-3.5-super-vl-120b-a12b";
const TIMEOUT_MS = 60000;
const MAX_IMAGES = 4;

interface GateResult {
  verdict: "CLEAR" | "HOLD" | "ESCALATE_TO_FOUNDER";
  risk_score: number | null;
  amounts_found: Array<{ label: string; amount: string | null; currency: string | null }>;
  totals: string | null;
  dates: string[];
  mismatches: string[];
  hidden_charges: string[];
  quote_vs_spec: string | null;
  margin_note: string | null;
  gate_note: string | null;
  status: "ok" | "fallback";
}

function fallback(): GateResult {
  return {
    verdict: "HOLD",
    risk_score: null,
    amounts_found: [],
    totals: null,
    dates: [],
    mismatches: [],
    hidden_charges: [],
    quote_vs_spec: null,
    margin_note: null,
    gate_note: "Gatekeeper unavailable — treat as HOLD until it can review.",
    status: "fallback",
  };
}

function fallbackReason(reason: string): string {
  if (reason.includes("401") || reason.includes("403")) return "The gatekeeper model rejected the credentials (auth error). Check the API key in the server environment.";
  if (reason.includes("404")) return "The configured gatekeeper model was not found on the endpoint. Check the model id in the server environment.";
  if (reason.includes("429")) return "The gatekeeper model is rate-limited right now. Try again shortly.";
  if (reason.includes("timeout") || reason.includes("network")) return "The gatekeeper request timed out or the network failed. Try again shortly.";
  if (reason.includes("no api key")) return "No gatekeeper API key is configured on the server. Set CFO_API_KEY (or NVIDIA_API_KEY).";
  if (reason.includes("no model")) return "No gatekeeper model id is configured on the server. Set CFO_MODEL (defaults to nemotron-3.5-super-vl-120b-a12b).";
  return "The gatekeeper is temporarily unavailable. Everything stays on HOLD until it can review — try again later.";
}

const VERDICTS = new Set(["CLEAR", "HOLD", "ESCALATE_TO_FOUNDER"]);

function asStringOrNull(v: unknown, maxLen = 900): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t.slice(0, maxLen) : null;
}

function asStringList(v: unknown, max = 8): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is string => typeof x === "string").map((s) => s.trim()).filter(Boolean).slice(0, max);
}

function asAmounts(v: unknown): Array<{ label: string; amount: string | null; currency: string | null }> {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null)
    .map((o) => ({
      label: asStringOrNull(o.label, 120) ?? "amount",
      amount: asStringOrNull(o.amount, 40),
      currency: asStringOrNull(o.currency, 8),
    }))
    .slice(0, 12);
}

function normalize(parsed: Record<string, unknown>): GateResult {
  const risk = Number(parsed.risk_score);
  const verdict = asStringOrNull(parsed.verdict, 30) ?? "HOLD";
  return {
    verdict: VERDICTS.has(verdict.toUpperCase()) ? (verdict.toUpperCase() as GateResult["verdict"]) : "HOLD",
    risk_score: Number.isFinite(risk) ? Math.min(100, Math.max(0, risk)) : null,
    amounts_found: asAmounts(parsed.amounts_found),
    totals: asStringOrNull(parsed.totals, 300),
    dates: asStringList(parsed.dates, 6),
    mismatches: asStringList(parsed.mismatches),
    hidden_charges: asStringList(parsed.hidden_charges),
    quote_vs_spec: asStringOrNull(parsed.quote_vs_spec, 600),
    margin_note: asStringOrNull(parsed.margin_note, 600),
    gate_note: asStringOrNull(parsed.gate_note, 600),
    status: "ok",
  };
}

function parseModelJson(raw: string): GateResult | null {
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
    const input = await req.json().catch(() => ({})) as { images?: unknown; text?: unknown; question?: unknown };
    const images = Array.isArray(input.images)
      ? input.images.filter((x): x is string => typeof x === "string" && x.trim().length > 0).slice(0, MAX_IMAGES)
      : [];
    const text = typeof input.text === "string" ? input.text.slice(0, 8000) : "";
    const question = typeof input.question === "string" ? input.question.trim().slice(0, 1000) : "";

    if (images.length === 0 && !text.trim()) {
      return respond({ error: "Provide at least one invoice/receipt image or some text to audit" }, 400);
    }

    // Real catalog facts for quote-vs-spec cross-check (buyer-safe fields
    // plus internal cost for margin math — this never leaves the server).
    const { data: products } = await admin
      .from("products")
      .select("name, sku, price, wholesale_price, purchase_price, retail_moq, wholesale_moq, currency")
      .limit(100);

    const catalog = (products ?? []).map((p: Record<string, unknown>) => ({
      name: p.name, sku: p.sku, currency: p.currency,
      sell: p.price, wholesale: p.wholesale_price, cost: p.purchase_price,
      retail_moq: p.retail_moq, wholesale_moq: p.wholesale_moq,
    }));

    const prompt = `You are the AI CFO / Risk Gatekeeper for Manzo Global Enterprise (solo founder Manjit Singh; mobile accessories & affordable consumer electronics). You are ADVISORY AND GATING ONLY: you never approve payments, never issue refunds, never mutate records. Your job is to audit the supplied documents/text and return a gate decision.

Founder's question: ${question || "(none — audit generally)"}

Our real catalog facts (for cross-check; costs are internal):
${JSON.stringify(catalog).slice(0, 20000)}

Audit steps, in order:
1. Read every image (supplier invoice, tax/GST bill, payment screenshot, packing slip, catalog/product screenshot, chart) and the text. Extract amounts, totals, dates, vendor names, GST/tax lines, quantities, MOQ and terms exactly as printed — never guess illegible values.
2. Compare against the catalog facts: prices (single/wholesale), MOQ, currency. Flag mismatches, hidden charges (fees not itemized), unit/currency mix-ups, date anomalies, and any total that does not equal line items + tax. CURRENCY RULE: if the document's currency differs from the catalog currency, or no FX rate is available, you MUST NOT silently convert or guess margins — flag it as a currency mismatch and the verdict must be at least HOLD.
3. Compute a margin/constraint view: selling price vs quoted cost, plus visible shipping/duties/buffers/refund risk if shown. If costs are missing, say so.
4. Decide the gate verdict:
   - CLEAR — amounts match, terms sane, margin positive or acceptable.
   - HOLD — discrepancies, hidden charges, unit/currency mismatch, negative/unclear margin, or illegible critical fields.
   - ESCALATE_TO_FOUNDER — borderline/high-value deals, fraud-looking patterns, or anything needing the founder's judgment.

Return STRICT JSON only, no markdown, exact schema:
{"verdict":"CLEAR|HOLD|ESCALATE_TO_FOUNDER","risk_score":0-100,"amounts_found":[{"label":"string","amount":"string|null","currency":"string|null"}],"totals":"string|null","dates":["string"],"mismatches":["string"],"hidden_charges":["string"],"quote_vs_spec":"string|null","margin_note":"string|null","gate_note":"string"}`;

    const content: Array<Record<string, unknown>> = [{ type: "text", text: prompt }];
    if (text.trim()) content.push({ type: "text", text: `Documents text / context:\n${text.trim()}` });
    for (const url of images) content.push({ type: "image_url", image_url: { url } });

    const apiKey = Deno.env.get("CFO_API_KEY") ?? Deno.env.get("NVIDIA_API_KEY") ?? "";
    const model = (Deno.env.get("CFO_MODEL") ?? DEFAULT_MODEL).trim();
    const baseUrl = (Deno.env.get("CFO_BASE_URL") ?? Deno.env.get("NVIDIA_BASE_URL") ?? DEFAULT_BASE_URL).replace(/\/$/, "");

    if (!apiKey) return respond({ result: fallback("no api key"), reason: fallbackReason("no api key") });
    if (!model) return respond({ result: fallback("no model"), reason: fallbackReason("no model") });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          model,
          messages: [{ role: "user", content }],
          temperature: 0.1,
          max_tokens: 1200,
        }),
        signal: controller.signal,
      });
    } catch {
      clearTimeout(timer);
      return respond({ result: fallback("upstream timeout or network error"), reason: fallbackReason("upstream timeout or network error") });
    }
    clearTimeout(timer);

    if (!res.ok) {
      return respond({ result: fallback(`upstream error ${res.status}`), reason: fallbackReason(`upstream error ${res.status}`) });
    }
    const body = await res.json().catch(() => null) as { choices?: Array<{ message?: { content?: string } }> } | null;
    const raw = body?.choices?.[0]?.message?.content ?? "";
    const result = parseModelJson(raw);
    if (!result) return respond({ result: fallback("unparseable model output"), reason: fallbackReason("unparseable model output") });
    return respond({ result });
  } catch (err) {
    const message = err instanceof Error ? err.message : "gatekeeper failed";
    return respond({ error: message, result: fallback(message) });
  }
});
