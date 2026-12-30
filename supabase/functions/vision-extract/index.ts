// Vision & reasoning extraction layer (additive — touches no other agent).
// Analyzes product photos / packaging / label images plus optional text
// (brochure copy, spec sheets) for electrical & electronic goods and
// returns STRICT JSON only, in the agreed shape. All key/model settings
// come from server environment variables at runtime:
//   VISION_API_KEY or NVIDIA_API_KEY  — API key (never in client code)
//   VISION_MODEL                      — optional override
//   VISION_BASE_URL                   — optional OpenAI-compatible base URL
// build.nvidia.com defaults: shared NVIDIA_API_KEY + NVIDIA base URL,
// with per-layer overrides (VISION_API_KEY / VISION_BASE_URL /
// VISION_MODEL — NVIDIA_MODEL kept as an alias) when this layer needs a
// different host or model id. On missing key, error, timeout, or rate
// limit it returns status "fallback" with a non-secret reason (HTTP
// 200) so the pipeline continues safely. No values are mocked or
// guessed.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const NVIDIA_BASE_URL = "https://integrate.api.nvidia.com/v1";
const TIMEOUT_MS = 45000;
const MAX_IMAGES = 4;

interface ExtractedSpecs {
  wattage_w: number | null;
  voltage: string | null;
  current: string | null;
  connectors: string[];
  capacity: string | null;
  certifications: string[];
}

interface ExtractionResult {
  product_type: string | null;
  specs: ExtractedSpecs;
  summary: string | null;
  next_step: string | null;
  confidence: number | null;
  status: "ok" | "fallback";
}

function fallback(reason: string): ExtractionResult {
  return {
    product_type: null,
    specs: {
      wattage_w: null,
      voltage: null,
      current: null,
      connectors: [],
      capacity: null,
      certifications: [],
    },
    summary: null,
    next_step: null,
    confidence: null,
    status: "fallback",
  };
}

function fallbackReason(reason: string): string {
  // Non-secret: never include headers, URLs with keys, or response bodies.
  if (reason.includes("401") || reason.includes("403")) return "The vision model rejected the credentials (auth error). Check the API key in the server environment.";
  if (reason.includes("404")) return "The configured vision model was not found on the endpoint. Check the model id in the server environment.";
  if (reason.includes("429")) return "The vision model is rate-limited right now. Try again shortly.";
  if (reason.includes("timeout") || reason.includes("network")) return "The vision model request timed out or the network failed. Try again shortly.";
  if (reason.includes("no api key")) return "No vision API key is configured on the server. Set NVIDIA_API_KEY (or VISION_API_KEY).";
  if (reason.includes("no model")) return "No vision model id is configured on the server. Set VISION_MODEL (or NVIDIA_MODEL).";
  return "The vision extraction is temporarily unavailable. The pipeline continues safely — try again later.";
}

function asStringOrNull(v: unknown, maxLen = 300): string | null {
  if (typeof v !== "string") return null;
  const t = v.trim();
  return t ? t.slice(0, maxLen) : null;
}

function asStringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is string => typeof x === "string")
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 20);
}

function asNumberOrNull(v: unknown): number | null {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string") {
    const n = Number(v.replace(/[^\d.\-]/g, ""));
    if (Number.isFinite(n)) return n;
  }
  return null;
}

function normalizeResult(parsed: Record<string, unknown>): ExtractionResult {
  const rawSpecs = (parsed.specs ?? {}) as Record<string, unknown>;
  const confidence = asNumberOrNull(parsed.confidence);
  return {
    product_type: asStringOrNull(parsed.product_type, 120),
    specs: {
      wattage_w: asNumberOrNull(rawSpecs.wattage_w),
      voltage: asStringOrNull(rawSpecs.voltage, 60),
      current: asStringOrNull(rawSpecs.current, 60),
      connectors: asStringArray(rawSpecs.connectors),
      capacity: asStringOrNull(rawSpecs.capacity, 60),
      certifications: asStringArray(rawSpecs.certifications),
    },
    summary: asStringOrNull(parsed.summary, 800),
    next_step: asStringOrNull(parsed.next_step, 300),
    confidence: confidence === null ? null : Math.min(1, Math.max(0, confidence)),
    status: "ok",
  };
}

function parseModelJson(raw: string): ExtractionResult | null {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return normalizeResult(JSON.parse(match[0]) as Record<string, unknown>);
  } catch {
    return null;
  }
}

function buildPrompt(instruction: string | undefined, hasImages: boolean): string {
  const base = `You are the vision & reasoning extraction layer for Manzo Global Enterprise, a B2B electronics trading company. You handle ALL electrical and electronic goods: adapters, power banks, chargers, cables, earphones and audio gear, wall holders/brackets, lighting, switches, appliances, boards, batteries, modules, and general electronics.

Task: ${instruction && instruction.trim() ? instruction.trim() : "Inspect the provided sources, extract the key hardware specifications, summarize the product, and suggest the single best next step for our sourcing/sales workflow."}

Work through the steps in order: (1) inspect the source material, (2) extract key specs, (3) summarize, (4) suggest the next step. For comparison requests, put the comparison into "summary".

Return STRICT JSON only — no markdown, no prose outside JSON. Use this exact schema with these types (types/placeholders, never sample values). If a field is missing or unreadable, use null (arrays: empty []):
{"product_type":"string|null","specs":{"wattage_w":"number|null","voltage":"string|null","current":"string|null","connectors":["string"],"capacity":"string|null","certifications":["string"]},"summary":"string|null","next_step":"string|null","confidence":"number|null","status":"ok"}

Never invent values. wattage_w is the number in watts. confidence is 0.0-1.0. status is always "ok" in your reply; the caller handles failures.`;
  return hasImages
    ? `${base}\n\nOne or more images are attached. Read labels, packaging text, model numbers and certification marks in the images.`
    : base;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 200, headers: corsHeaders });
  }
  const respond = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });

  try {
    if (req.method !== "POST") {
      return respond({ error: "Use POST" }, 405);
    }
    const input = await req.json() as { images?: unknown; text?: unknown; instruction?: unknown };
    const images = Array.isArray(input.images)
      ? input.images.filter((x): x is string => typeof x === "string" && x.trim().length > 0).slice(0, MAX_IMAGES)
      : [];
    const text = typeof input.text === "string" ? input.text.slice(0, 8000) : "";
    const instruction = typeof input.instruction === "string" ? input.instruction.slice(0, 1000) : undefined;

    if (images.length === 0 && !text.trim()) {
      return respond({ error: "Provide at least one image or some text to analyze" }, 400);
    }

    // Layer model id comes strictly from the environment (VISION_MODEL
    // or NVIDIA_MODEL). It is never invented here, so a wrong slug
    // surfaces as a clean 404 fallback instead of a silent guess.

    const apiKey = Deno.env.get("VISION_API_KEY") ?? Deno.env.get("NVIDIA_API_KEY") ?? "";
    const model = (Deno.env.get("VISION_MODEL") ?? Deno.env.get("NVIDIA_MODEL") ?? "").trim();
    const baseUrl = (Deno.env.get("VISION_BASE_URL") ?? Deno.env.get("NVIDIA_BASE_URL") ?? NVIDIA_BASE_URL).replace(/\/$/, "");

    if (!apiKey) {
      return respond({ extraction: fallback("no api key configured"), reason: fallbackReason("no api key") });
    }
    if (!model) {
      return respond({ extraction: fallback("no model configured"), reason: fallbackReason("no model") });
    }

    const content: Array<Record<string, unknown>> = [
      { type: "text", text: buildPrompt(instruction, images.length > 0) },
    ];
    if (text.trim()) content.push({ type: "text", text: `Text source:\n${text.trim()}` });
    for (const url of images) content.push({ type: "image_url", image_url: { url } });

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
          max_tokens: 700,
        }),
        signal: controller.signal,
      });
    } catch {
      clearTimeout(timer);
      return respond({ extraction: fallback("upstream timeout or network error"), reason: fallbackReason("upstream timeout or network error") });
    }
    clearTimeout(timer);

    if (!res.ok) {
      return respond({ extraction: fallback(`upstream error ${res.status}`), reason: fallbackReason(`upstream error ${res.status}`) });
    }
    const body = await res.json().catch(() => null) as { choices?: Array<{ message?: { content?: string } }> } | null;
    const raw = body?.choices?.[0]?.message?.content ?? "";
    const extraction = parseModelJson(raw);
    if (!extraction) {
      return respond({ extraction: fallback("unparseable model output"), reason: fallbackReason("unparseable model output") });
    }
    return respond({ extraction });
  } catch (err) {
    const message = err instanceof Error ? err.message : "extraction failed";
    return respond({ error: message, extraction: fallback(message) });
  }
});
