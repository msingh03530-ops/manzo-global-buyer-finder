// CEO AI Agent — executive brief from real DB snapshot. Keys from
// process.env (CEO_API_KEY ?? STEPFUN_API_KEY ?? NVIDIA_API_KEY).
import { bodyOf, callChat, env, asNumberOrNull, asObjects, asStringList, asStringOrNull, parseModelJson, rows, send, type RequestLike, type ResponseLike } from './_lib/agent-runtime';

export interface CeoBrief {
  summary: string | null;
  risks: string[];
  options: Array<{ title: string; trade_offs: string } | null>;
  hr_note: string | null;
  cfo_note: string | null;
  manager_note: string | null;
  status: 'ok' | 'fallback';
  reason?: string;
}

const DEFAULT_BASE_URL = 'https://integrate.api.nvidia.com/v1';
const DEFAULT_MODEL = 'nemotron-3.5-bolt-e4b';
const TIMEOUT_MS = 55000;

function fallbackBrief(reason: string): CeoBrief {
  return { summary: null, risks: [], options: [null, null, null], hr_note: null, cfo_note: null, manager_note: null, status: 'fallback', reason };
}

function fallbackReason(reason: string): string {
  if (reason.includes('401') || reason.includes('403')) return 'The CEO model rejected the credentials (auth error). Check CEO_API_KEY / STEPFUN_API_KEY / NVIDIA_API_KEY in the server environment.';
  if (reason.includes('404')) return 'The configured CEO model was not found on the endpoint. Check the model id in the server environment.';
  if (reason.includes('429')) return 'The CEO model is rate-limited right now. Try again shortly.';
  if (reason.includes('timeout') || reason.includes('network')) return 'The CEO model request timed out or the network failed. Try again shortly.';
  if (reason.includes('no api key')) return 'No CEO agent API key is configured on the server. Set CEO_API_KEY (or STEPFUN_API_KEY / NVIDIA_API_KEY).';
  if (reason.includes('no model')) return 'No CEO model id is configured on the server. Set CEO_MODEL.';
  return 'The CEO agent is temporarily unavailable. Try again later.';
}

function normalizeBrief(parsed: Record<string, unknown>): CeoBrief {
  const rawOptions = Array.isArray(parsed.options) ? parsed.options : [];
  const options = rawOptions.slice(0, 3).map((o) => {
    if (typeof o !== 'object' || o === null) return null;
    const obj = o as Record<string, unknown>;
    const title = asStringOrNull(obj.title, 200);
    if (!title) return null;
    return { title, trade_offs: asStringOrNull(obj.trade_offs, 600) ?? '' };
  });
  return {
    summary: asStringOrNull(parsed.summary),
    risks: asStringList(parsed.risks, 6),
    options: [options[0] ?? null, options[1] ?? null, options[2] ?? null],
    hr_note: asStringOrNull(parsed.hr_note, 600),
    cfo_note: asStringOrNull(parsed.cfo_note, 600),
    manager_note: asStringOrNull(parsed.manager_note, 600),
    status: 'ok',
  };
}

function buildSnapshot(data: {
  products: Array<Record<string, unknown>>;
  categories: Array<Record<string, unknown>>;
  estimates: Array<Record<string, unknown>>;
  queue: Array<Record<string, unknown>>;
  tracking: Array<Record<string, unknown>>;
  replies: Array<Record<string, unknown>>;
  leads: Array<Record<string, unknown>>;
}): Record<string, unknown> {
  return {
    catalog: {
      categories: data.categories.map((c) => c.name),
      products: data.products.map((p) => ({
        name: p.name, sku: p.sku, status: p.status,
        sell: p.price, wholesale: p.wholesale_price, cost: p.purchase_price,
        retail_moq: p.retail_moq, wholesale_moq: p.wholesale_moq, stock: p.stock_quantity,
      })),
    },
    orders: data.estimates.map((e) => ({ ref: e.reference, buyer: e.buyer_name, tier: e.tier, qty: e.quantity, total: e.line_total, status: e.status, date: e.created_at })),
    outreach: {
      queue_statuses: data.queue.map((q) => q.status),
      emails_tracked: data.tracking.map((t) => ({ recipient: t.recipient, opens: t.open_count, clicks: t.click_count })),
    },
    replies: data.replies.map((r) => ({ hot: r.is_hot, at: r.received_at, excerpt: String(r.body ?? '').slice(0, 300) })),
    leads: data.leads.slice(0, 200).map((l) => ({ name: l.name, type: l.business_type, industry: l.industry, city: l.city, country: l.country, has_email: !!l.contact_email })),
  };
}

export default async function handler(req: RequestLike, res: ResponseLike): Promise<void> {
  if (req.method === 'OPTIONS') { send(res, 200, {}); return; }
  if (req.method !== 'POST') { send(res, 405, { error: 'Use POST' }); return; }
  try {
    const input = bodyOf(req);
    const question = typeof input.question === 'string' ? input.question.trim().slice(0, 1000) : '';

    const [products, categories, estimates, queue, tracking, replies, leads] = await Promise.all([
      rows('products', 'name, sku, price, wholesale_price, purchase_price, retail_moq, wholesale_moq, stock_quantity, status', 200),
      rows('product_categories', 'name, keywords', 100),
      rows('order_estimates', 'reference, buyer_name, tier, quantity, unit_price, line_total, status, created_at', 50),
      rows('outreach_queue', 'status, channel, created_at', 200),
      rows('email_tracking', 'recipient, subject, open_count, click_count, created_at', 100),
      rows('inbound_replies', 'lead_id, is_hot, received_at, body', 50),
      rows('companies', 'name, business_type, industry, city, country, contact_email', 500),
    ]);

    const snapshot = buildSnapshot({ products, categories, estimates, queue, tracking, replies, leads });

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

    const apiKey = env('CEO_API_KEY') || env('STEPFUN_API_KEY') || env('NVIDIA_API_KEY');
    const model = (env('CEO_MODEL') || DEFAULT_MODEL).trim();
    const baseUrl = (env('CEO_BASE_URL') || env('NVIDIA_BASE_URL') || DEFAULT_BASE_URL).replace(/\/$/, '');

    if (!apiKey) { send(res, 200, { brief: fallbackBrief('no api key'), reason: fallbackReason('no api key') }); return; }
    if (!model) { send(res, 200, { brief: fallbackBrief('no model'), reason: fallbackReason('no model') }); return; }

    const out = await callChat({ baseUrl, apiKey, model, content: prompt, temperature: 0.2, maxTokens: 1200, timeoutMs: TIMEOUT_MS });
    if (!out.ok && out.status === 0) {
      send(res, 200, { brief: fallbackBrief('upstream timeout or network error'), reason: fallbackReason('upstream timeout or network error') });
      return;
    }
    if (!out.ok) {
      send(res, 200, { brief: fallbackBrief(`upstream error ${out.status}`), reason: fallbackReason(`upstream error ${out.status}`) });
      return;
    }
    const brief = parseModelJson(out.raw, normalizeBrief);
    if (!brief) {
      send(res, 200, { brief: fallbackBrief('unparseable model output'), reason: fallbackReason('unparseable model output') });
      return;
    }
    send(res, 200, { brief });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ceo agent failed';
    send(res, 200, { error: message, brief: fallbackBrief(message) });
  }
}

// keep asNumberOrNull referenced for parity with other agents' typing needs
void asNumberOrNull;
