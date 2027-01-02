// AI Triage — lead classification (wholesaler/retailer/distributor/other/spam)
// with routing + safety gate. Keys from process.env (TRIAGE_API_KEY ?? NVIDIA_API_KEY).
import { bodyOf, callChat, env, asNumberOrNull, asStringOrNull, parseModelJson, send, type RequestLike, type ResponseLike } from './_lib/agent-runtime';

type TriageClass = 'wholesaler' | 'retailer' | 'distributor' | 'other' | 'spam';
type TriageRoute = 'writer' | 'heavy' | 'skip';

export interface TriageVerdict {
  classification: TriageClass;
  match_probability: number;
  route: TriageRoute;
  safe_to_run: boolean;
  reason: string;
  model: string;
}

const DEFAULT_BASE_URL = 'https://integrate.api.nvidia.com/v1';
const DEFAULT_MODEL = 'nemotron-3.5-bolt-e4b';
const TIMEOUT_MS = 45000;
const CLASSES = new Set(['wholesaler', 'retailer', 'distributor', 'other', 'spam']);
const ROUTES = new Set(['writer', 'heavy', 'skip']);

function fallbackVerdict(reason: string): TriageVerdict {
  return {
    classification: 'other',
    match_probability: 0,
    route: 'skip',
    safe_to_run: false,
    reason,
    model: 'unavailable',
  };
}

function normalize(parsed: Record<string, unknown>): TriageVerdict | null {
  const classification = (asStringOrNull(parsed.classification, 20) ?? '').toLowerCase();
  const route = (asStringOrNull(parsed.route, 20) ?? 'skip').toLowerCase();
  const probability = Number(parsed.match_probability);
  if (!CLASSES.has(classification)) return null;
  return {
    classification: classification as TriageClass,
    match_probability: Number.isFinite(probability) ? Math.min(1, Math.max(0, probability)) : 0,
    route: (ROUTES.has(route) ? route : 'skip') as TriageRoute,
    safe_to_run: parsed.safe_to_run === true,
    reason: asStringOrNull(parsed.reason, 600) ?? '',
    model: asStringOrNull(parsed.model, 120) ?? 'unknown',
  };
}

export default async function handler(req: RequestLike, res: ResponseLike): Promise<void> {
  if (req.method === 'OPTIONS') { send(res, 200, {}); return; }
  if (req.method !== 'POST') { send(res, 405, { error: 'Use POST' }); return; }
  try {
    const input = bodyOf(req);
    const str = (v: unknown, max: number): string => (typeof v === 'string' ? v.trim().slice(0, max) : '');
    const lead = {
      name: str(input.name, 150),
      description: str(input.description, 1500),
      businessType: str(input.businessType, 80),
      industry: str(input.industry, 120),
      country: str(input.country, 80),
      city: str(input.city, 80),
      website: str(input.website, 300),
      matchScore: asNumberOrNull(input.matchScore) ?? 0,
    };
    if (!lead.name) { send(res, 400, { error: 'Provide a lead name to classify' }); return; }

    const prompt = `You are the AI Triage agent for Manzo Global Enterprise (B2B lead-gen for mobile accessories & affordable consumer electronics). Classify the lead below and route it. Be honest: do not inflate the match probability. Spam/irrelevant leads must be flagged.

Lead:
${JSON.stringify(lead).slice(0, 4000)}

Rules:
- classification: wholesaler | retailer | distributor | other | spam (best fit for buying mobile accessories in bulk).
- match_probability: 0.0-1.0 chance this lead can actually buy in bulk.
- route: "writer" (good fit, standard outreach draft), "heavy" (high-value/complex, needs careful handling), "skip" (poor fit or spam).
- safe_to_run: true only when outreach is safe (no obvious spam/blocked-list signals).
- reason: 1-2 honest sentences grounded in the lead data.
- model: your model id.

Return STRICT JSON only, no markdown, exact schema:
{"classification":"wholesaler|retailer|distributor|other|spam","match_probability":0.0,"route":"writer|heavy|skip","safe_to_run":true,"reason":"string","model":"string"}`;

    const apiKey = env('TRIAGE_API_KEY') || env('NVIDIA_API_KEY');
    const model = (env('TRIAGE_MODEL') || DEFAULT_MODEL).trim();
    const baseUrl = (env('TRIAGE_BASE_URL') || env('NVIDIA_BASE_URL') || DEFAULT_BASE_URL).replace(/\/$/, '');

    if (!apiKey) { send(res, 200, { triage: fallbackVerdict('No triage API key is configured on the server. Set TRIAGE_API_KEY (or NVIDIA_API_KEY).') }); return; }
    if (!model) { send(res, 200, { triage: fallbackVerdict('No triage model id is configured on the server. Set TRIAGE_MODEL.') }); return; }

    const out = await callChat({ baseUrl, apiKey, model, content: prompt, temperature: 0.1, maxTokens: 500, timeoutMs: TIMEOUT_MS });
    if (!out.ok && out.status === 0) {
      send(res, 200, { triage: fallbackVerdict('The triage model request timed out or the network failed. Try again shortly.') });
      return;
    }
    if (!out.ok) {
      send(res, 200, { triage: fallbackVerdict(`The triage model returned an error (${out.status}). If it is 401/403, check the key in the server environment; if 429, retry shortly.`) });
      return;
    }
    const verdict = parseModelJson(out.raw, normalize);
    if (!verdict) {
      send(res, 200, { triage: fallbackVerdict('The triage model output could not be parsed. Try again.') });
      return;
    }
    send(res, 200, { triage: verdict });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'triage failed';
    send(res, 200, { error: message, triage: fallbackVerdict(message) });
  }
}
