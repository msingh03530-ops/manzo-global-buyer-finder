// AI Manager client: asks the ai-manager edge function for an orchestration
// plan over the 7-agent pipeline. No keys in the browser — the function
// reads them from server environment variables. A "fallback" status is
// surfaced as a normal result so the UI never breaks.

const FN_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`;
const FN_HEADERS = {
  Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
  'Content-Type': 'application/json',
};

export interface ManagerTask {
  agent: string;
  action: string;
  priority: string;
  why: string;
}

export interface ManagerPlan {
  ordered_tasks: ManagerTask[];
  stuck_jobs: Array<{ job: string; issue: string; reroute: string }>;
  rate_limit_plan: { backoff: string | null; fallback_pool: string | null };
  tool_steps: string[];
  ui_ops: string[];
  patch_suggestions: Array<{ target: string; patch: string }>;
  escalations: Array<{ to: string; what: string }>;
  manager_note: string | null;
  status: 'ok' | 'fallback';
}

export async function fetchManagerPlan(goal: string): Promise<ManagerPlan> {
  const res = await fetch(`${FN_URL}/ai-manager`, {
    method: 'POST',
    headers: FN_HEADERS,
    body: JSON.stringify({ goal }),
  });
  const body = await res.json().catch(() => ({}) as { plan?: ManagerPlan; reason?: string; error?: string });
  if (body.plan?.status === 'fallback') {
    return { ...body.plan, manager_note: body.reason ?? body.plan.manager_note };
  }
  if (!res.ok || body.error) throw new Error(body.error || `AI Manager failed (${res.status})`);
  if (!body.plan) throw new Error('Unexpected AI Manager response');
  return body.plan;
}
