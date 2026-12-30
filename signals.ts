// Jasoos agent client: scan a company for public signals and read/write
// tracked-email stats. Signals scan reuses the live-search edge function
// (mode: 'signals'); tracking rows come from the track-email function.

import { supabase } from '@/lib/supabase';

const FN_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`;
const FN_HEADERS = {
  Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
  'Content-Type': 'application/json',
};

export type SignalKind = 'funding' | 'hiring' | 'website_change' | 'address_change' | 'social' | 'activity' | 'email_open' | 'email_click';
export type SignalSeverity = 'info' | 'watch' | 'alert';

export interface LeadSignal {
  id: string;
  lead_id: string;
  company_name: string;
  kind: SignalKind;
  severity: SignalSeverity;
  title: string;
  detail: string;
  source: string;
  url: string;
  is_read: boolean;
  created_at: string;
}

export interface ScanSignal {
  kind: SignalKind;
  severity: SignalSeverity;
  title: string;
  detail: string;
  source: string;
  url: string;
}

export interface TrackingInfo {
  id: string;
  open_count: number;
  clicked_at: string | null;
  opened_at: string | null;
  click_count: number;
  last_event_at: string;
}

export async function scanCompanySignals(companyName: string, providerKey: string | null): Promise<ScanSignal[]> {
  const res = await fetch(`${FN_URL}/live-search`, {
    method: 'POST',
    headers: FN_HEADERS,
    body: JSON.stringify({ mode: 'signals', query: companyName, apiKey: providerKey }),
  });
  const body = await res.json().catch(() => ({}) as { signals?: ScanSignal[]; error?: string });
  if (!res.ok || body.error) throw new Error(body.error || `Signal scan failed (${res.status})`);
  if (!Array.isArray(body.signals)) throw new Error('Unexpected signal scan response');
  return body.signals;
}

export async function fetchSignalsForLead(leadId: string): Promise<LeadSignal[]> {
  const { data, error } = await supabase
    .from('lead_signals')
    .select('*')
    .eq('lead_id', leadId)
    .order('created_at', { ascending: false })
    .limit(50);
  if (error) throw new Error('Could not load saved signals');
  return (data ?? []) as LeadSignal[];
}

export async function persistSignals(leadId: string, companyName: string, signals: ScanSignal[]): Promise<void> {
  const rows = signals.map((s) => ({
    lead_id: leadId,
    company_name: companyName,
    kind: s.kind,
    severity: s.severity,
    title: s.title,
    detail: s.detail,
    source: s.source,
    url: s.url,
  }));
  const { error } = await supabase.from('lead_signals').insert(rows);
  if (error) throw new Error('Could not store scanned signals');
}

export async function markSignalsRead(leadId: string): Promise<void> {
  await supabase.from('lead_signals').update({ is_read: true }).eq('lead_id', leadId).eq('is_read', false);
}

// Creates (or reuses) a tracking row and returns pixel/redirect-wrapped URLs.
export async function createTracking(opts: {
  leadId: string;
  companyName: string;
  recipient: string;
  subject: string;
}): Promise<{ trackId: string; openUrl: string; clickUrl: (dest: string) => string } | null> {
  const res = await fetch(`${FN_URL}/track-email`, {
    method: 'POST',
    headers: FN_HEADERS,
    body: JSON.stringify({ type: 'record', lead_id: opts.leadId, company_name: opts.companyName, recipient: opts.recipient, subject: opts.subject }),
  });
  const body = await res.json().catch(() => ({}) as { id?: string; error?: string });
  if (!res.ok || !body.id) return null;
  const base = `${FN_URL}/track-email`;
  return {
    trackId: body.id,
    openUrl: `${base}?type=open&id=${body.id}`,
    clickUrl: (dest: string) => `${base}?type=click&id=${body.id}&to=${encodeURIComponent(dest)}`,
  };
}

export async function fetchTrackingForLead(leadId: string): Promise<TrackingInfo[]> {
  const { data, error } = await supabase
    .from('email_tracking')
    .select('id, open_count, clicked_at, opened_at, click_count, last_event_at')
    .eq('lead_id', leadId)
    .order('last_event_at', { ascending: false })
    .limit(20);
  if (error) throw new Error('Could not load tracking info');
  return (data ?? []) as TrackingInfo[];
}

export const SIGNAL_KIND_META: Record<SignalKind, { label: string; icon: string; tone: string }> = {
  funding: { label: 'Funding', icon: '💰', tone: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  hiring: { label: 'Hiring', icon: '👥', tone: 'bg-sky-50 text-sky-700 border-sky-200' },
  website_change: { label: 'Website / Expansion', icon: '🌐', tone: 'bg-amber-50 text-amber-700 border-amber-200' },
  address_change: { label: 'Address Change', icon: '📍', tone: 'bg-amber-50 text-amber-700 border-amber-200' },
  social: { label: 'Social', icon: '🔗', tone: 'bg-gray-50 text-gray-700 border-gray-200' },
  activity: { label: 'Activity', icon: '📰', tone: 'bg-yellow-50 text-yellow-800 border-yellow-200' },
  email_open: { label: 'Email Opened', icon: '📬', tone: 'bg-blue-50 text-blue-700 border-blue-200' },
  email_click: { label: 'Link Clicked', icon: '🖱️', tone: 'bg-violet-50 text-violet-700 border-violet-200' },
};
