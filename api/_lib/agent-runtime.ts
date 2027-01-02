// Shared server-side runtime for the AI agent API routes. Keys come from
// process.env (Vercel environment) only — never from the browser.

export type RequestLike = {
  method?: string;
  body?: unknown;
};

export type ResponseLike = {
  status: (code: number) => ResponseLike;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
};

export const corsHeaders: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Apikey',
};

export function send(res: ResponseLike, status: number, body: unknown): void {
  Object.entries(corsHeaders).forEach(([name, value]) => res.setHeader(name, value));
  res.status(status).json(body);
}

export function bodyOf(req: RequestLike): Record<string, unknown> {
  if (req.body && typeof req.body === 'object') return req.body as Record<string, unknown>;
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body) as Record<string, unknown>; } catch { return {}; }
  }
  return {};
}

export function env(name: string): string {
  return (process.env[name] ?? '').trim();
}

// DB snapshot access: prefer the service role key when present in the Vercel
// environment, otherwise fall back to the public anon key (this app is
// single-tenant; its policies grant anon full access).
export function supabaseEnv(): { url: string; key: string } {
  const url = env('SUPABASE_URL') || env('VITE_SUPABASE_URL');
  const key = env('SUPABASE_SERVICE_ROLE_KEY') || env('VITE_SUPABASE_ANON_KEY') || env('SUPABASE_ANON_KEY');
  return { url, key };
}

export async function rows(table: string, select: string, limit: number): Promise<Array<Record<string, unknown>>> {
  const { url, key } = supabaseEnv();
  if (!url || !key) return [];
  try {
    const res = await fetch(`${url}/rest/v1/${table}?select=${encodeURIComponent(select)}&limit=${limit}`, {
      headers: { apikey: key, Authorization: `Bearer ${key}` },
    });
    if (!res.ok) return [];
    const data = await res.json() as unknown;
    return Array.isArray(data) ? (data as Array<Record<string, unknown>>) : [];
  } catch {
    return [];
  }
}

export async function callChat(opts: {
  baseUrl: string;
  apiKey: string;
  model: string;
  content: unknown;
  temperature: number;
  maxTokens: number;
  timeoutMs?: number;
}): Promise<{ ok: boolean; status: number; raw: string }> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 25000);
  try {
    const res = await fetch(`${opts.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${opts.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: opts.model,
        messages: [{ role: 'user', content: opts.content }],
        temperature: opts.temperature,
        max_tokens: opts.maxTokens,
      }),
      signal: controller.signal,
    });
    if (!res.ok) return { ok: false, status: res.status, raw: '' };
    const body = await res.json().catch(() => null) as { choices?: Array<{ message?: { content?: string } }> } | null;
    return { ok: true, status: res.status, raw: body?.choices?.[0]?.message?.content ?? '' };
  } catch {
    return { ok: false, status: 0, raw: '' };
  } finally {
    clearTimeout(timer);
  }
}

export function parseModelJson<T>(raw: string, normalize: (parsed: Record<string, unknown>) => T): T | null {
  const match = raw.match(/\{[\s\S]*\}/);
  if (!match) return null;
  try {
    return normalize(JSON.parse(match[0]) as Record<string, unknown>);
  } catch {
    return null;
  }
}

export function asStringOrNull(v: unknown, maxLen = 900): string | null {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  return t ? t.slice(0, maxLen) : null;
}

export function asStringList(v: unknown, max = 10): string[] {
  if (!Array.isArray(v)) return [];
  return v.filter((x): x is string => typeof x === 'string').map((s) => s.trim()).filter(Boolean).slice(0, max);
}

export function asNumberOrNull(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v === 'string') {
    const n = Number(v.replace(/[^\d.\-]/g, ''));
    if (Number.isFinite(n)) return n;
  }
  return null;
}

export function asObjects(
  v: unknown,
  keys: Array<[string, number]>,
  max = 8,
): Array<Record<string, string | null>> {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is Record<string, unknown> => typeof x === 'object' && x !== null)
    .map((o) => {
      const out: Record<string, string | null> = {};
      for (const [k, len] of keys) out[k] = asStringOrNull(o[k], len);
      return out;
    })
    .slice(0, max);
}
