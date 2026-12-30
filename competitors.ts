// Competitor Agent client: scan a lead's market for public competitor
// pages/posts and engagement signals, and keep past snapshots.

import { supabase } from '@/lib/supabase';

const FN_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/live-search`;
const FN_HEADERS = {
  Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
  'Content-Type': 'application/json',
};

export interface CompetitorItem {
  name: string;
  domain: string;
  url: string;
  description: string;
  source: string;
  engagement: {
    posts: Array<{ title: string; url: string; snippet: string }>;
    signals: string[];
    hasSocial: boolean;
    hasNews: boolean;
  };
}

export interface CompetitorSnapshot {
  id: string;
  lead_id: string;
  company_name: string;
  query: string;
  results: CompetitorItem[];
  created_at: string;
}

export async function scanCompetitors(companyName: string, industry: string, country: string, providerKey: string | null): Promise<CompetitorItem[]> {
  const parts = [companyName, industry, country].filter(Boolean).join(' ');
  const res = await fetch(FN_URL, {
    method: 'POST',
    headers: FN_HEADERS,
    body: JSON.stringify({ mode: 'competitors', query: parts, apiKey: providerKey }),
  });
  const body = await res.json().catch(() => ({}) as { competitors?: CompetitorItem[]; error?: string });
  if (!res.ok || body.error) throw new Error(body.error || `Competitor scan failed (${res.status})`);
  if (!Array.isArray(body.competitors)) throw new Error('Unexpected competitor scan response');
  return body.competitors;
}

export async function saveSnapshot(leadId: string, companyName: string, query: string, results: CompetitorItem[]): Promise<void> {
  const { error } = await supabase.from('competitor_snapshots').insert({
    lead_id: leadId,
    company_name: companyName,
    query,
    results,
  });
  if (error) throw new Error('Could not save the competitor snapshot');
}

export async function fetchSnapshots(leadId: string): Promise<CompetitorSnapshot[]> {
  const { data, error } = await supabase
    .from('competitor_snapshots')
    .select('*')
    .eq('lead_id', leadId)
    .order('created_at', { ascending: false })
    .limit(10);
  if (error) throw new Error('Could not load competitor snapshots');
  return (data ?? []) as CompetitorSnapshot[];
}
