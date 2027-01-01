import { Bot, CheckCircle2, Clock3, ShieldCheck, Sparkles, Zap } from 'lucide-react';
import { AGENT_INTERVAL_MS, useAgentAuto } from '@/lib/agentAuto';

interface Props {
  mode: 'demo' | 'live';
}

function formatLastRun(timestamp: number | undefined): string {
  if (!timestamp) return 'Not run yet';
  const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  return `${Math.floor(minutes / 60)}h ago`;
}

export default function AgentStatusPanel({ mode }: Props) {
  const { settings, toggle } = useAgentAuto();
  const enabled = settings?.auto_run ?? false;
  const nextRunText = enabled ? `Every ${AGENT_INTERVAL_MS / 3600000} hours` : 'Manual only';
  const lastRun = Object.values(settings?.last_run ?? {}).filter(Boolean).sort((a, b) => (b ?? 0) - (a ?? 0))[0];

  const runNow = () => window.dispatchEvent(new Event('manzo:agents-run-now'));

  return (
    <aside className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
      <div className="bg-slate-950 text-white px-4 py-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="flex items-center justify-center w-9 h-9 rounded-xl bg-yellow-400 text-slate-950"><Bot size={20} /></span>
          <div>
            <p className="text-sm font-bold">Jasoos Agent</p>
            <p className="text-[10px] text-slate-300">AI operations desk</p>
          </div>
        </div>
        <span className={`inline-flex items-center gap-1.5 text-[10px] font-bold px-2 py-1 rounded-full ${enabled ? 'bg-emerald-500 text-white' : 'bg-slate-700 text-slate-200'}`}>
          <span className="w-1.5 h-1.5 rounded-full bg-current" /> {enabled ? 'Active' : 'Standby'}
        </span>
      </div>

      <div className="p-4 flex flex-col gap-3">
        <div className="flex items-start gap-3 p-3 rounded-xl bg-slate-50 border border-slate-100">
          <Sparkles size={16} className="text-yellow-600 shrink-0 mt-0.5" />
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">Purpose</p>
            <p className="text-xs text-slate-700 mt-1 leading-relaxed">Reviews buyer signals, outreach health, catalog readiness and pipeline blockers.</p>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-slate-100 p-3">
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Mode</p>
            <p className="text-sm font-bold text-slate-900 mt-1">{mode === 'demo' ? 'Demo' : 'Live'}</p>
          </div>
          <div className="rounded-xl border border-slate-100 p-3">
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400">Schedule</p>
            <p className="text-sm font-bold text-slate-900 mt-1">{nextRunText}</p>
          </div>
        </div>

        <div className="flex flex-col gap-2 py-1">
          {['Lead & buyer signals', 'CEO, CFO, Manager and HR review', 'Advisory output only'].map((label) => (
            <div key={label} className="flex items-center gap-2 text-xs text-slate-700"><CheckCircle2 size={14} className="text-emerald-500" /> {label}</div>
          ))}
        </div>

        <div className="flex items-center gap-2 text-[11px] text-slate-500 border-t border-slate-100 pt-3">
          <Clock3 size={13} /> Last run: {formatLastRun(lastRun)}
        </div>

        <div className="flex gap-2">
          <button onClick={runNow} className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-yellow-400 hover:bg-yellow-300 text-xs font-bold text-slate-950 transition-colors">
            <Zap size={14} /> Run Now
          </button>
          <button onClick={() => void toggle()} className={`flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-bold transition-colors ${enabled ? 'bg-slate-100 text-slate-700 hover:bg-red-50 hover:text-red-700' : 'bg-emerald-600 text-white hover:bg-emerald-500'}`}>
            <ShieldCheck size={14} /> {enabled ? 'Turn Off' : 'Turn On'}
          </button>
        </div>
      </div>
    </aside>
  );
}
