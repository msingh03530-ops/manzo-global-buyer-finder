// CFO / Risk Gatekeeper — invoice/document audit, verdict CLEAR | HOLD |
// ESCALATE_TO_FOUNDER. Keys from process.env (CFO_API_KEY ?? NVIDIA_API_KEY).
import { bodyOf, callChat, env, asNumberOrNull, asObjects, asStringList, asStringOrNull, parseModelJson, rows, send, type RequestLike, type ResponseLike } from './_lib/agent-runtime';

export interface GateResult {
  verdict: 'CLEAR' | 'HOLD' | 'ESCALATE_TO_FOUNDER';
  risk_score: number | null;
  amounts_found: Array<{ label: string; amount: string | null; currency: string | null }>;
  totals: string | null;
  dates: string[];
  mismatches: string[];
  hidden_charges: string[];
  quote_vs_spec: string | null;
  margin_note: string | null;
  gate_note: string | null;
  status: 'ok' | 'fallback';
}

const DEFAULT_BASE_URL = 'https://integrate.api.nvidia.com/v1';
const DEFAULT_MODEL = 'nemotron-3.5-super-vl-120b-a12b';
const TIMEOUT_MS = 55000;
const MAX_IMAGES = 4;
const VERDICTS = new Set(['CLEAR', 'HOLD', 'ESCALATE_TO_FOUNDER']);

function fallback(): GateResult {
  return {
    verdict: 'HOLD', risk_score: null, amounts_found: [], totals: null, dates: [],
    mismatches: [], hidden_charges: [], quote_vs_spec: null, margin_note: null,
    gate_note: 'Gatekeeper unavailable — treat as HOLD until it can review.', status: 'fallback',
  };
}

function fallbackReason(reason: string): string {
  if (reason.includes('401') || reason.includes('403')) return 'The gatekeeper model rejected the credentials (auth error). Check CFO_API_KEY (or NVIDIA_API_KEY) in the server environment.';
  if (reason.includes('404')) return 'The configured gatekeeper model was not found on the endpoint. Check the model id in the server environment.';
  if (reason.includes('429')) return 'The gatekeeper model is rate-limited right now. Try again shortly.';
  if (reason.includes('timeout') || reason.includes('network')) return 'The gatekeeper request timed out or the network failed. Try again shortly.';
  if (reason.includes('no api key')) return 'No gatekeeper API key is configured on the server. Set CFO_API_KEY (or NVIDIA_API_KEY).';
  if (reason.includes('no model')) return 'No gatekeeper model id is configured on the server. Set CFO_MODEL (defaults to nemotron-3.5-super-vl-120b-a12b).';
  return 'The gatekeeper is temporarily unavailable. Everything stays on HOLD until it can review — try again later.';
}

function asAmounts(v: unknown): Array<{ label: string; amount: string | null; currency: string | null }> {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null)
    .map((o) => ({
      label: asStringOrNull(o.label, 120) ?? 'amount',
      amount: asStringOrNull(o.amount, 40),
      currency: asStringOrNull(o.currency, 8),
    }))
    .slice(0, 12);
}

function normalize(parsed: Record<string, unknown>): GateResult {
  const risk = Number(parsed.risk_score);
  const verdict = asStringOrNull(parsed.verdict, 30) ?? 'HOLD';
  return {
    verdict: VERDICTS.has(verdict.toUpperCase()) ? (verdict.toUpperCase() as GateResult['verdict']) : 'HOLD',
    risk_score: Number.isFinite(risk) ? Math.min(100, Math.max(0, risk)) : null,
    amounts_found: asAmounts(parsed.amounts_found),
    totals: asStringOrNull(parsed.totals, 300),
    dates: asStringList(parsed.dates, 6),
    mismatches: asStringList(parsed.mismatches),
    hidden_charges: asStringList(parsed.hidden_charges),
    quote_vs_spec: asStringOrNull(parsed.quote_vs_spec, 600),
    margin_note: asStringOrNull(parsed.margin_note, 600),
    gate_note: asStringOrNull(parsed.gate_note, 600),
    status: 'ok',
  };
}

export default async function handler(req: RequestLike, res: ResponseLike): Promise<void> {
  if (req.method === 'OPTIONS') { send(res, 200, {}); return; }
  if (req.method !== 'POST') { send(res, 405, { error: 'Use POST' }); return; }
  try {
    const input = bodyOf(req);
    const images = Array.isArray(input.images)
      ? input.images.filter((x): x is string => typeof x === 'string' && x.trim().length > 0).slice(0, MAX_IMAGES)
      : [];
    const text = typeof input.text === 'string' ? input.text.slice(0, 8000) : '';
    const question = typeof input.question === 'string' ? input.question.trim().slice(0, 1000) : '';

    if (images.length === 0 && !text.trim()) {
      send(res, 400, { error: 'Provide at least one invoice/receipt image or some text to audit' });
      return;
    }

    const products = await rows('products', 'name, sku, price, wholesale_price, purchase_price, retail_moq, wholesale_moq, currency', 100);
    const catalog = products.map((p) => ({
      name: p.name, sku: p.sku, currency: p.currency,
      sell: p.price, wholesale: p.wholesale_price, cost: p.purchase_price,
      retail_moq: p.retail_moq, wholesale_moq: p.wholesale_moq,
    }));

    const prompt = `You are the AI CFO / Risk Gatekeeper for Manzo Global Enterprise (solo founder Manjit Singh; mobile accessories & affordable consumer electronics). You are ADVISORY AND GATING ONLY: you never approve payments, never issue refunds, never mutate records. Your job is to audit the supplied documents/text and return a gate decision.

Founder's question: ${question || '(none — audit generally)'}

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

    const content: Array<Record<string, unknown>> = [{ type: 'text', text: prompt }];
    if (text.trim()) content.push({ type: 'text', text: `Documents text / context:\n${text.trim()}` });
    for (const url of images) content.push({ type: 'image_url', image_url: { url } });

    const apiKey = env('CFO_API_KEY') || env('NVIDIA_API_KEY');
    const model = (env('CFO_MODEL') || DEFAULT_MODEL).trim();
    const baseUrl = (env('CFO_BASE_URL') || env('NVIDIA_BASE_URL') || DEFAULT_BASE_URL).replace(/\/$/, '');

    if (!apiKey) { send(res, 200, { result: fallback(), reason: fallbackReason('no api key') }); return; }
    if (!model) { send(res, 200, { result: fallback(), reason: fallbackReason('no model') }); return; }

    const out = await callChat({ baseUrl, apiKey, model, content, temperature: 0.1, maxTokens: 1200, timeoutMs: TIMEOUT_MS });
    if (!out.ok && out.status === 0) {
      send(res, 200, { result: fallback(), reason: fallbackReason('upstream timeout or network error') });
      return;
    }
    if (!out.ok) {
      send(res, 200, { result: fallback(), reason: fallbackReason(`upstream error ${out.status}`) });
      return;
    }
    const result = parseModelJson(out.raw, normalize);
    if (!result) {
      send(res, 200, { result: fallback(), reason: fallbackReason('unparseable model output') });
      return;
    }
    send(res, 200, { result });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'gatekeeper failed';
    send(res, 200, { error: message, result: fallback() });
  }
}

void asObjects;
