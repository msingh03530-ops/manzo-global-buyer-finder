// Opt-in switch for automatic AI agent runs. Default OFF — turning it on
// kicks an immediate run, after which each agent refreshes on its own.

import { useEffect, useState } from 'react';
import { Bot, Loader2, RefreshCw } from 'lucide-react';
import { useAgentAuto, type AgentId } from '@/lib/agentAuto';

const LABELS: Record<AgentId, string> = {
  ceo: 'CEO',
  cfo: 'CFO',
  manager: 'Manager',
  hr: 'HR',
};

function ago(ts: number): string {
  const mins = Math.floor((Date.now() - ts) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins} min ago`;
  const hours = Math.floor(mins / 60);
  return `${hours}h ago`;
}

export default function AutoAgentsBanner() {
  const { settings, toggle } = useAgentAuto();
  const on = settings?.auto_run ?? false;
  const lastRun = settings?.last_run ?? {};
  const [scanning, setScanning] = useState(false);
  const [scanTick, setScanTick] = useState(0);

  // Refresh the "last run" labels right after a scan completes
  useEffect(() => {
    if (!scanning) setScanTick((n) => n + 1);
  }, [scanning]);

  useEffect(() => {
    const onScanned = () => setScanning(false);
    window.addEventListener('manzo:agents-scanned', onScanned);
    return () => window.removeEventListener('manzo:agents-scanned', onScanned);
  }, []);

  const runScanNow = () => {
    if (scanning) return;
    setScanning(true);
    window.dispatchEvent(new Event('manzo:agents-run-now'));
    // Safety: never stay stuck if the event got lost
    window.setTimeout(() => setScanning(false), 120000);
  };

  return (
    <div className={`flex flex-wrap items-center gap-3 glass rounded-2xl px-4 py-3 ${
      on ? 'ring-1 ring-emerald-200' : ''
    }`}>
      <span className={`flex items-center justify-center w-8 h-8 rounded-xl shrink-0 ${on ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-500'}`}>
        {scanning ? <Loader2 size={16} className="animate-spin" /> : <Bot size={16} />}
      </span>
      <div className="min-w-0 flex-1" data-scan-tick={scanTick}>
        <p className="text-sm font-semibold text-gray-900">
          {scanning ? 'Agents scanning…' : `Auto AI Agents ${on ? 'ON' : 'OFF'}`}
        </p>
        <p className="text-xs text-gray-500 mt-0.5">
          {scanning ? (
            'CEO, CFO, Manager & HR are reviewing your pipeline right now.'
          ) : on ? (
            <>
              CEO, CFO, Manager &amp; HR agents are reviewing your pipeline automatically.
              {Object.entries(lastRun).some(([, t]) => t) && (
                <> Last runs:{' '}
                  {(Object.entries(lastRun) as Array<[AgentId, number]>)
                    .filter(([, t]) => t)
                    .map(([a, t]) => `${LABELS[a]} ${ago(t)}`)
                    .join(' · ')}
                </>
              )}
            </>
          ) : (
            'Turn on to let the CEO, CFO, Manager & HR agents review your pipeline automatically. They stay advisory — nothing is sent and nothing is changed.'
          )}
        </p>
      </div>
      <button
        onClick={runScanNow}
        disabled={scanning}
        className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full transition-all active:scale-[0.98] backdrop-blur-sm text-gray-900 bg-yellow-400 hover:bg-yellow-300 shadow-sm disabled:opacity-60 disabled:cursor-not-allowed"
      >
        {scanning ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
        {scanning ? 'Scanning…' : 'Run Scan Now'}
      </button>
      <button
        onClick={() => {
          void (async () => {
            await toggle();
            if (!on) window.dispatchEvent(new Event('manzo:agents-run-now'));
          })();
        }}
        className={`flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full transition-all active:scale-[0.98] backdrop-blur-sm ${
          on
            ? 'text-gray-700 bg-white/70 border border-white/70 hover:bg-white hover:text-red-600 shadow-sm'
            : 'text-white bg-emerald-600/90 hover:bg-emerald-500 shadow-sm'
        }`}
      >
        {on ? 'Turn Off' : 'Turn On'}
      </button>
    </div>
  );
}
