// AI Triage client: classify a lead via the ai-triage edge function and
// persist the verdict per lead in the ai_triage table. The NVIDIA key is
// read server-side from environment variables — nothing key-related is
// sent or stored from the browser.

import { supabase } from '@/lib/supabase';

const FN_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`;
const FN_HEADERS = {
  Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
  'Content-Type': 'application/json',
};

export type TriageClass = 'wholesaler' | 'retailer' | 'distributor' | 'other' | 'spam';
export type TriageRoute = 'writer' | 'heavy' | 'skip';

export interface TriageVerdict {
  classification: TriageClass;
  match_probability: number;
  route: TriageRoute;
  safe_to_run: boolean;
  reason: string;
  model: string;
}

export interface TriageRow {
  id: string;
  lead_id: string;
  company_name: string;
  classification: TriageClass;
  match_probability: number;
  route: TriageRoute;
  safe_to_run: boolean;
  reason: string;
  model: string;
  created_at: string;
}

export function triageBadge(probability: number): { label: string; tone: string } | null {
  if (probability >= 0.8) return { label: 'High Potential', tone: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  if (probability >= 0.6) return { label: 'Good Match', tone: 'bg-yellow-50 text-yellow-700 border-yellow-200' };
  if (probability >= 0.35) return { label: 'Weak Match', tone: 'bg-gray-100 text-gray-500 border-gray-200' };
  return { label: 'Low Fit', tone: 'bg-red-50 text-red-600 border-red-200' };
}

export const ROUTE_LABELS: Record<TriageRoute, string> = {
  writer: 'Writer Agent',
  heavy: 'Heavy model',
  skip: 'Skip',
};

export async function classifyLead(input: {
  name: string;
  description: string;
  businessType: string;
  industry: string;
  country: string;
  city: string;
  website: string;
  matchScore: number;
}): Promise<TriageVerdict> {
  const res = await fetch(`${FN_URL}/ai-triage`, {
    method: 'POST',
    headers: FN_HEADERS,
    body: JSON.stringify(input),
  });
  const body = await res.json().catch(() => ({}) as { triage?: TriageVerdict; error?: string });
  if (!res.ok || body.error) throw new Error(body.error || `Triage failed (${res.status})`);
  if (!body.triage?.classification) throw new Error('Unexpected triage response');
  return body.triage;
}

export async function fetchTriageForLead(leadId: string): Promise<TriageRow | null> {
  const { data, error } = await supabase
    .from('ai_triage')
    .select('*')
    .eq('lead_id', leadId)
    .order('created_at', { ascending: false })
    .limit(1);
  if (error) return null;
  const row = data?.[0] as TriageRow | undefined;
  return row ?? null;
}

export async function saveTriage(leadId: string, companyName: string, verdict: TriageVerdict): Promise<void> {
  const { error } = await supabase.from('ai_triage').insert({
    lead_id: leadId,
    company_name: companyName,
    classification: verdict.classification,
    match_probability: verdict.match_probability,
    route: verdict.route,
    safe_to_run: verdict.safe_to_run,
    reason: verdict.reason,
    model: verdict.model,
  });
  if (error) throw new Error('Could not store triage result');
}
