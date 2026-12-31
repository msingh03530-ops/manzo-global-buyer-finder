import { useEffect, useState } from 'react';
import { Crown, Loader2, RefreshCw, AlertTriangle, Lightbulb, Users, IndianRupee, KanbanSquare, Send } from 'lucide-react';
import { fetchCeoBrief, type CeoBrief } from '@/lib/ceo';
import { getCachedResult } from '@/lib/agentAuto';

export default function CeoPanel() {
  const [brief, setBrief] = useState<CeoBrief | null>(null);
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getCachedResult<CeoBrief>('ceo').then((c) => { if (c) setBrief((prev) => prev ?? c); }).catch(() => undefined);
  }, []);

  const run = async (q: string) => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchCeoBrief(q);
      setBrief(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach the CEO agent. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const fallback = brief?.status === 'fallback';

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900 flex items-center gap-2">
          <Crown size={22} className="text-yellow-600" /> CEO AI Agent
        </h1>
        <p className="text-sm text-gray-500 mt-1 max-w-2xl">
          Escalation-only executive brief. It reads your real data — catalog, orders, outreach queue, email tracking, replies — and returns a summary, risks, and 2–3 options with trade-offs. It never invents numbers.
        </p>
      </div>

      <div className="bg-white border border-gray-200 rounded-2xl p-5 flex flex-col gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Your question (optional)</span>
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !loading) void run(question); }}
            placeholder="e.g. Should I push wholesale buyers or focus on single-piece orders this week?"
            className="w-full px-3.5 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 transition-all"
          />
        </label>
        <button
          onClick={() => void run(question)}
          disabled={loading}
          className="self-start flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 active:scale-[0.98] rounded-xl transition-all disabled:opacity-50"
        >
          {loading ? <Loader2 size={15} className="animate-spin" /> : brief ? <RefreshCw size={15} /> : <Crown size={15} />}
          {loading ? 'Analyzing your business…' : brief ? 'Re-run Brief' : 'Generate Executive Brief'}
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-800 text-sm rounded-xl px-4 py-3">
          <AlertTriangle size={15} className="shrink-0 mt-0.5" /> {error}
        </div>
      )}

      {fallback && brief && (
        <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-xl px-4 py-3">
          <AlertTriangle size={15} className="shrink-0 mt-0.5" /> {brief.reason ?? 'CEO agent unavailable right now — try again later.'}
        </div>
      )}

      {brief && !fallback && (
        <div className="flex flex-col gap-4">
          <section className="bg-white border border-gray-200 rounded-2xl p-5">
            <h2 className="text-xs font-bold uppercase tracking-wide text-gray-400 mb-2">Executive summary</h2>
            <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-line">{brief.summary ?? '—'}</p>
            {brief.risks.length > 0 && (
              <div className="mt-3">
                <h3 className="text-xs font-bold uppercase tracking-wide text-gray-400 mb-1.5">Key risks</h3>
                <ul className="flex flex-col gap-1">
                  {brief.risks.map((r, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                      <AlertTriangle size={13} className="shrink-0 mt-0.5 text-amber-500" /> {r}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="bg-white border border-gray-200 rounded-2xl p-4">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gray-400 mb-1.5"><Users size={13} /> HR / Process</h3>
              <p className="text-sm text-gray-700 leading-relaxed">{brief.hr_note ?? '—'}</p>
            </div>
            <div className="bg-white border border-gray-200 rounded-2xl p-4">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gray-400 mb-1.5"><IndianRupee size={13} /> CFO / Margins</h3>
              <p className="text-sm text-gray-700 leading-relaxed">{brief.cfo_note ?? '—'}</p>
            </div>
            <div className="bg-white border border-gray-200 rounded-2xl p-4">
              <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gray-400 mb-1.5"><KanbanSquare size={13} /> Manager / Pipeline</h3>
              <p className="text-sm text-gray-700 leading-relaxed">{brief.manager_note ?? '—'}</p>
            </div>
          </section>

          {brief.options.some(Boolean) && (
            <section className="bg-white border border-gray-200 rounded-2xl p-5">
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gray-400 mb-3"><Lightbulb size={13} /> Options & trade-offs</h2>
              <div className="flex flex-col gap-3">
                {brief.options.filter(Boolean).map((o, i) => (
                  <div key={i} className="border border-gray-100 rounded-xl p-3.5 bg-gray-50/60">
                    <p className="text-sm font-bold text-gray-900">{i + 1}. {o!.title}</p>
                    {o!.trade_offs && <p className="text-sm text-gray-600 mt-1 leading-relaxed">{o!.trade_offs}</p>}
                  </div>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {!brief && !loading && !error && (
        <div className="bg-white border border-dashed border-gray-300 rounded-2xl py-16 flex flex-col items-center text-center px-6">
          <span className="flex items-center justify-center w-14 h-14 rounded-2xl bg-yellow-50 text-yellow-500 mb-4">
            <Send size={24} />
          </span>
          <h3 className="font-semibold text-gray-900">No brief yet</h3>
          <p className="text-sm text-gray-500 mt-1 max-w-md">
            Tap "Generate Executive Brief" and the agent reads your live business data and returns a decision brief.
          </p>
        </div>
      )}
    </div>
  );
}
