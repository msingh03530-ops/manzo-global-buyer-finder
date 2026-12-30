import { useEffect, useState } from 'react';
import { BrainCircuit, RefreshCw, AlertTriangle, ShieldCheck, ShieldAlert, Ban, Route } from 'lucide-react';
import {
  classifyLead,
  fetchTriageForLead,
  saveTriage,
  triageBadge,
  ROUTE_LABELS,
  type TriageVerdict,
} from '@/lib/triage';

interface Props {
  leadId: string;
  companyName: string;
  description: string;
  businessType: string;
  industry: string;
  country: string;
  city: string;
  website: string;
  matchScore: number;
}

const CLASS_LABELS: Record<string, string> = {
  wholesaler: 'Wholesaler',
  retailer: 'Retailer',
  distributor: 'Distributor',
  other: 'Other',
  spam: 'Spam',
};

export default function TriagePanel({ leadId, companyName, description, businessType, industry, country, city, website, matchScore }: Props) {
  const [running, setRunning] = useState(false);
  const [verdict, setVerdict] = useState<TriageVerdict | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetchTriageForLead(leadId)
      .then((row) => {
        if (alive && row) {
          setVerdict({
            classification: row.classification,
            match_probability: row.match_probability,
            route: row.route,
            safe_to_run: row.safe_to_run,
            reason: row.reason,
            model: row.model,
          });
        }
      })
      .catch(() => { /* best-effort load */ });
    return () => { alive = false; };
  }, [leadId]);

  const runTriage = async () => {
    setRunning(true);
    setError(null);
    try {
      const result = await classifyLead({
        name: companyName,
        description,
        businessType,
        industry,
        country,
        city,
        website,
        matchScore,
      });
      setVerdict(result);
      try {
        await saveTriage(leadId, companyName, result);
      } catch {
        // persistence is best-effort; the verdict still shows
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Triage failed');
    } finally {
      setRunning(false);
    }
  };

  const badge = verdict ? triageBadge(verdict.match_probability) : null;

  return (
    <div className="border border-gray-200 rounded-2xl p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex items-center justify-center w-8 h-8 rounded-lg bg-violet-100 text-violet-700">
            <BrainCircuit size={16} />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-gray-900">AI Triage</h3>
            <p className="text-[11px] text-gray-400">Lead filter · match probability · routing · safety gate</p>
          </div>
        </div>
        <button
          onClick={() => void runTriage()}
          disabled={running}
          className="flex items-center gap-1.5 text-xs font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 px-3.5 py-2 rounded-xl transition-colors disabled:opacity-50 shrink-0"
        >
          <RefreshCw size={13} className={running ? 'animate-spin' : ''} />
          {running ? 'Analyzing…' : verdict ? 'Re-run Triage' : 'Run Triage'}
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded-xl px-3 py-2.5">
          <AlertTriangle size={13} className="shrink-0 mt-0.5" />
          {error}
        </div>
      )}

      {verdict && badge && (
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`text-xs font-bold px-2.5 py-1 rounded-full border ${badge.tone}`}>
              {badge.label} · {verdict.match_probability.toFixed(2)}
            </span>
            <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${
              verdict.classification === 'spam'
                ? 'bg-red-50 text-red-600 border-red-200'
                : 'bg-blue-50 text-blue-700 border-blue-200'
            }`}>
              {CLASS_LABELS[verdict.classification] ?? verdict.classification}
            </span>
            <span className="text-[11px] text-gray-400">model: {verdict.model}</span>
          </div>

          <div className="flex items-center gap-2 text-xs text-gray-700 bg-gray-50 border border-gray-100 rounded-xl px-3 py-2.5">
            <Route size={13} className="shrink-0 text-gray-400" />
            <span>
              Routed to <span className="font-semibold">{ROUTE_LABELS[verdict.route]}</span>
              {verdict.route === 'skip' && ' — not worth pursuing.'}
            </span>
          </div>

          <div className={`flex items-start gap-2 text-xs rounded-xl px-3 py-2.5 border ${
            verdict.safe_to_run
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-amber-50 border-amber-200 text-amber-800'
          }`}>
            {verdict.safe_to_run
              ? <ShieldCheck size={13} className="shrink-0 mt-0.5" />
              : <ShieldAlert size={13} className="shrink-0 mt-0.5" />}
            <span>
              {verdict.safe_to_run
                ? 'Safe to run: this lead cleared the auto-action gate. Messages still need your approval before sending.'
                : 'Safety gate on: auto email / WhatsApp / CRM actions are held for manual approval for this lead.'}
            </span>
          </div>

          {verdict.classification === 'spam' && (
            <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl px-3 py-2.5">
              <Ban size={13} className="shrink-0 mt-0.5" />
              Flagged as spam — excluded from outreach routing.
            </div>
          )}

          <p className="text-[11px] text-gray-500 leading-relaxed">{verdict.reason}</p>
        </div>
      )}

      {!verdict && !running && !error && (
        <p className="text-xs text-gray-400">
          Run AI triage to classify {companyName} (wholesaler / retailer / distributor / spam), get a 0–1 match score, and see whether auto-actions are gated.
        </p>
      )}
    </div>
  );
}
