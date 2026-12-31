// AI HR client: asks the ai-hr edge function for SOP drafts, prompt lint,
// agent coaching, role checks and clean templates. No keys in the browser —
// the function reads them from server environment variables. A "fallback"
// status is surfaced as a normal result so the UI never breaks.

const FN_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`;
const FN_HEADERS = {
  Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
  'Content-Type': 'application/json',
};

export interface HrSop {
  title: string;
  rules: string[];
}

export interface HrReview {
  sop_drafts: HrSop[];
  prompt_lint: { issues: string[]; tone_note: string | null; version_note: string | null };
  agent_coaching: Array<{ agent: string; feedback: string; retry_rule: string }>;
  role_checks: Array<{ task: string; suggested_agent: string; rationale: string }>;
  templates: Array<{ name: string; body: string }>;
  hr_note: string | null;
  status: 'ok' | 'fallback';
}

export async function fetchHrReview(focus: string, promptText: string, draft: string): Promise<HrReview> {
  const res = await fetch(`${FN_URL}/ai-hr`, {
    method: 'POST',
    headers: FN_HEADERS,
    body: JSON.stringify({ focus, prompt_text: promptText, draft }),
  });
  const body = await res.json().catch(() => ({}) as { review?: HrReview; reason?: string; error?: string });
  if (body.review?.status === 'fallback') {
    return { ...body.review, hr_note: body.reason ?? body.review.hr_note };
  }
  if (!res.ok || body.error) throw new Error(body.error || `AI HR failed (${res.status})`);
  if (!body.review) throw new Error('Unexpected AI HR response');
  return body.review;
}
