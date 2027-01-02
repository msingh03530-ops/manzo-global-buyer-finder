// Vision extraction client: sends image URLs and/or text to the
// vision-extract server route and returns the strict-JSON extraction.
// No keys are handled in the browser — the server reads them from
// environment variables. A "fallback" status is surfaced as a
// normal result so the UI never breaks the pipeline.

const FN_URL = '/api';
const FN_HEADERS = { 'Content-Type': 'application/json' };

export interface ExtractedSpecs {
  wattage_w: number | null;
  voltage: string | null;
  current: string | null;
  connectors: string[];
  capacity: string | null;
  certifications: string[];
}

export interface VisionExtraction {
  product_type: string | null;
  specs: ExtractedSpecs;
  summary: string | null;
  next_step: string | null;
  confidence: number | null;
  status: 'ok' | 'fallback';
  reason?: string;
}

export interface VisionRequest {
  images: string[];
  text: string;
  instruction: string;
}

export async function extractFromVision(input: VisionRequest): Promise<VisionExtraction> {
  const res = await fetch(`${FN_URL}/vision-extract`, {
    method: 'POST',
    headers: FN_HEADERS,
    body: JSON.stringify({
      images: input.images.slice(0, 4),
      text: input.text,
      instruction: input.instruction,
    }),
  });
  const body = await res.json().catch(() => ({}) as { extraction?: VisionExtraction; reason?: string; error?: string });
  if (body.extraction?.status === 'fallback') {
    return { ...body.extraction, reason: body.reason };
  }
  if (!res.ok || body.error) throw new Error(body.error || `Vision extraction failed (${res.status})`);
  if (!body.extraction) throw new Error('Unexpected vision response');
  return body.extraction;
}

export const EMPTY_EXTRACTION: VisionExtraction = {
  product_type: null,
  specs: { wattage_w: null, voltage: null, current: null, connectors: [], capacity: null, certifications: [] },
  summary: null,
  next_step: null,
  confidence: null,
  status: 'fallback',
};
