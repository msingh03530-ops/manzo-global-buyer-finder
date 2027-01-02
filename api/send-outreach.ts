// Outreach email sending — sends an APPROVED queue item via Resend.
// RESEND_API_KEY comes from process.env (server environment) only.
import { bodyOf, send, rows, type RequestLike, type ResponseLike } from './_lib/agent-runtime';

const FROM_DEFAULT = 'Manzo Global Enterprise <onboarding@resend.dev>';

export default async function handler(req: RequestLike, res: ResponseLike): Promise<void> {
  if (req.method === 'OPTIONS') { send(res, 200, {}); return; }
  if (req.method !== 'POST') { send(res, 405, { error: 'Use POST' }); return; }
  try {
    const input = bodyOf(req);
    const queueId = typeof input.queueId === 'string' ? input.queueId.trim() : '';
    if (!queueId) { send(res, 400, { error: 'Provide a queueId' }); return; }

    const apiKey = (process.env.RESEND_API_KEY ?? '').trim();
    if (!apiKey) {
      send(res, 200, { error: 'Email sending is not configured on the server. Set RESEND_API_KEY in the server environment.' });
      return;
    }

    const items = await rows('outreach_queue', 'id, lead_id, company_name, channel, recipient, subject, body, status', 200);
    const item = items.find((q) => q.id === queueId);
    if (!item) { send(res, 404, { error: 'Queue item not found' }); return; }
    if (item.channel !== 'email') { send(res, 400, { error: 'Only email items can be sent' }); return; }
    if (item.status !== 'pending' && item.status !== 'scheduled') {
      send(res, 400, { error: `Only pending or scheduled messages can be sent (this one is ${String(item.status)})` });
      return;
    }
    const recipient = String(item.recipient ?? '').trim();
    if (!recipient || !recipient.includes('@')) { send(res, 400, { error: 'This queue item has no valid email recipient' }); return; }

    // Unsubscribe registry is a hard block.
    const subs = await rows('unsubscribes', 'email', 1000);
    if (subs.some((u) => String(u.email ?? '').toLowerCase() === recipient.toLowerCase())) {
      send(res, 400, { error: `${recipient} unsubscribed — sending is blocked` });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 25000);
    let resendRes: Response;
    try {
      resendRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: (process.env.RESEND_FROM ?? '').trim() || FROM_DEFAULT,
          to: [recipient],
          subject: String(item.subject ?? '').slice(0, 200),
          text: String(item.body ?? '').slice(0, 20000),
        }),
        signal: controller.signal,
      });
    } catch {
      send(res, 200, { error: 'Email service timed out. Try again shortly.' });
      return;
    } finally {
      clearTimeout(timer);
    }

    const body = await resendRes.json().catch(() => null) as { id?: string; message?: string } | null;
    if (!resendRes.ok) {
      send(res, 200, { error: `Email service returned ${resendRes.status}${body?.message ? `: ${body.message}` : ''}` });
      return;
    }

    // Mark the item sent (best-effort; failure does not undo the send).
    const { supabaseEnv } = await import('./_lib/agent-runtime');
    const { url, key } = supabaseEnv();
    if (url && key) {
      await fetch(`${url}/rest/v1/outreach_queue?id=eq.${encodeURIComponent(queueId)}`, {
        method: 'PATCH',
        headers: { apikey: key, Authorization: `Bearer ${key}`, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
        body: JSON.stringify({ status: 'sent', sent_at: new Date().toISOString(), updated_at: new Date().toISOString() }),
      }).catch(() => undefined);
    }

    send(res, 200, { sent: true, resendId: body?.id ?? '' });
  } catch (error) {
    send(res, 200, { error: error instanceof Error ? error.message : 'Send failed' });
  }
}
