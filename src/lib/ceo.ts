// CEO agent client: asks the ceo-agent edge function for an executive
// brief built from real DB data. No keys in the browser — the function
// reads them from server environment variables. A "fallback" status is
// surfaced as a normal result so the UI never breaks.

const FN_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`;
const FN_HEADERS = {
  Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
  'Content-Type': 'application/json',
};

export interface CeoOption {
  title: string;
  trade_offs: string;
}

export interface CeoBrief {
  summary: string | null;
  risks: string[];
  options: Array<CeoOption | null>;
  hr_note: string | null;
  cfo_note: string | null;
  manager_note: string | null;
  status: 'ok' | 'fallback';
  reason?: string;
}

export async function fetchCeoBrief(question: string): Promise<CeoBrief> {
  const res = await fetch(`${FN_URL}/ceo-agent`, {
    method: 'POST',
    headers: FN_HEADERS,
    body: JSON.stringify({ question }),
  });
  const body = await res.json().catch(() => ({}) as { brief?: CeoBrief; reason?: string; error?: string });
  if (body.brief?.status === 'fallback') {
    return { ...body.brief, reason: body.reason };
  }
  if (!res.ok || body.error) throw new Error(body.error || `CEO agent failed (${res.status})`);
  if (!body.brief) throw new Error('Unexpected CEO agent response');
  return body.brief;
}
