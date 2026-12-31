import { useState } from 'react';
import {
  Users, Loader2, RefreshCw, AlertTriangle, FileText, Wand2, GraduationCap,
  UserCheck, MessageSquareText, ShieldCheck,
} from 'lucide-react';
import { fetchHrReview, type HrReview } from '@/lib/hr';
import { getCachedResult } from '@/lib/agentAuto';
import { useEffect } from 'react';

export default function HrPanel() {
  const [focus, setFocus] = useState('');
  const [promptText, setPromptText] = useState('');
  const [draft, setDraft] = useState('');
  const [review, setReview] = useState<HrReview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  useEffect(() => {
    getCachedResult<HrReview>('hr').then((c) => { if (c) setReview((prev) => prev ?? c); }).catch(() => undefined);
  }, []);

  const run = async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await fetchHrReview(focus, promptText, draft);
      setReview(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach the AI HR agent. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const copyTemplate = async (idx: number, body: string) => {
    try {
      await navigator.clipboard.writeText(body);
      setCopiedIdx(idx);
      window.setTimeout(() => setCopiedIdx(null), 1500);
    } catch {
      // clipboard unavailable — ignore
    }
  };

  const fallback = review?.status === 'fallback';
  const hasAnything = review && (
    review.sop_drafts.length > 0 ||
    review.prompt_lint.issues.length > 0 ||
    review.agent_coaching.length > 0 ||
    review.role_checks.length > 0 ||
    review.templates.length > 0
  );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900 flex items-center gap-2">
          <Users size={22} className="text-violet-600" /> AI HR — Standards & Coaching
        </h1>
        <p className="text-sm text-gray-500 mt-1 max-w-2xl">
          Keeps your agent pipeline disciplined: drafts SOPs and outreach boundaries, lints system prompts for drift or tone problems, coaches weak drafts with retry rules, checks which agent fits a new task, and prepares clean message templates. Advisory only — it never changes your records and runs only when you click.
        </p>
      </div>

      <div className="bg-white border border-gray-200 rounded-2xl p-5 flex flex-col gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Focus for this review (optional)</span>
          <input
            value={focus}
            onChange={(e) => setFocus(e.target.value)}
            placeholder="e.g. Outreach agent is sounding too pushy lately"
            className="w-full px-3.5 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100 transition-all"
          />
        </label>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">System prompt to lint (optional)</span>
            <textarea
              value={promptText}
              onChange={(e) => setPromptText(e.target.value)}
              rows={4}
              placeholder="Paste a system prompt or rubric here…"
              className="w-full px-3.5 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100 transition-all resize-y"
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Weak agent draft to coach (optional)</span>
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={4}
              placeholder="Paste the draft the agent produced here…"
              className="w-full px-3.5 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100 transition-all resize-y"
            />
          </label>
        </div>
        <button
          onClick={() => void run()}
          disabled={loading}
          className="self-start flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-violet-600 hover:bg-violet-500 active:scale-[0.98] rounded-xl transition-all disabled:opacity-50"
        >
          {loading ? <Loader2 size={15} className="animate-spin" /> : review ? <RefreshCw size={15} /> : <Users size={15} />}
          {loading ? 'Reviewing pipeline discipline…' : review ? 'Re-run Review' : 'Run HR Review'}
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-800 text-sm rounded-xl px-4 py-3">
          <AlertTriangle size={15} className="shrink-0 mt-0.5" /> {error}
        </div>
      )}

      {fallback && review && (
        <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-xl px-4 py-3">
          <AlertTriangle size={15} className="shrink-0 mt-0.5" /> {review.hr_note ?? 'AI HR unavailable right now — try again later.'}
        </div>
      )}

      {review && !fallback && (
        <div className="flex flex-col gap-4">
          {review.sop_drafts.length > 0 && (
            <section className="bg-white border border-gray-200 rounded-2xl p-5">
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gray-400 mb-3"><FileText size={13} /> SOP & policy drafts</h2>
              <div className="flex flex-col gap-3">
                {review.sop_drafts.map((s, i) => (
                  <div key={i} className="border border-gray-100 rounded-xl p-3.5 bg-gray-50/60">
                    <p className="text-sm font-bold text-gray-900">{s.title}</p>
                    <ul className="mt-1.5 flex flex-col gap-1">
                      {s.rules.map((r, j) => (
                        <li key={j} className="flex items-start gap-2 text-sm text-gray-700">
                          <ShieldCheck size={12} className="shrink-0 mt-0.5 text-violet-500" /> {r}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          )}

          {(review.prompt_lint.issues.length > 0 || review.prompt_lint.tone_note || review.prompt_lint.version_note) && (
            <section className="bg-white border border-gray-200 rounded-2xl p-5">
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gray-400 mb-3"><Wand2 size={13} /> Prompt lint</h2>
              {review.prompt_lint.issues.length > 0 && (
                <ul className="flex flex-col gap-1.5">
                  {review.prompt_lint.issues.map((iss, i) => (
                    <li key={i} className="flex items-start gap-2 text-sm text-gray-700">
                      <AlertTriangle size={13} className="shrink-0 mt-0.5 text-amber-500" /> {iss}
                    </li>
                  ))}
                </ul>
              )}
              {review.prompt_lint.tone_note && <p className="text-sm text-gray-700 mt-2"><span className="font-semibold">Tone:</span> {review.prompt_lint.tone_note}</p>}
              {review.prompt_lint.version_note && <p className="text-sm text-gray-700 mt-1"><span className="font-semibold">Next version:</span> {review.prompt_lint.version_note}</p>}
            </section>
          )}

          {review.agent_coaching.length > 0 && (
            <section className="bg-white border border-gray-200 rounded-2xl p-5">
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gray-400 mb-3"><GraduationCap size={13} /> Agent coaching</h2>
              <div className="flex flex-col gap-3">
                {review.agent_coaching.map((c, i) => (
                  <div key={i} className="border-l-2 border-violet-300 pl-3">
                    <p className="text-sm font-semibold text-gray-900">{c.agent}</p>
                    {c.feedback && <p className="text-sm text-gray-700">{c.feedback}</p>}
                    {c.retry_rule && <p className="text-sm text-violet-700 mt-0.5">Retry rule: {c.retry_rule}</p>}
                  </div>
                ))}
              </div>
            </section>
          )}

          {review.role_checks.length > 0 && (
            <section className="bg-white border border-gray-200 rounded-2xl p-5">
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gray-400 mb-3"><UserCheck size={13} /> Role / capability checks</h2>
              <div className="flex flex-col gap-3">
                {review.role_checks.map((r, i) => (
                  <div key={i} className="text-sm">
                    <span className="font-semibold text-gray-900">{r.task}</span>
                    <span className="text-gray-500"> → </span>
                    <span className="font-semibold text-violet-700">{r.suggested_agent}</span>
                    {r.rationale && <p className="text-gray-600 mt-0.5">{r.rationale}</p>}
                  </div>
                ))}
              </div>
            </section>
          )}

          {review.templates.length > 0 && (
            <section className="bg-white border border-gray-200 rounded-2xl p-5">
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gray-400 mb-3"><MessageSquareText size={13} /> Clean templates</h2>
              <div className="flex flex-col gap-3">
                {review.templates.map((t, i) => (
                  <div key={i} className="border border-gray-100 rounded-xl p-3.5 bg-gray-50/60">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-gray-900">{t.name}</p>
                      <button
                        onClick={() => void copyTemplate(i, t.body)}
                        className="text-[11px] font-semibold text-violet-600 hover:text-violet-800"
                      >
                        {copiedIdx === i ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                    <pre className="text-sm text-gray-700 whitespace-pre-wrap mt-1 leading-relaxed">{t.body}</pre>
                  </div>
                ))}
              </div>
            </section>
          )}

          {review.hr_note && (
            <section className="bg-white border border-gray-200 rounded-2xl p-5">
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gray-400 mb-2"><Users size={13} /> HR note</h2>
              <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-line">{review.hr_note}</p>
            </section>
          )}
        </div>
      )}

      {!review && !loading && !error && (
        <div className="bg-white border border-dashed border-gray-300 rounded-2xl py-16 flex flex-col items-center text-center px-6">
          <span className="flex items-center justify-center w-14 h-14 rounded-2xl bg-violet-50 text-violet-500 mb-4">
            <Users size={24} />
          </span>
          <h3 className="font-semibold text-gray-900">No review yet</h3>
          <p className="text-sm text-gray-500 mt-1 max-w-md">
            {hasAnything
              ? 'Run the review again for fresh guidance.'
              : 'Tap "Run HR Review" and the agent drafts SOPs, lints your prompts, coaches weak drafts, and prepares clean templates.'}
          </p>
        </div>
      )}
    </div>
  );
}
