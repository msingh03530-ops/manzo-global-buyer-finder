import { useState } from 'react';
import { Radar, RefreshCw, ExternalLink, AlertTriangle, Eye, Users, Newspaper, Globe } from 'lucide-react';
import { scanCompanySignals, persistSignals, SIGNAL_KIND_META, type ScanSignal, type LeadSignal } from '@/lib/signals';

interface Props {
  leadId?: string;
  companyName: string;
  existingSignals?: LeadSignal[];
  providerKey?: string | null;
  onScanned?: (signals: ScanSignal[]) => void;
}

const KIND_ICON: Record<string, typeof Globe> = {
  funding: Globe,
  hiring: Users,
  website_change: Globe,
  address_change: Globe,
  social: Globe,
  activity: Newspaper,
};

export default function SignalsPanel({ leadId, companyName, existingSignals = [], providerKey, onScanned }: Props) {
  const [scanning, setScanning] = useState(false);
  const [scanned, setScanned] = useState<ScanSignal[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runScan = async () => {
    setScanning(true);
    setError(null);
    try {
      const signals = await scanCompanySignals(companyName, providerKey ?? null);
      setScanned(signals);
      if (leadId && signals.length > 0 && onScanned) {
        try {
          await persistSignals(leadId, companyName, signals);
          onScanned(signals);
        } catch {
          // persistence is best-effort; the scan results still show
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Signal scan failed');
    } finally {
      setScanning(false);
    }
  };

  const shown: Array<ScanSignal | LeadSignal> = scanned ?? existingSignals;
  const alertCount = shown.filter((s) => s.severity === 'alert').length;

  return (
    <div className="border border-gray-200 rounded-2xl p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex items-center justify-center w-8 h-8 rounded-lg bg-violet-100 text-violet-700">
            <Radar size={16} />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Jasoos — Business Signals</h3>
            <p className="text-[11px] text-gray-400">Public funding, hiring, website & activity signals</p>
          </div>
        </div>
        <button
          onClick={() => void runScan()}
          disabled={scanning}
          className="flex items-center gap-1.5 text-xs font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 px-3.5 py-2 rounded-xl transition-colors disabled:opacity-50 shrink-0"
        >
          <RefreshCw size={13} className={scanning ? 'animate-spin' : ''} />
          {scanning ? 'Scanning…' : 'Scan Signals'}
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded-xl px-3 py-2.5">
          <AlertTriangle size={13} className="shrink-0 mt-0.5" />
          {error}
        </div>
      )}

      {scanned !== null && scanned.length === 0 && !scanning && (
        <p className="text-xs text-gray-400">No public signals found for {companyName} right now.</p>
      )}

      {shown.length > 0 && (
        <div className="flex flex-col gap-2">
          {alertCount > 0 && (
            <div className="text-[11px] font-semibold text-emerald-700 flex items-center gap-1.5">
              <Eye size={12} /> {alertCount} high-priority signal{alertCount > 1 ? 's' : ''} — good moment to reach out.
            </div>
          )}
          {shown.slice(0, 8).map((s, i) => {
            const meta = SIGNAL_KIND_META[s.kind];
            const Icon = KIND_ICON[s.kind] ?? Newspaper;
            const url = 'url' in s ? s.url : '';
            const detail = 'detail' in s ? s.detail : '';
            const source = 'source' in s ? s.source : '';
            return (
              <div key={`${s.title}-${i}`} className="flex items-start gap-2.5 bg-gray-50 border border-gray-100 rounded-xl px-3 py-2.5">
                <span className={`flex items-center justify-center w-7 h-7 rounded-lg shrink-0 ${meta?.tone ?? 'bg-gray-100 text-gray-600 border border-gray-200'}`}>
                  <Icon size={13} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-semibold text-gray-900 truncate">{s.title}</span>
                    {meta && (
                      <span className={`text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full border ${meta.tone}`}>
                        {meta.label}
                      </span>
                    )}
                  </div>
                  {detail && <p className="text-[11px] text-gray-500 mt-0.5 line-clamp-2">{detail}</p>}
                  {url && (
                    <a href={url} target="_blank" rel="noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-yellow-600 hover:text-yellow-700">
                      {source || 'Source'} <ExternalLink size={10} />
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
