import { Bot, Clock3, Zap } from 'lucide-react';
import { AGENT_INTERVAL_MS, useAgentAuto } from '@/lib/agentAuto';

function formatLastRun(timestamp: number | undefined): string {
  if (!timestamp) return 'Not run yet';
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  return `${Math.floor(minutes / 60)}h ago`;
}

export default function AgentStatusPanel() {
  const { settings, toggle } = useAgentAuto();
  const enabled = settings?.auto_run ?? false;
  const lastRun = Object.values(settings?.last_run ?? {}).filter(Boolean).sort((a, b) => (b ?? 0) - (a ?? 0))[0];

  const runNow = () => window.dispatchEvent(new Event('manzo:agents-run-now'));

  return (
    <div className="rounded-2xl bg-slate-950 text-white p-3.5 flex flex-col gap-3">
      <div className="flex items-center gap-2.5">
        <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-yellow-400 text-slate-950 shrink-0"><Bot size={17} /></span>
        <div className="min-w-0">
          <p className="text-[13px] font-bold leading-tight">Jasoos Agent</p>
          <p className="text-[10px] text-slate-400 leading-tight">
            {enabled ? `Auto every ${AGENT_INTERVAL_MS / 3600000}h` : 'Manual only'}
          </p>
        </div>
        <span className={`ml-auto inline-flex items-center gap-1 text-[9px] font-bold px-2 py-0.5 rounded-full shrink-0 ${enabled ? 'bg-emerald-500 text-white' : 'bg-slate-700 text-slate-300'}`}>
          <span className="w-1 h-1 rounded-full bg-current" /> {enabled ? 'Active' : 'Standby'}
        </span>
      </div>

      <div className="flex items-center gap-1.5 text-[10px] text-slate-400">
        <Clock3 size={11} /> Last run: {formatLastRun(lastRun)}
      </div>

      <div className="flex gap-2">
        <button onClick={runNow} className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-2 rounded-lg bg-yellow-400 hover:bg-yellow-300 text-[11px] font-bold text-slate-950 transition-colors">
          <Zap size={12} /> Run Now
        </button>
        <button onClick={() => void toggle()} className={`flex-1 inline-flex items-center justify-center px-2 py-2 rounded-lg text-[11px] font-bold transition-colors ${enabled ? 'bg-slate-800 text-slate-200 hover:bg-red-500/20 hover:text-red-300' : 'bg-emerald-600 text-white hover:bg-emerald-500'}`}>
          {enabled ? 'Turn Off' : 'Turn On'}
        </button>
      </div>
    </div>
  );
}
