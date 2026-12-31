import { useState, useEffect } from 'react';
import { ShieldCheck, ShieldAlert, ShieldX, Loader2, RefreshCw, AlertTriangle, FileWarning, IndianRupee, CalendarDays, LinkIcon } from 'lucide-react';
import { runGatekeeper, type GateResult } from '@/lib/cfo';
import { getCachedResult } from '@/lib/agentAuto';

type Verdict = 'CLEAR' | 'HOLD' | 'ESCALATE_TO_FOUNDER';

const VERDICT_STYLES: Record<Verdict, { label: string; ring: string; chip: string; icon: typeof ShieldCheck }> = {
  CLEAR: {
    label: 'CLEAR — safe to proceed',
    ring: 'border-emerald-200 bg-emerald-50/60',
    chip: 'bg-emerald-500 text-white',
    icon: ShieldCheck,
  },
  HOLD: {
    label: 'HOLD — do not pay yet',
    ring: 'border-amber-200 bg-amber-50/60',
    chip: 'bg-amber-500 text-white',
    icon: ShieldAlert,
  },
  ESCALATE_TO_FOUNDER: {
    label: 'ESCALATE TO FOUNDER — needs your judgment',
    ring: 'border-red-200 bg-red-50/60',
    chip: 'bg-red-500 text-white',
    icon: ShieldX,
  },
};

export default function CfoPanel() {
  const [imageUrls, setImageUrls] = useState('');
  const [docText, setDocText] = useState('');
  const [question, setQuestion] = useState('');
  const [result, setResult] = useState<GateResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    getCachedResult<GateResult>('cfo').then((c) => { if (c) setResult((prev) => prev ?? c); }).catch(() => undefined);
  }, []);

  const run = async () => {
    const images = imageUrls.split(/[\n,]/).map((s) => s.trim()).filter((s) => s.startsWith('http'));
    if (images.length === 0 && !docText.trim()) {
      setError('Paste at least one invoice/receipt image URL, or type the document details to audit.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const gate = await runGatekeeper(images, docText, question);
      setResult(gate);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reach the gatekeeper. Try again.');
    } finally {
      setLoading(false);
    }
  };

  const fallback = result?.status === 'fallback';
  const style = VERDICT_STYLES[(result?.verdict ?? 'HOLD') as Verdict];
  const VerdictIcon = style.icon;

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-gray-900 flex items-center gap-2">
          <ShieldCheck size={22} className="text-emerald-600" /> AI CFO / Risk Gatekeeper
        </h1>
        <p className="text-sm text-gray-500 mt-1 max-w-2xl">
          Advisory and gating only. It audits supplier invoices, GST bills, payment screenshots and packing slips against your real catalog prices and MOQ, then returns CLEAR, HOLD, or ESCALATE TO FOUNDER. It never approves payments, never issues refunds, and never changes your records.
        </p>
      </div>

      <div className="bg-white border border-gray-200 rounded-2xl p-5 flex flex-col gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Invoice / receipt image URLs (one per line, max 4)</span>
          <textarea
            value={imageUrls}
            onChange={(e) => setImageUrls(e.target.value)}
            rows={3}
            placeholder="https://example.com/supplier-invoice.jpg"
            className="w-full px-3.5 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 transition-all resize-y"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Document details (optional — amounts, terms, notes)</span>
          <textarea
            value={docText}
            onChange={(e) => setDocText(e.target.value)}
            rows={3}
            placeholder="e.g. Supplier quoted ₹48,000 for 200 chargers including shipping; payment via UPI advance…"
            className="w-full px-3.5 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 transition-all resize-y"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Your question (optional)</span>
          <input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !loading) void run(); }}
            placeholder="e.g. Is this supplier invoice safe to pay?"
            className="w-full px-3.5 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-emerald-400 focus:ring-2 focus:ring-emerald-100 transition-all"
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => void run()}
            disabled={loading}
            className="self-start flex items-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-500 active:scale-[0.98] rounded-xl transition-all disabled:opacity-50"
          >
            {loading ? <Loader2 size={15} className="animate-spin" /> : result ? <RefreshCw size={15} /> : <ShieldCheck size={15} />}
            {loading ? 'Auditing documents…' : result ? 'Run Audit Again' : 'Run Risk Audit'}
          </button>
          <span className="text-[11px] text-gray-400">Escalation-only — runs when you click, or automatically every 6 hours when Auto AI Agents is ON.</span>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 bg-red-50 border border-red-200 text-red-800 text-sm rounded-xl px-4 py-3">
          <AlertTriangle size={15} className="shrink-0 mt-0.5" /> {error}
        </div>
      )}

      {result && (
        <div className="flex flex-col gap-4">
          <section className={`border rounded-2xl p-5 ${style.ring}`}>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className={`flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide px-3 py-1.5 rounded-full ${style.chip}`}>
                  <VerdictIcon size={14} /> {style.label}
                </span>
                {result.risk_score != null && (
                  <span className="text-sm font-semibold text-gray-700">Risk score: {result.risk_score}/100</span>
                )}
              </div>
            </div>
            {result.gate_note && (
              <p className="text-sm text-gray-800 leading-relaxed mt-3 whitespace-pre-line">{result.gate_note}</p>
            )}
          </section>

          {fallback && (
            <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-800 text-sm rounded-xl px-4 py-3">
              <AlertTriangle size={15} className="shrink-0 mt-0.5" /> The gatekeeper is unavailable right now — the audit above is a placeholder HOLD, not a real review. Try again later.
            </div>
          )}

          {result.amounts_found.length > 0 && (
            <section className="bg-white border border-gray-200 rounded-2xl p-5">
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gray-400 mb-3"><IndianRupee size={13} /> Amounts found</h2>
              <div className="flex flex-wrap gap-2">
                {result.amounts_found.map((a, i) => (
                  <span key={i} className="inline-flex items-center gap-1.5 text-xs bg-gray-50 border border-gray-200 rounded-full px-3 py-1.5 text-gray-700">
                    <span className="font-semibold">{a.label}</span>
                    {a.amount && <span className="font-mono">{a.currency ? `${a.currency} ` : ''}{a.amount}</span>}
                  </span>
                ))}
              </div>
              {result.totals && (
                <p className="text-sm text-gray-700 mt-3"><span className="font-semibold">Totals:</span> {result.totals}</p>
              )}
              {result.dates.length > 0 && (
                <div className="flex items-start gap-2 mt-2 text-sm text-gray-700">
                  <CalendarDays size={14} className="shrink-0 mt-0.5 text-gray-400" />
                  <span>{result.dates.join(' · ')}</span>
                </div>
              )}
            </section>
          )}

          {(result.mismatches.length > 0 || result.hidden_charges.length > 0) && (
            <section className="bg-white border border-gray-200 rounded-2xl p-5">
              <h2 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gray-400 mb-3"><FileWarning size={13} /> Problems found</h2>
              <ul className="flex flex-col gap-1.5">
                {result.mismatches.map((m, i) => (
                  <li key={`m-${i}`} className="flex items-start gap-2 text-sm text-gray-700">
                    <AlertTriangle size={13} className="shrink-0 mt-0.5 text-amber-500" /> {m}
                  </li>
                ))}
                {result.hidden_charges.map((c, i) => (
                  <li key={`c-${i}`} className="flex items-start gap-2 text-sm text-gray-700">
                    <AlertTriangle size={13} className="shrink-0 mt-0.5 text-red-500" /> Hidden charge: {c}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {(result.quote_vs_spec || result.margin_note) && (
            <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {result.quote_vs_spec && (
                <div className="bg-white border border-gray-200 rounded-2xl p-4">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gray-400 mb-1.5"><LinkIcon size={13} /> Quote vs catalog / spec</h3>
                  <p className="text-sm text-gray-700 leading-relaxed">{result.quote_vs_spec}</p>
                </div>
              )}
              {result.margin_note && (
                <div className="bg-white border border-gray-200 rounded-2xl p-4">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-gray-400 mb-1.5"><IndianRupee size={13} /> Margin & constraints</h3>
                  <p className="text-sm text-gray-700 leading-relaxed">{result.margin_note}</p>
                </div>
              )}
            </section>
          )}
        </div>
      )}

      {!result && !loading && !error && (
        <div className="bg-white border border-dashed border-gray-300 rounded-2xl py-16 flex flex-col items-center text-center px-6">
          <span className="flex items-center justify-center w-14 h-14 rounded-2xl bg-emerald-50 text-emerald-500 mb-4">
            <ShieldCheck size={24} />
          </span>
          <h3 className="font-semibold text-gray-900">No audit yet</h3>
          <p className="text-sm text-gray-500 mt-1 max-w-md">
            Paste an invoice, GST bill or payment screenshot link, add any details, and run the audit before you pay a supplier.
          </p>
        </div>
      )}
    </div>
  );
}
