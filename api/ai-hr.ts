// AI HR — SOPs, prompt lint & agent coaching. Keys from process.env
// (HR_API_KEY ?? NVIDIA_API_KEY). Primary model with one retry on the
// backup slot model (HR_FALLBACK_MODEL).
import { bodyOf, callChat, env, asNumberOrNull, asObjects, asStringList, asStringOrNull, parseModelJson, rows, send, type RequestLike, type ResponseLike } from './_lib/agent-runtime';

export interface HrReview {
  sop_drafts: Array<{ title: string; rules: string[] }>;
  prompt_lint: { issues: string[]; tone_note: string | null; version_note: string | null };
  agent_coaching: Array<Record<string, string | null>>;
  role_checks: Array<Record<string, string | null>>;
  templates: Array<Record<string, string | null>>;
  hr_note: string | null;
  status: 'ok' | 'fallback';
}

const DEFAULT_BASE_URL = 'https://integrate.api.nvidia.com/v1';
const DEFAULT_MODEL = 'nemotron-3.5-bolt-e4b';
const DEFAULT_FALLBACK_MODEL = 'nemotron-3.5-lightning-30b-a3b';
const TIMEOUT_MS = 55000;

function fallbackReview(): HrReview {
  return {
    sop_drafts: [], prompt_lint: { issues: [], tone_note: null, version_note: null },
    agent_coaching: [], role_checks: [], templates: [],
    hr_note: 'AI HR unavailable — treat guidance as HOLD until it can review.', status: 'fallback',
  };
}

function fallbackReason(reason: string): string {
  if (reason.includes('401') || reason.includes('403')) return 'The HR model rejected the credentials (auth error). Check HR_API_KEY (or NVIDIA_API_KEY) in the server environment.';
  if (reason.includes('404')) return 'The configured HR model was not found on the endpoint. Check the model id in the server environment.';
  if (reason.includes('429')) return 'The HR model is rate-limited right now. Try again shortly.';
  if (reason.includes('timeout') || reason.includes('network')) return 'The HR request timed out or the network failed. Try again shortly.';
  if (reason.includes('no api key')) return 'No HR API key is configured on the server. Set HR_API_KEY (or NVIDIA_API_KEY).';
  if (reason.includes('no model')) return 'No HR model id is configured on the server. Set HR_MODEL (defaults to nemotron-3.5-bolt-e4b).';
  return 'The AI HR agent is temporarily unavailable. Try again later.';
}

function asPairs(v: unknown, keys: Array<[string, number]>, max = 8): Array<Record<string, string | null>> {
  return asObjects(v, keys, max);
}

function normalize(parsed: Record<string, unknown>): HrReview {
  const lint = (typeof parsed.prompt_lint === 'object' && parsed.prompt_lint !== null ? parsed.prompt_lint : {}) as Record<string, unknown>;
  const rawSops = Array.isArray(parsed.sop_drafts) ? (parsed.sop_drafts as Array<Record<string, unknown>>) : [];
  return {
    sop_drafts: asPairs(parsed.sop_drafts, [['title', 200]], 5).map((s, i) => ({
      title: s.title ?? 'SOP',
      rules: asStringList(rawSops[i]?.rules, 8),
    })),
    prompt_lint: {
      issues: asStringList(lint.issues),
      tone_note: asStringOrNull(lint.tone_note, 500),
      version_note: asStringOrNull(lint.version_note, 500),
    },
    agent_coaching: asPairs(parsed.agent_coaching, [['agent', 120], ['feedback', 400], ['retry_rule', 300]], 8),
    role_checks: asPairs(parsed.role_checks, [['task', 300], ['suggested_agent', 120], ['rationale', 300]], 8),
    templates: asPairs(parsed.templates, [['name', 150], ['body', 800]], 5),
    hr_note: asStringOrNull(parsed.hr_note, 800),
    status: 'ok',
  };
}

export default async function handler(req: RequestLike, res: ResponseLike): Promise<void> {
  if (req.method === 'OPTIONS') { send(res, 200, {}); return; }
  if (req.method !== 'POST') { send(res, 405, { error: 'Use POST' }); return; }
  try {
    const input = bodyOf(req);
    const focus = typeof input.focus === 'string' ? input.focus.trim().slice(0, 1000) : '';
    const promptText = typeof input.prompt_text === 'string' ? input.prompt_text.slice(0, 8000) : '';
    const draft = typeof input.draft === 'string' ? input.draft.slice(0, 4000) : '';

    const [queue, tracking, replies] = await Promise.all([
      rows('outreach_queue', 'status, channel, created_at', 100),
      rows('email_tracking', 'recipient, open_count, click_count, created_at', 100),
      rows('inbound_replies', 'is_hot, received_at', 50),
    ]);

    const snapshot = {
      agents: ['Lead Finder', 'Vision', 'Pitch/Catalog', 'Outreach', 'Tracking', 'Triage', 'Finance (CFO/CEO)', 'Manager'],
      queue_statuses: queue.map((q) => q.status),
      emails_with_opens: tracking.filter((t) => Number(t.open_count ?? 0) > 0).length,
      emails_tracked: tracking.length,
      replies_hot: replies.filter((r) => r.is_hot).length,
      replies_total: replies.length,
    };

    const prompt = `You are the AI HR agent for Manzo Global Enterprise (solo founder Manjit Singh; mobile accessories & affordable consumer electronics). You keep a 7-agent B2B lead-gen pipeline disciplined. You are ADVISORY ONLY: you draft, lint, coach and review — you never mutate data, never send messages. Ground everything in the snapshot; never invent volumes.

Focus for this review: ${focus || '(general pipeline hygiene review)'}

Pipeline snapshot:
${JSON.stringify(snapshot).slice(0, 20000)}

${promptText ? `System prompt / rubric to lint:\n"""\n${promptText}\n"""` : 'No prompt supplied for linting.'}

${draft ? `Agent draft to coach:\n"""\n${draft}\n"""` : 'No agent draft supplied for coaching.'}

Produce:
1. sop_drafts — up to 3 SOPs the pipeline needs right now (rules, outreach boundaries, escalation guidelines). Each: {"title":"...","rules":["short rule","..."]}. Rules must respect: honest positioning only (new venture, never "international/established/partners"), CTA = simple email reply (never calls), MOQ ₹2,500 bulk framing, "Order Estimate" terminology (never "Kachha Bill"), currency/FX mismatches go to HOLD, no payment/refund/CRM mutations by any agent.
2. prompt_lint — check the supplied prompt (if any) for drift, tone problems, leakage of internal terms (e.g. purchase price, "Kachha Bill"), or missing guardrails: {"issues":["..."],"tone_note":"...","version_note":"what to bump/change in the next version"}. Empty issues if no prompt supplied.
3. agent_coaching — if a draft is supplied, give short concrete feedback + a retry rule: {"agent":"which pipeline agent produced it","feedback":"...","retry_rule":"one measurable rule for the retry"}. Empty if no draft.
4. role_checks — up to 4 candidate new tasks/tools and which existing agent fits them: {"task":"...","suggested_agent":"...","rationale":"..."}.
5. templates — up to 3 clean message templates with disclaimers/redaction hygiene built in: {"name":"...","body":"..."} (buyer-safe, honest, email-reply CTA).
6. hr_note — 2-3 honest sentences on pipeline discipline.

Return STRICT JSON only, no markdown, exact schema:
{"sop_drafts":[{"title":"string","rules":["string"]}],"prompt_lint":{"issues":["string"],"tone_note":"string|null","version_note":"string|null"},"agent_coaching":[{"agent":"string","feedback":"string","retry_rule":"string"}],"role_checks":[{"task":"string","suggested_agent":"string","rationale":"string"}],"templates":[{"name":"string","body":"string"}],"hr_note":"string"}`;

    const apiKey = env('HR_API_KEY') || env('NVIDIA_API_KEY');
    const model = (env('HR_MODEL') || DEFAULT_MODEL).trim();
    const fallbackModel = (env('HR_FALLBACK_MODEL') || DEFAULT_FALLBACK_MODEL).trim();
    const baseUrl = (env('HR_BASE_URL') || env('NVIDIA_BASE_URL') || DEFAULT_BASE_URL).replace(/\/$/, '');

    if (!apiKey) { send(res, 200, { review: fallbackReview(), reason: fallbackReason('no api key') }); return; }
    if (!model) { send(res, 200, { review: fallbackReview(), reason: fallbackReason('no model') }); return; }

    let out = await callChat({ baseUrl, apiKey, model, content: prompt, temperature: 0.2, maxTokens: 1600, timeoutMs: TIMEOUT_MS });
    if (!out.ok && out.status === 0 && fallbackModel && fallbackModel !== model) {
      out = await callChat({ baseUrl, apiKey, model: fallbackModel, content: prompt, temperature: 0.2, maxTokens: 1600, timeoutMs: TIMEOUT_MS });
    }
    if (!out.ok && out.status === 0) {
      send(res, 200, { review: fallbackReview(), reason: fallbackReason('upstream timeout or network error') });
      return;
    }
    if (!out.ok) {
      send(res, 200, { review: fallbackReview(), reason: fallbackReason(`upstream error ${out.status}`) });
      return;
    }
    const review = parseModelJson(out.raw, normalize);
    if (!review) {
      send(res, 200, { review: fallbackReview(), reason: fallbackReason('unparseable model output') });
      return;
    }
    send(res, 200, { review });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'ai hr failed';
    send(res, 200, { error: message, review: fallbackReview() });
  }
}
