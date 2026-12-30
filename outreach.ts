// Outreach Agent client: human-approval queue + unsubscribe registry.
// Nothing is ever sent without an explicit Approve click. Email sends go
// through the send-outreach edge function (Resend, key from the vault);
// WhatsApp items open wa.me with a pre-filled message.

import { supabase } from '@/lib/supabase';

const FN_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`;
const FN_HEADERS = {
  Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
  'Content-Type': 'application/json',
};

export type QueueStatus = 'pending' | 'scheduled' | 'sent' | 'skipped' | 'cancelled';
export type QueueChannel = 'email' | 'whatsapp';

export interface QueueItem {
  id: string;
  lead_id: string;
  company_name: string;
  channel: QueueChannel;
  recipient: string;
  subject: string;
  body: string;
  status: QueueStatus;
  scheduled_for: string | null;
  sent_at: string | null;
  created_at: string;
  updated_at: string;
}

export async function fetchQueue(): Promise<QueueItem[]> {
  const { data, error } = await supabase
    .from('outreach_queue')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw new Error('Could not load the outreach queue');
  return (data ?? []) as QueueItem[];
}

// Adds a draft to the queue. Refuses duplicates (an open pending/scheduled
// item for the same lead + channel) and unsubscribed recipients.
export async function enqueueOutreach(input: {
  leadId: string;
  companyName: string;
  channel: QueueChannel;
  recipient: string;
  subject: string;
  body: string;
  scheduledFor?: string | null;
}): Promise<QueueItem> {
  if (input.recipient && input.channel === 'email') {
    const unsubscribed = await isUnsubscribed(input.recipient);
    if (unsubscribed) throw new Error(`${input.recipient} unsubscribed — queuing is blocked`);
  }
  const { data: existing, error: dupErr } = await supabase
    .from('outreach_queue')
    .select('id')
    .eq('lead_id', input.leadId)
    .eq('channel', input.channel)
    .in('status', ['pending', 'scheduled'])
    .maybeSingle();
  if (dupErr) throw new Error('Could not check the queue');
  if (existing) throw new Error('This lead already has a message waiting for approval');

  const { data, error } = await supabase
    .from('outreach_queue')
    .insert({
      lead_id: input.leadId,
      company_name: input.companyName,
      channel: input.channel,
      recipient: input.recipient,
      subject: input.subject,
      body: input.body,
      status: input.scheduledFor ? 'scheduled' : 'pending',
      scheduled_for: input.scheduledFor ?? null,
    })
    .select()
    .maybeSingle();
  if (error || !data) throw new Error('Could not add the message to the queue');
  return data as QueueItem;
}

export async function updateQueueItem(id: string, patch: {
  subject?: string;
  body?: string;
  status?: QueueStatus;
  scheduled_for?: string | null;
}): Promise<void> {
  const { error } = await supabase
    .from('outreach_queue')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id);
  if (error) throw new Error('Could not update the queue item');
}

// Sends an approved email via Resend through the edge function.
export async function sendApprovedEmail(input: {
  queueId: string;
  resendKey: string | null;
  fromEmail: string;
}): Promise<{ sent: true; resendId: string }> {
  const res = await fetch(`${FN_URL}/send-outreach`, {
    method: 'POST',
    headers: FN_HEADERS,
    body: JSON.stringify({ queueId: input.queueId, resendKey: input.resendKey, fromEmail: input.fromEmail }),
  });
  const body = await res.json().catch(() => ({}) as { sent?: boolean; resendId?: string; error?: string });
  if (!res.ok || body.error) throw new Error(body.error || `Send failed (${res.status})`);
  if (!body.sent) throw new Error('Unexpected send response');
  return { sent: true, resendId: body.resendId ?? '' };
}

// --- Unsubscribes ---

export async function isUnsubscribed(email: string): Promise<boolean> {
  if (!email) return false;
  const { data, error } = await supabase
    .from('unsubscribes')
    .select('email')
    .eq('email', email.toLowerCase())
    .maybeSingle();
  if (error) return false;
  return Boolean(data);
}

export async function fetchUnsubscribes(): Promise<Array<{ email: string; company_name: string; created_at: string }>> {
  const { data, error } = await supabase
    .from('unsubscribes')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(200);
  if (error) throw new Error('Could not load the unsubscribe list');
  return data ?? [];
}

export async function addUnsubscribe(email: string, companyName: string): Promise<void> {
  const { error } = await supabase
    .from('unsubscribes')
    .insert({ email: email.toLowerCase().trim(), company_name: companyName });
  if (error) throw new Error('Could not save the unsubscribe entry');
}

export async function removeUnsubscribe(email: string): Promise<void> {
  const { error } = await supabase
    .from('unsubscribes')
    .delete()
    .eq('email', email.toLowerCase().trim());
  if (error) throw new Error('Could not remove the unsubscribe entry');
}
