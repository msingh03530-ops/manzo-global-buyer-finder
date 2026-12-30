import { useState } from 'react';
import { Swords, RefreshCw, ExternalLink, AlertTriangle, ThumbsUp, Newspaper } from 'lucide-react';
import { scanCompetitors, saveSnapshot, type CompetitorItem, type CompetitorSnapshot } from '@/lib/competitors';

interface Props {
  leadId?: string;
  companyName: string;
  industry: string;
  country: string;
  existingSnapshots?: CompetitorSnapshot[];
  providerKey?: string | null;
  onScanned?: () => void;
}

export default function CompetitorPanel({ leadId, companyName, industry, country, existingSnapshots = [], providerKey, onScanned }: Props) {
  const [scanning, setScanning] = useState(false);
  const [scanned, setScanned] = useState<CompetitorItem[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const runScan = async () => {
    setScanning(true);
    setError(null);
    try {
      const items = await scanCompetitors(companyName, industry, country, providerKey ?? null);
      setScanned(items);
      if (leadId && items.length > 0) {
        try {
          await saveSnapshot(leadId, companyName, `${[companyName, industry, country].filter(Boolean).join(' ')}`, items);
          onScanned?.();
        } catch {
          // snapshot saving is best-effort; scan results still show
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Competitor scan failed');
    } finally {
      setScanning(false);
    }
  };

  const shown: CompetitorItem[] = scanned ?? existingSnapshots[0]?.results ?? [];
  const lastScan = existingSnapshots[0]?.created_at;

  return (
    <div className="border border-gray-200 rounded-2xl p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex items-center justify-center w-8 h-8 rounded-lg bg-red-100 text-red-600">
            <Swords size={16} />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Competitor Radar</h3>
            <p className="text-[11px] text-gray-400">
              Public competitor pages &amp; engagement — {industry || 'market'} · {country || 'global'}
              {lastScan && !scanned && ` · last scanned ${new Date(lastScan).toLocaleDateString()}`}
            </p>
          </div>
        </div>
        <button
          onClick={() => void runScan()}
          disabled={scanning}
          className="flex items-center gap-1.5 text-xs font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 px-3.5 py-2 rounded-xl transition-colors disabled:opacity-50 shrink-0"
        >
          <RefreshCw size={13} className={scanning ? 'animate-spin' : ''} />
          {scanning ? 'Scanning…' : 'Scan Competitors'}
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded-xl px-3 py-2.5">
          <AlertTriangle size={13} className="shrink-0 mt-0.5" />
          {error}
        </div>
      )}

      {scanned !== null && scanned.length === 0 && !scanning && (
        <p className="text-xs text-gray-400">No public competitor content found for this market right now.</p>
      )}

      {shown.length > 0 && (
        <div className="flex flex-col gap-2">
          {shown.slice(0, 8).map((c, i) => (
            <div key={`${c.domain || c.name}-${i}`} className="flex items-start gap-2.5 bg-gray-50 border border-gray-100 rounded-xl px-3 py-2.5">
              <span className="flex items-center justify-center w-7 h-7 rounded-lg bg-red-50 text-red-500 border border-red-100 shrink-0">
                {c.engagement.hasSocial || c.engagement.hasNews ? <Newspaper size={13} /> : <Swords size={13} />}
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <span className="text-xs font-semibold text-gray-900 truncate">{c.name}</span>
                  {c.domain && <span className="text-[10px] text-gray-400">{c.domain}</span>}
                </div>
                {c.description && <p className="text-[11px] text-gray-500 mt-0.5 line-clamp-2">{c.description}</p>}
                {c.engagement.signals.length > 0 && (
                  <div className="flex flex-wrap gap-1 mt-1">
                    {c.engagement.signals.slice(0, 3).map((sig, j) => (
                      <span key={j} className="inline-flex items-center gap-1 text-[10px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-100 px-1.5 py-0.5 rounded-full">
                        <ThumbsUp size={9} /> {sig}
                      </span>
                    ))}
                  </div>
                )}
                {c.url && (
                  <a href={c.url} target="_blank" rel="noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-yellow-600 hover:text-yellow-700">
                    {c.source || 'View page'} <ExternalLink size={10} />
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
