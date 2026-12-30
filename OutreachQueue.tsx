import { useEffect, useMemo, useState } from 'react';
import {
  Send, Loader2, Check, X, Clock, Pencil, SkipForward, AlertTriangle,
  Mail, MessageCircle, Ban, Inbox, ShieldCheck,
} from 'lucide-react';
import {
  fetchQueue, updateQueueItem, sendApprovedEmail, fetchUnsubscribes, addUnsubscribe, removeUnsubscribe,
  type QueueItem, type QueueChannel,
} from '@/lib/outreach';
import { whatsappUrl } from '@/lib/pitch';

interface Props {
  resendKey: string | null;
  fromEmail: string;
}

const STATUS_BADGE: Record<QueueItem['status'], string> = {
  pending: 'bg-yellow-50 text-yellow-800 border-yellow-300',
  scheduled: 'bg-sky-50 text-sky-700 border-sky-200',
  sent: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  skipped: 'bg-gray-100 text-gray-500 border-gray-200',
  cancelled: 'bg-red-50 text-red-600 border-red-200',
};

function whenLabel(iso: string): string {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

export default function OutreachQueue({ resendKey, fromEmail }: Props) {
  const [items, setItems] = useState<QueueItem[]>([]);
  const [unsubs, setUnsubs] = useState<Array<{ email: string; company_name: string; created_at: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<QueueItem | null>(null);
  const [editSubject, setEditSubject] = useState('');
  const [editBody, setEditBody] = useState('');
  const [scheduling, setScheduling] = useState<QueueItem | null>(null);
  const [scheduleAt, setScheduleAt] = useState('');
  const [unsubDraft, setUnsubDraft] = useState('');

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const [q, u] = await Promise.all([fetchQueue(), fetchUnsubscribes()]);
      setItems(q);
      setUnsubs(u);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the queue');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const active = useMemo(() => items.filter((i) => i.status === 'pending' || i.status === 'scheduled'), [items]);
  const history = useMemo(() => items.filter((i) => i.status !== 'pending' && i.status !== 'scheduled'), [items]);
  const dueNow = active.filter((i) => i.status === 'scheduled' && i.scheduled_for && new Date(i.scheduled_for) <= new Date());

  const withBusy = async (id: string, fn: () => Promise<void>) => {
    setBusyId(id);
    setError(null);
    try { await fn(); } catch (err) { setError(err instanceof Error ? err.message : 'Action failed'); } finally { setBusyId(null); }
  };

  const approve = (item: QueueItem) => withBusy(item.id, async () => {
    if (item.channel === 'whatsapp') {
      // Direct send: opens WhatsApp with the approved message. Mark sent
      // first so the item can never be approved twice.
      await updateQueueItem(item.id, { status: 'sent' });
      window.open(whatsappUrl(item.recipient, item.body), '_blank', 'noreferrer');
    } else {
      await sendApprovedEmail({ queueId: item.id, resendKey, fromEmail });
    }
    await load();
  });

  const skip = (item: QueueItem) => withBusy(item.id, async () => {
    await updateQueueItem(item.id, { status: 'skipped' });
    await load();
  });

  const cancel = (item: QueueItem) => withBusy(item.id, async () => {
    await updateQueueItem(item.id, { status: 'cancelled' });
    await load();
  });

  const schedule = (item: QueueItem, at: string) => withBusy(item.id, async () => {
    await updateQueueItem(item.id, { status: 'scheduled', scheduled_for: new Date(at).toISOString() });
    setScheduling(null);
    await load();
  });

  const saveEdit = () => {
    if (!editing) return;
    void withBusy(editing.id, async () => {
      await updateQueueItem(editing.id, { subject: editSubject, body: editBody });
      setEditing(null);
      await load();
    });
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-gray-900">Outreach Agent — Approval Queue</h1>
          <p className="text-sm text-gray-500 mt-1">
            Nothing sends without your approval. Approve, edit, skip, schedule, or cancel each message.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className={`flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-full border ${resendKey ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-gray-50 text-gray-500 border-gray-200'}`}>
            <ShieldCheck size={12} /> {resendKey ? 'Resend connected — email sends directly' : 'No Resend key — email opens as mailto:'}
          </span>
          <button
            onClick={() => void load()}
            className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 bg-white border border-gray-200 hover:border-yellow-400 px-3 py-2 rounded-xl transition-colors"
          >
            <Loader2 size={13} className={loading ? 'animate-spin' : 'opacity-40'} /> Refresh
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-xl px-4 py-3">
          <AlertTriangle size={15} className="shrink-0 mt-0.5" /> {error}
        </div>
      )}

      <div className="bg-white border border-gray-200 rounded-2xl p-4">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2">Do-not-contact list (unsubscribes)</h3>
        <p className="text-[11px] text-gray-400 mb-3">Queued and approved sends to these addresses are always blocked.</p>
        <div className="flex gap-2">
          <input
            value={unsubDraft}
            onChange={(e) => setUnsubDraft(e.target.value)}
            placeholder="Add an email that opted out"
            className="flex-1 px-3 py-2 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100"
          />
          <button
            onClick={() => {
              const email = unsubDraft.trim();
              if (!email) return;
              void withBusy(`unsub-${email}`, async () => {
                await addUnsubscribe(email, '');
                setUnsubDraft('');
                await load();
              });
            }}
            disabled={!unsubDraft.trim() || busyId === `unsub-${unsubDraft.trim()}`}
            className="px-4 py-2 text-xs font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 rounded-xl transition-colors disabled:opacity-40"
          >
            Block
          </button>
        </div>
        {unsubs.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-3">
            {unsubs.map((u) => (
              <span key={u.email} className="flex items-center gap-1.5 text-[11px] font-medium text-red-700 bg-red-50 border border-red-200 px-2 py-1 rounded-full">
                <Ban size={11} /> {u.email}
                <button onClick={() => void withBusy(`unsub-${u.email}`, async () => { await removeUnsubscribe(u.email); await load(); })} className="text-red-400 hover:text-red-700" title="Allow again">
                  <X size={11} />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-20 text-gray-500 gap-3">
          <Loader2 size={20} className="animate-spin" /> <span className="text-sm">Loading the queue…</span>
        </div>
      ) : active.length === 0 ? (
        <div className="bg-white border border-dashed border-gray-300 rounded-2xl py-16 flex flex-col items-center text-center px-6">
          <span className="flex items-center justify-center w-14 h-14 rounded-2xl bg-yellow-50 text-yellow-500 mb-4">
            <Inbox size={26} />
          </span>
          <h3 className="font-semibold text-gray-900">The approval queue is empty</h3>
          <p className="text-sm text-gray-500 mt-1 max-w-sm">
            Draft a message on any saved lead and choose "Send for approval" — it will land here before anything goes out.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {dueNow.length > 0 && (
            <div className="flex items-center gap-2 bg-sky-50 border border-sky-200 text-sky-800 text-xs rounded-xl px-3 py-2.5">
              <Clock size={13} /> {dueNow.length} scheduled message{dueNow.length > 1 ? 's are' : ' is'} due — review and approve below.
            </div>
          )}
          {active.map((item) => {
            const busy = busyId === item.id;
            const isDue = item.status === 'scheduled' && item.scheduled_for && new Date(item.scheduled_for) <= new Date();
            return (
              <div key={item.id} className="bg-white border border-gray-200 rounded-2xl p-4 flex flex-col gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full border ${STATUS_BADGE[item.status]}`}>
                        {item.channel === 'email' ? <Mail size={11} /> : <MessageCircle size={11} />}
                        {item.status}{isDue ? ' · due now' : ''}
                      </span>
                      <span className="text-sm font-semibold text-gray-900">{item.company_name}</span>
                    </div>
                    <div className="text-xs text-gray-500 mt-1 truncate">
                      {item.channel === 'email' ? item.recipient : `+${item.recipient}`}
                      {item.status === 'scheduled' && item.scheduled_for && ` · scheduled for ${whenLabel(item.scheduled_for)}`}
                    </div>
                  </div>
                  <span className="text-[11px] text-gray-400 shrink-0">{whenLabel(item.created_at)}</span>
                </div>

                {item.subject && <div className="text-sm font-medium text-gray-800">{item.subject}</div>}
                <pre className="text-xs text-gray-600 whitespace-pre-wrap leading-relaxed bg-gray-50 border border-gray-100 rounded-xl px-3 py-2.5 max-h-40 overflow-y-auto">{item.body}</pre>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    onClick={() => void approve(item)}
                    disabled={busy}
                    className="flex items-center gap-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 px-4 py-2 rounded-xl transition-colors disabled:opacity-50"
                  >
                    {busy ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />}
                    {item.channel === 'email' ? 'Approve & Send Email' : 'Approve & Open WhatsApp'}
                  </button>
                  <button
                    onClick={() => { setEditing(item); setEditSubject(item.subject); setEditBody(item.body); }}
                    className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 bg-white border border-gray-200 hover:border-yellow-400 px-3.5 py-2 rounded-xl transition-colors"
                  >
                    <Pencil size={13} /> Edit
                  </button>
                  <button
                    onClick={() => { setScheduling(item); setScheduleAt(''); }}
                    className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 bg-white border border-gray-200 hover:border-yellow-400 px-3.5 py-2 rounded-xl transition-colors"
                  >
                    <Clock size={13} /> Schedule
                  </button>
                  <button
                    onClick={() => void skip(item)}
                    className="flex items-center gap-1.5 text-xs font-semibold text-gray-500 bg-white border border-gray-200 hover:border-gray-300 px-3.5 py-2 rounded-xl transition-colors"
                  >
                    <SkipForward size={13} /> Skip
                  </button>
                  <button
                    onClick={() => void cancel(item)}
                    className="flex items-center gap-1.5 text-xs font-semibold text-red-600 bg-red-50 hover:bg-red-100 px-3.5 py-2 rounded-xl transition-colors"
                  >
                    <X size={13} /> Cancel
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {history.length > 0 && (
        <div className="bg-white border border-gray-200 rounded-2xl p-4">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-3">History</h3>
          <div className="flex flex-col gap-2">
            {history.slice(0, 20).map((item) => (
              <div key={item.id} className="flex items-center gap-2.5 text-xs">
                <span className={`flex items-center gap-1 font-bold uppercase px-2 py-0.5 rounded-full border ${STATUS_BADGE[item.status]}`}>
                  {item.status === 'sent' ? <Check size={10} /> : null} {item.status}
                </span>
                <span className="font-semibold text-gray-800">{item.company_name}</span>
                <span className="text-gray-400 truncate hidden sm:inline">
                  {item.channel === 'email' ? item.recipient : `+${item.recipient}`}
                </span>
                <span className="ml-auto text-gray-400 shrink-0">
                  {item.sent_at ? whenLabel(item.sent_at) : whenLabel(item.updated_at)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setEditing(null)} />
          <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl p-5 flex flex-col gap-3 max-h-[85vh] overflow-y-auto">
            <h3 className="text-sm font-bold text-gray-900">Edit before approval — {editing.company_name}</h3>
            {editing.channel === 'email' && (
              <label className="flex flex-col gap-1.5">
                <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Subject</span>
                <input
                  value={editSubject}
                  onChange={(e) => setEditSubject(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100"
                />
              </label>
            )}
            <label className="flex flex-col gap-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Message</span>
              <textarea
                value={editBody}
                onChange={(e) => setEditBody(e.target.value)}
                rows={10}
                className="w-full px-3 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 resize-none leading-relaxed"
              />
            </label>
            <div className="flex gap-2 justify-end">
              <button onClick={() => setEditing(null)} className="px-4 py-2 text-sm font-medium text-gray-600 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors">
                Cancel
              </button>
              <button onClick={saveEdit} className="px-4 py-2 text-sm font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 rounded-xl transition-colors">
                Save changes
              </button>
            </div>
          </div>
        </div>
      )}

      {scheduling && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setScheduling(null)} />
          <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl p-5 flex flex-col gap-3">
            <h3 className="text-sm font-bold text-gray-900">Schedule for later — {scheduling.company_name}</h3>
            <input
              type="datetime-local"
              value={scheduleAt}
              onChange={(e) => setScheduleAt(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100"
            />
            <p className="text-[11px] text-gray-400">Scheduled messages wait in the queue until you approve them — nothing auto-sends.</p>
            <div className="flex gap-2 justify-end">
              <button onClick={() => setScheduling(null)} className="px-4 py-2 text-sm font-medium text-gray-600 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 transition-colors">
                Cancel
              </button>
              <button
                onClick={() => void schedule(scheduling, scheduleAt)}
                disabled={!scheduleAt || busyId === scheduling.id}
                className="px-4 py-2 text-sm font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 rounded-xl transition-colors disabled:opacity-40"
              >
                Set schedule
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
