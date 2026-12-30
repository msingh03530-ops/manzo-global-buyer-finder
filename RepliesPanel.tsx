import { useEffect, useState } from 'react';
import { Inbox, Flame, Tags, Ban, FileText, DollarSign, HelpCircle, Loader2, Trash2, AlertTriangle, Send } from 'lucide-react';
import { fetchReplies, processReply, type InboundReply, type ReplyClass } from '@/lib/replies';

interface Props {
  leads: Array<{ id: string; companyName: string; contactEmail: string }>;
  onProcessed: () => void;
}

const CLASS_META: Record<ReplyClass, { label: string; icon: typeof Flame; tone: string }> = {
  interested: { label: 'Interested', icon: Flame, tone: 'bg-orange-50 text-orange-700 border-orange-200' },
  catalog_request: { label: 'Send Catalog', icon: FileText, tone: 'bg-sky-50 text-sky-700 border-sky-200' },
  pricing_inquiry: { label: 'Price / MOQ Inquiry', icon: DollarSign, tone: 'bg-yellow-50 text-yellow-800 border-yellow-300' },
  stop: { label: 'Stop / Unsubscribe', icon: Ban, tone: 'bg-red-50 text-red-600 border-red-200' },
  other: { label: 'Unclassified', icon: HelpCircle, tone: 'bg-gray-100 text-gray-500 border-gray-200' },
};

export default function RepliesPanel({ leads, onProcessed }: Props) {
  const [replies, setReplies] = useState<InboundReply[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sender, setSender] = useState('');
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [leadMatch, setLeadMatch] = useState('');
  const [result, setResult] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setReplies(await fetchReplies());
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load replies');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const submit = async () => {
    setError(null);
    setResult(null);
    if (!sender.trim() || !(body.trim() || subject.trim())) {
      setError('Enter at least the sender and some reply text.');
      return;
    }
    setBusy(true);
    try {
      const matched = leads.find((l) => l.id === leadMatch);
      const out = await processReply({
        sender: sender.trim(),
        subject: subject.trim(),
        body: body.trim(),
        leadId: matched?.id,
        companyName: matched?.companyName,
      });
      setResult(`Classified as "${CLASS_META[out.classification].label}" — ${out.action}.`);
      setSender(''); setSubject(''); setBody(''); setLeadMatch('');
      await load();
      onProcessed();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Processing failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-gray-900">Reply Agent — Inbound Inbox</h2>
          <p className="text-sm text-gray-500 mt-0.5">
            Replies are classified by keyword rules: Interested, Send Catalog, Price/MOQ Inquiry, or Stop. Actions run automatically — drafts still wait for your approval.
          </p>
        </div>
        <button
          onClick={() => void load()}
          className="flex items-center gap-1.5 text-xs font-semibold text-gray-600 bg-white border border-gray-200 hover:border-yellow-400 px-3 py-2 rounded-xl transition-colors"
        >
          <Loader2 size={13} className={loading ? 'animate-spin' : 'opacity-40'} /> Refresh
        </button>
      </div>

      <div className="bg-white border border-gray-200 rounded-2xl p-4 flex flex-col gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-400">Process a reply (or point your mail webhook here)</h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            value={sender}
            onChange={(e) => setSender(e.target.value)}
            placeholder="Sender email (who replied)"
            className="px-3 py-2 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100"
          />
          <select
            value={leadMatch}
            onChange={(e) => setLeadMatch(e.target.value)}
            className="px-3 py-2 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100"
          >
            <option value="">Match to saved lead (optional)</option>
            {leads.map((l) => (
              <option key={l.id} value={l.id}>{l.companyName} ({l.contactEmail})</option>
            ))}
          </select>
        </div>
        <input
          value={subject}
          onChange={(e) => setSubject(e.target.value)}
          placeholder="Subject (optional)"
          className="px-3 py-2 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100"
        />
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          rows={3}
          placeholder="Paste the reply text here…"
          className="px-3 py-2 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 resize-none"
        />
        <div className="flex items-center gap-2">
          <button
            onClick={() => void submit()}
            disabled={busy}
            className="flex items-center gap-1.5 text-xs font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 px-4 py-2 rounded-xl transition-colors disabled:opacity-50"
          >
            {busy ? <Loader2 size={13} className="animate-spin" /> : <Send size={13} />} Classify & Process
          </button>
          {result && <span className="text-[11px] font-medium text-emerald-700">{result}</span>}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-xl px-4 py-3">
          <AlertTriangle size={15} className="shrink-0 mt-0.5" /> {error}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-14 text-gray-500 gap-3">
          <Loader2 size={20} className="animate-spin" /> <span className="text-sm">Loading replies…</span>
        </div>
      ) : replies.length === 0 ? (
        <div className="bg-white border border-dashed border-gray-300 rounded-2xl py-14 flex flex-col items-center text-center px-6">
          <span className="flex items-center justify-center w-14 h-14 rounded-2xl bg-yellow-50 text-yellow-500 mb-4">
            <Inbox size={26} />
          </span>
          <h3 className="font-semibold text-gray-900">No replies yet</h3>
          <p className="text-sm text-gray-500 mt-1 max-w-sm">
            When a buyer answers your outreach, process it above — the agent sorts it and takes the right follow-up action.
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {replies.map((r) => {
            const meta = CLASS_META[r.classification];
            const Icon = meta.icon;
            return (
              <div key={r.id} className="bg-white border border-gray-200 rounded-2xl p-4 flex flex-col gap-2">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full border ${meta.tone}`}>
                        <Icon size={11} /> {meta.label}
                      </span>
                      {r.is_hot && (
                        <span className="flex items-center gap-1 text-[11px] font-bold uppercase text-orange-600">
                          <Flame size={11} /> Hot lead
                        </span>
                      )}
                      <span className="text-sm font-semibold text-gray-900">{r.company_name || r.sender}</span>
                    </div>
                    <div className="text-[11px] text-gray-400 mt-0.5 truncate">{r.sender} · {new Date(r.created_at).toLocaleString()}</div>
                  </div>
                  <button
                    onClick={() => void (async () => {
                      const { deleteReply } = await import('@/lib/replies');
                      await deleteReply(r.id);
                      await load();
                    })()}
                    className="p-1.5 rounded-lg text-gray-300 hover:text-red-500 hover:bg-red-50 transition-colors shrink-0"
                    title="Remove this reply"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
                {r.subject && <div className="text-sm font-medium text-gray-800">{r.subject}</div>}
                <p className="text-xs text-gray-600 whitespace-pre-wrap line-clamp-3">{r.body}</p>
                <div className="text-[11px] font-medium text-gray-500 flex items-center gap-1.5">
                  <Tags size={11} className="text-gray-400" /> Agent action: {r.action_taken}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
