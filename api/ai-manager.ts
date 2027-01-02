// AI Manager — pipeline orchestration plan. Keys from process.env
// (MANAGER_API_KEY ?? MINIMAX_API_KEY ?? STEPFUN_API_KEY ?? NVIDIA_API_KEY).
import { bodyOf, callChat, env, asNumberOrNull, asObjects, asStringList, asStringOrNull, parseModelJson, rows, send, type RequestLike, type ResponseLike } from './_lib/agent-runtime';

export interface ManagerPlan {
  ordered_tasks: Array<Record<string, string | null>>;
  stuck_jobs: Array<Record<string, string | null>>;
  rate_limit_plan: { backoff: string | null; fallback_pool: string | null };
  tool_steps: string[];
  ui_ops: string[];
  patch_suggestions: Array<Record<string, string | null>>;
  escalations: Array<Record<string, string | null>>;
  manager_note: string | null;
  status: 'ok' | 'fallback';
}

const DEFAULT_BASE_URL = 'https://api.minimax.io/v1';
const DEFAULT_MODEL = 'MiniMax-M3.1-Flash';
const TIMEOUT_MS = 55000;

function fallbackPlan(): ManagerPlan {
  return {
    ordered_tasks: [], stuck_jobs: [], rate_limit_plan: { backoff: null, fallback_pool: null },
    tool_steps: [], ui_ops: [], patch_suggestions: [], escalations: [],
    manager_note: 'Manager unavailable — treat the pipeline as HOLD until it can review.', status: 'fallback',
  };
}

function fallbackReason(reason: string): string {
  if (reason.includes('401') || reason.includes('403')) return 'The Manager model rejected the credentials (auth error). Check MANAGER_API_KEY (or MINIMAX_API_KEY) in the server environment.';
  if (reason.includes('404')) return 'The configured Manager model was not found on the endpoint. Check the model id in the server environment.';
  if (reason.includes('429')) return 'The Manager model is rate-limited right now. Try again shortly.';
  if (reason.includes('timeout') || reason.includes('network')) return 'The Manager request timed out or the network failed. Try again shortly.';
  if (reason.includes('no api key')) return 'No Manager API key is configured on the server. Set MANAGER_API_KEY (or MINIMAX_API_KEY).';
  if (reason.includes('no model')) return 'No Manager model id is configured on the server. Set MANAGER_MODEL (defaults to MiniMax-M3.1-Flash).';
  return 'The AI Manager is temporarily unavailable. Try again later.';
}

function normalizePlan(parsed: Record<string, unknown>): ManagerPlan {
  const rate = (typeof parsed.rate_limit_plan === 'object' && parsed.rate_limit_plan !== null ? parsed.rate_limit_plan : {}) as Record<string, unknown>;
  return {
    ordered_tasks: asObjects(parsed.ordered_tasks, [['agent', 80], ['action', 300], ['priority', 30], ['why', 300]], 10),
    stuck_jobs: asObjects(parsed.stuck_jobs, [['job', 200], ['issue', 300], ['reroute', 300]], 8),
    rate_limit_plan: { backoff: asStringOrNull(rate.backoff, 400), fallback_pool: asStringOrNull(rate.fallback_pool, 400) },
    tool_steps: asStringList(parsed.tool_steps),
    ui_ops: asStringList(parsed.ui_ops),
    patch_suggestions: asObjects(parsed.patch_suggestions, [['target', 200], ['patch', 600]], 5),
    escalations: asObjects(parsed.escalations, [['to', 40], ['what', 400]], 6),
    manager_note: asStringOrNull(parsed.manager_note, 800),
    status: 'ok',
  };
}

export default async function handler(req: RequestLike, res: ResponseLike): Promise<void> {
  if (req.method === 'OPTIONS') { send(res, 200, {}); return; }
  if (req.method !== 'POST') { send(res, 405, { error: 'Use POST' }); return; }
  try {
    const input = bodyOf(req);
    const goal = typeof input.goal === 'string' ? input.goal.trim().slice(0, 1000) : '';

    const [queue, tracking, replies, estimates, products, signals] = await Promise.all([
      rows('outreach_queue', 'id, status, channel, created_at', 200),
      rows('email_tracking', 'recipient, subject, open_count, click_count, last_event_at, created_at', 100),
      rows('inbound_replies', 'lead_id, is_hot, received_at', 50),
      rows('order_estimates', 'reference, buyer_name, tier, line_total, status, created_at', 50),
      rows('products', 'name, sku, status, stock_quantity, price, wholesale_price', 200),
      rows('lead_signals', 'lead_id, signal_type, created_at', 100),
    ]);

    const snapshot = {
      agents: [
        '1 Lead Finder (live-search)', '2 Vision (vision-extract)', '3 Pitch/Catalog (pitch builder)',
        '4 Outreach (send-outreach)', '5 Tracking (track-email)', '6 Triage (ai-triage / replies)', '7 Finance (CFO gatekeeper / CEO agent)',
      ],
      outreach_queue: queue.map((q) => ({ status: q.status, channel: q.channel, at: q.created_at })),
      email_tracking: tracking.map((t) => ({ subject: t.subject, opens: t.open_count, clicks: t.click_count, last_event: t.last_event_at })),
      hot_replies: replies.filter((r) => r.is_hot).length,
      total_replies: replies.length,
      orders: estimates.map((e) => ({ ref: e.reference, buyer: e.buyer_name, total: e.line_total, status: e.status })),
      products: products.map((p) => ({ name: p.name, status: p.status, stock: p.stock_quantity })),
      recent_signals: signals.slice(0, 30).map((s) => s.signal_type),
    };

    const prompt = `You are the AI Manager for Manzo Global Enterprise (solo founder Manjit Singh; mobile accessories & affordable consumer electronics). You orchestrate a 7-agent B2B lead-generation pipeline. You are ADVISORY AND ORCHESTRATION ONLY: you never mutate the database, never send emails, never execute payments. You produce an ordered, prioritized execution plan the founder reviews and approves.

Founder's goal for this run: ${goal || '(none — orchestrate the pipeline generally)'}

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

    const apiKey = env('MANAGER_API_KEY') || env('MINIMAX_API_KEY') || env('STEPFUN_API_KEY') || env('NVIDIA_API_KEY');
    const model = (env('MANAGER_MODEL') || DEFAULT_MODEL).trim();
    const baseUrl = (env('MANAGER_BASE_URL') || env('MINIMAX_BASE_URL') || DEFAULT_BASE_URL).replace(/\/$/, '');

    if (!apiKey) { send(res, 200, { plan: fallbackPlan(), reason: fallbackReason('no api key') }); return; }
    if (!model) { send(res, 200, { plan: fallbackPlan(), reason: fallbackReason('no model') }); return; }

    const out = await callChat({ baseUrl, apiKey, model, content: prompt, temperature: 0.2, maxTokens: 1600, timeoutMs: TIMEOUT_MS });
    if (!out.ok && out.status === 0) {
      send(res, 200, { plan: fallbackPlan(), reason: fallbackReason('upstream timeout or network error') });
      return;
    }
    if (!out.ok) {
      send(res, 200, { plan: fallbackPlan(), reason: fallbackReason(`upstream error ${out.status}`) });
      return;
    }
    const plan = parseModelJson(out.raw, normalizePlan);
    if (!plan) {
      send(res, 200, { plan: fallbackPlan(), reason: fallbackReason('unparseable model output') });
      return;
    }
    send(res, 200, { plan });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ai manager failed';
    send(res, 200, { error: message, plan: fallbackPlan() });
  }
}

void asNumberOrNull;
