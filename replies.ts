// Reply Agent client: read classified inbound replies and classify/
// process a reply through the reply-webhook edge function.

import { supabase } from '@/lib/supabase';

const FN_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1`;
const FN_HEADERS = {
  Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
  'Content-Type': 'application/json',
};

export type ReplyClass = 'interested' | 'catalog_request' | 'pricing_inquiry' | 'stop' | 'other';

export interface InboundReply {
  id: string;
  sender: string;
  lead_id: string;
  company_name: string;
  subject: string;
  body: string;
  classification: ReplyClass;
  is_hot: boolean;
  action_taken: string;
  created_at: string;
}

export async function fetchReplies(): Promise<InboundReply[]> {
  const { data, error } = await supabase
    .from('inbound_replies')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw new Error('Could not load replies');
  return (data ?? []) as InboundReply[];
}

export async function processReply(input: {
  sender: string;
  subject: string;
  body: string;
  leadId?: string;
  companyName?: string;
}): Promise<{ classification: ReplyClass; action: string; hot: boolean }> {
  const res = await fetch(`${FN_URL}/reply-webhook`, {
    method: 'POST',
    headers: FN_HEADERS,
    body: JSON.stringify({
      sender: input.sender,
      subject: input.subject,
      body: input.body,
      leadId: input.leadId,
      companyName: input.companyName,
    }),
  });
  const body = await res.json().catch(() => ({}) as { classification?: ReplyClass; action?: string; hot?: boolean; error?: string });
  if (!res.ok || body.error) throw new Error(body.error || `Classification failed (${res.status})`);
  return {
    classification: body.classification ?? 'other',
    action: body.action ?? 'logged',
    hot: Boolean(body.hot),
  };
}

export async function deleteReply(id: string): Promise<void> {
  const { error } = await supabase.from('inbound_replies').delete().eq('id', id);
  if (error) throw new Error('Could not remove the reply');
}
