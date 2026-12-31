import { useState } from 'react';
import {
  ClipboardList, Loader2, RefreshCw, AlertTriangle, ListOrdered, Puzzle,
  Gauge, Wrench, Monitor, Code2, CornerUpRight, PlayCircle,
} from 'lucide-react';
import { fetchManagerPlan, type ManagerPlan } from '@/lib/manager';
import { getCachedResult } from '@/lib/agentAuto';
import { useEffect } from 'react';

const PRIORITY_STYLES: Record<string, string> = {
  HIGH: 'bg-red-100 text-red-700',
  MEDIUM: 'bg-amber-100 text-amber-700',
  LOW: 'bg-gray-100 text-gray-600',
};

export default function ManagerPanel() {
  const [goal, setGoal] = useState('');
  const [plan, setPlan] = useState<ManagerPlan | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getCachedResult<ManagerPlan>('manager').then((c) => { if (c) setPlan((prev) => prev ?? c); }).catch(() => undefined);
  }, []);

  const run = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchManagerPlan(goal);
      setPlan(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach the AI Manager. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const fallback = plan?.status === 'fallback';

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900 flex items-center gap-2">
          <ClipboardList size={22} className="text-sky-600" /> AI Manager
        </h1>
        <p className="text-sm text-gray-500 mt-1 max-w-2xl">
          Orchestrates your 7-agent pipeline: orders tasks with priorities, re-routes stuck jobs, plans retries and fallbacks for rate limits, drafts tool-call steps and small code patches, and escalates to the CFO or CEO agent when needed. Advisory only — it never sends emails or changes your records, and it runs only when you click.
        </p>
      </div>

      <div className="bg-white border border-gray-200 rounded-2xl p-5 flex flex-col gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Goal for this run (optional)</span>
          <input
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !loading) void run(); }}
            placeholder="e.g. Get 5 hot replies this week from wholesale buyers in Delhi NCR"
            className="w-full px-3.5 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-sky-400 focus:ring-2 focus:ring-sky-100 transition-all"
          />
        </label>
        <button
          onClick={() => void run()}
          disabled={loading}
          className="self-start flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-sky-600 hover:bg-sky-500 active:scale-[0.98] rounded-xl transition-all disabled:opacity-50"
        >
          {loading ? <Loader2 size={15} className="animate-spin" /> : plan ? <RefreshCw size={15} /> : <PlayCircle size={15} />}
          {loading ? 'Orchestrating your pipeline…' : plan ? 'Re-run Orchestration' : 'Generate Execution Plan'}
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-800 text-sm rounded-xl px-4 py-3">
          <AlertTriangle size={15} className="shrink-0 mt-0.5" /> {error}
        </div>
      )}

      {fallback && plan && (
        <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-xl px-4 py-3">
          <AlertTriangle size={15} className="shrink-0 mt-0.5" /> {plan.manager_note ?? 'AI Manager unavailable right now — try again later.'}
        </div>
      )}

      {plan && !fallback && (
        <div className="flex flex-col gap-4">
          {plan.ordered_tasks.length > 0 && (
            <section className="bg-white border border-gray-200 rounded-2xl p-5">
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gray-400 mb-3"><ListOrdered size={13} /> Ordered tasks</h2>
              <div className="flex flex-col gap-3">
                {plan.ordered_tasks.map((t, i) => (
                  <div key={i} className="border border-gray-100 rounded-xl p-3.5 bg-gray-50/60">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-gray-900">{i + 1}. {t.agent}</span>
                      <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${PRIORITY_STYLES[t.priority?.toUpperCase() ?? ''] ?? PRIORITY_STYLES.LOW}`}>
                        {t.priority || 'LOW'}
                      </span>
                    </div>
                    {t.action && <p className="text-sm text-gray-800 mt-1">{t.action}</p>}
                    {t.why && <p className="text-xs text-gray-500 mt-1">{t.why}</p>}
                  </div>
                ))}
              </div>
            </section>
          )}

          {plan.stuck_jobs.length > 0 && (
            <section className="bg-white border border-gray-200 rounded-2xl p-5">
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gray-400 mb-3"><Puzzle size={13} /> Stuck jobs & re-routes</h2>
              <div className="flex flex-col gap-3">
                {plan.stuck_jobs.map((j, i) => (
                  <div key={i} className="border-l-2 border-amber-300 pl-3">
                    <p className="text-sm font-semibold text-gray-900">{j.job}</p>
                    {j.issue && <p className="text-sm text-gray-700">{j.issue}</p>}
                    {j.reroute && <p className="text-sm text-sky-700 mt-0.5">Re-route: {j.reroute}</p>}
                  </div>
                ))}
              </div>
            </section>
          )}

          {(plan.rate_limit_plan.backoff || plan.rate_limit_plan.fallback_pool) && (
            <section className="bg-white border border-gray-200 rounded-2xl p-5">
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gray-400 mb-3"><Gauge size={13} /> Rate-limit plan</h2>
              {plan.rate_limit_plan.backoff && (
                <p className="text-sm text-gray-700"><span className="font-semibold">Backoff:</span> {plan.rate_limit_plan.backoff}</p>
              )}
              {plan.rate_limit_plan.fallback_pool && (
                <p className="text-sm text-gray-700 mt-2"><span className="font-semibold">Fallback pool:</span> {plan.rate_limit_plan.fallback_pool}</p>
              )}
            </section>
          )}

          <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {plan.tool_steps.length > 0 && (
              <div className="bg-white border border-gray-200 rounded-2xl p-4">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gray-400 mb-2"><Wrench size={13} /> Tool steps</h3>
                <ul className="flex flex-col gap-1.5">
                  {plan.tool_steps.map((s, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                      <Wrench size={12} className="shrink-0 mt-1 text-sky-500" /> {s}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {plan.ui_ops.length > 0 && (
              <div className="bg-white border border-gray-200 rounded-2xl p-4">
                <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gray-400 mb-2"><Monitor size={13} /> Human UI checks (sandbox)</h3>
                <ul className="flex flex-col gap-1.5">
                  {plan.ui_ops.map((s, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                      <Monitor size={12} className="shrink-0 mt-1 text-sky-500" /> {s}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {plan.patch_suggestions.length > 0 && (
            <section className="bg-white border border-gray-200 rounded-2xl p-5">
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gray-400 mb-3"><Code2 size={13} /> Patch suggestions (drafts for your review)</h2>
              <div className="flex flex-col gap-3">
                {plan.patch_suggestions.map((p, i) => (
                  <div key={i} className="border border-gray-100 rounded-xl p-3.5 bg-gray-50/60">
                    <p className="text-sm font-bold text-gray-900">{p.target}</p>
                    {p.patch && <p className="text-sm text-gray-700 mt-1 leading-relaxed">{p.patch}</p>}
                  </div>
                ))}
              </div>
            </section>
          )}

          {plan.escalations.length > 0 && (
            <section className="bg-white border border-gray-200 rounded-2xl p-5">
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gray-400 mb-3"><CornerUpRight size={13} /> Escalations</h2>
              <div className="flex flex-col gap-2">
                {plan.escalations.map((e, i) => (
                  <div key={i} className="flex items-start gap-2 text-sm text-gray-700">
                    <span className={`shrink-0 text-[10px] font-bold uppercase px-2 py-0.5 rounded-full mt-0.5 ${e.to?.toUpperCase() === 'CFO' ? 'bg-emerald-100 text-emerald-700' : 'bg-yellow-100 text-yellow-700'}`}>
                      {e.to || 'CEO'}
                    </span>
                    {e.what}
                  </div>
                ))}
              </div>
            </section>
          )}

          {plan.manager_note && (
            <section className="bg-white border border-gray-200 rounded-2xl p-5">
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gray-400 mb-2"><ClipboardList size={13} /> Manager note</h2>
              <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-line">{plan.manager_note}</p>
            </section>
          )}
        </div>
      )}

      {!plan && !loading && !error && (
        <div className="bg-white border border-dashed border-gray-300 rounded-2xl py-16 flex flex-col items-center text-center px-6">
          <span className="flex items-center justify-center w-14 h-14 rounded-2xl bg-sky-50 text-sky-500 mb-4">
            <ClipboardList size={24} />
          </span>
          <h3 className="font-semibold text-gray-900">No plan yet</h3>
          <p className="text-sm text-gray-500 mt-1 max-w-md">
            Tap "Generate Execution Plan" and the Manager reads your live pipeline — queue, tracking, replies, orders — and returns an ordered action plan.
          </p>
        </div>
      )}
    </div>
  );
}
