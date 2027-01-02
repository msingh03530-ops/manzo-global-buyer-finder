// Vision extraction — product photo / label / text analysis returning strict
// JSON specs. Keys from process.env (VISION_API_KEY ?? NVIDIA_API_KEY).
import { bodyOf, callChat, env, asNumberOrNull, asStringList, asStringOrNull, parseModelJson, send, type RequestLike, type ResponseLike } from './_lib/agent-runtime';

export interface ExtractionResult {
  product_type: string | null;
  specs: {
    wattage_w: number | null;
    voltage: string | null;
    current: string | null;
    connectors: string[];
    capacity: string | null;
    certifications: string[];
  };
  summary: string | null;
  next_step: string | null;
  confidence: number | null;
  status: 'ok' | 'fallback';
}

const NVIDIA_BASE_URL = 'https://integrate.api.nvidia.com/v1';
const TIMEOUT_MS = 45000;
const MAX_IMAGES = 4;

function fallback(): ExtractionResult {
  return {
    product_type: null,
    specs: { wattage_w: null, voltage: null, current: null, connectors: [], capacity: null, certifications: [] },
    summary: null, next_step: null, confidence: null, status: 'fallback',
  };
}

function fallbackReason(reason: string): string {
  if (reason.includes('401') || reason.includes('403')) return 'The vision model rejected the credentials (auth error). Check the API key in the server environment.';
  if (reason.includes('404')) return 'The configured vision model was not found on the endpoint. Check the model id in the server environment.';
  if (reason.includes('429')) return 'The vision model is rate-limited right now. Try again shortly.';
  if (reason.includes('timeout') || reason.includes('network')) return 'The vision model request timed out or the network failed. Try again shortly.';
  if (reason.includes('no api key')) return 'No vision API key is configured on the server. Set NVIDIA_API_KEY (or VISION_API_KEY).';
  if (reason.includes('no model')) return 'No vision model id is configured on the server. Set VISION_MODEL (or NVIDIA_MODEL).';
  return 'The vision extraction is temporarily unavailable. The pipeline continues safely — try again later.';
}

function normalizeResult(parsed: Record<string, unknown>): ExtractionResult {
  const rawSpecs = (parsed.specs ?? {}) as Record<string, unknown>;
  return {
    product_type: asStringOrNull(parsed.product_type, 120),
    specs: {
      wattage_w: asNumberOrNull(rawSpecs.wattage_w),
      voltage: asStringOrNull(rawSpecs.voltage, 60),
      current: asStringOrNull(rawSpecs.current, 60),
      connectors: asStringList(rawSpecs.connectors, 20),
      capacity: asStringOrNull(rawSpecs.capacity, 60),
      certifications: asStringList(rawSpecs.certifications, 20),
    },
    summary: asStringOrNull(parsed.summary, 900),
    next_step: asStringOrNull(parsed.next_step, 300),
    confidence: asNumberOrNull(parsed.confidence),
    status: 'ok',
  };
}

function buildPrompt(instruction: string, hasImages: boolean): string {
  const base = `You are the Vision & Reasoning agent for Manzo Global Enterprise (mobile accessories & affordable consumer electronics sourcing/sales). Analyze the provided source material and return a strict JSON extraction.

Task: ${instruction && instruction.trim() ? instruction.trim() : 'Inspect the provided sources, extract the key hardware specifications, summarize the product, and suggest the single best next step for our sourcing/sales workflow.'}

Work through the steps in order: (1) inspect the source material, (2) extract key specs, (3) summarize, (4) suggest the next step. For comparison requests, put the comparison into "summary".

Return STRICT JSON only — no markdown, no prose outside JSON. Use this exact schema with these types (types/placeholders, never sample values). If a field is missing or unreadable, use null (arrays: empty []):
{"product_type":"string|null","specs":{"wattage_w":"number|null","voltage":"string|null","current":"string|null","connectors":["string"],"capacity":"string|null","certifications":["string"]},"summary":"string|null","next_step":"string|null","confidence":"number|null","status":"ok"}

Never invent values. wattage_w is the number in watts. confidence is 0.0-1.0. status is always "ok" in your reply; the caller handles failures.${hasImages ? '\n\nOne or more images are attached. Read labels, packaging text, model numbers and certification marks in the images.' : ''}`;
  return base;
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
    const instruction = typeof input.instruction === 'string' ? input.instruction.slice(0, 1000) : undefined;

    if (images.length === 0 && !text.trim()) {
      send(res, 400, { error: 'Provide at least one image or some text to analyze' });
      return;
    }

    const apiKey = env('VISION_API_KEY') || env('NVIDIA_API_KEY');
    const model = (env('VISION_MODEL') || env('NVIDIA_MODEL') || '').trim();
    const baseUrl = (env('VISION_BASE_URL') || env('NVIDIA_BASE_URL') || NVIDIA_BASE_URL).replace(/\/$/, '');

    if (!apiKey) { send(res, 200, { extraction: fallback(), reason: fallbackReason('no api key') }); return; }
    if (!model) { send(res, 200, { extraction: fallback(), reason: fallbackReason('no model') }); return; }

    const content: Array<Record<string, unknown>> = [{ type: 'text', text: buildPrompt(instruction ?? '', images.length > 0) }];
    if (text.trim()) content.push({ type: 'text', text: `Text source:\n${text.trim()}` });
    for (const url of images) content.push({ type: 'image_url', image_url: { url } });

    const out = await callChat({ baseUrl, apiKey, model, content, temperature: 0.1, maxTokens: 700, timeoutMs: TIMEOUT_MS });
    if (!out.ok && out.status === 0) {
      send(res, 200, { extraction: fallback(), reason: fallbackReason('upstream timeout or network error') });
      return;
    }
    if (!out.ok) {
      send(res, 200, { extraction: fallback(), reason: fallbackReason(`upstream error ${out.status}`) });
      return;
    }
    const extraction = parseModelJson(out.raw, normalizeResult);
    if (!extraction) {
      send(res, 200, { extraction: fallback(), reason: fallbackReason('unparseable model output') });
      return;
    }
    send(res, 200, { extraction });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'extraction failed';
    send(res, 200, { error: message, extraction: fallback() });
  }
}
