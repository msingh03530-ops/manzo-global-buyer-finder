// CFO Gatekeeper client: posts invoice images / text to the cfo-gatekeeper
// server route and returns its gate decision. No keys in the browser —
// the server reads them from environment variables. A "fallback"
// status is surfaced as a HOLD verdict so the UI never breaks.

const FN_URL = '/api';
const FN_HEADERS = { 'Content-Type': 'application/json' };

export interface GateAmount {
  label: string;
  amount: string | null;
  currency: string | null;
}

export interface GateResult {
  verdict: 'CLEAR' | 'HOLD' | 'ESCALATE_TO_FOUNDER';
  risk_score: number | null;
  amounts_found: GateAmount[];
  totals: string | null;
  dates: string[];
  mismatches: string[];
  hidden_charges: string[];
  quote_vs_spec: string | null;
  margin_note: string | null;
  gate_note: string | null;
  status: 'ok' | 'fallback';
}

export async function runGatekeeper(images: string[], text: string, question: string): Promise<GateResult> {
  const res = await fetch(`${FN_URL}/cfo-gatekeeper`, {
    method: 'POST',
    headers: FN_HEADERS,
    body: JSON.stringify({ images, text, question }),
  });
  const body = await res.json().catch(() => ({}) as { result?: GateResult; reason?: string; error?: string });
  if (body.result?.status === 'fallback') {
    return { ...body.result, gate_note: body.reason ?? body.result.gate_note };
  }
  if (!res.ok || body.error) throw new Error(body.error || `Gatekeeper failed (${res.status})`);
  if (!body.result) throw new Error('Unexpected gatekeeper response');
  return body.result;
}
