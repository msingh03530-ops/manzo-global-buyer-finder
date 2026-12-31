// Opt-in switch for automatic AI agent runs. Default OFF — turning it on
// kicks an immediate run, after which each agent refreshes every 6 hours.

import { Bot, Loader2 } from 'lucide-react';
import { AGENT_INTERVAL_MS, useAgentAuto, type AgentId } from '@/lib/agentAuto';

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

  return (
    <div className={`flex flex-wrap items-center gap-3 border rounded-2xl px-4 py-3 shadow-sm ${
      on ? 'bg-emerald-50/60 border-emerald-200' : 'bg-white border-slate-200'
    }`}>
      <span className={`flex items-center justify-center w-8 h-8 rounded-xl shrink-0 ${on ? 'bg-emerald-500 text-white' : 'bg-slate-100 text-slate-500'}`}>
        <Bot size={16} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-gray-900">
          Auto AI Agents {on ? 'ON' : 'OFF'}
        </p>
        <p className="text-xs text-gray-500 mt-0.5">
          {on ? (
            <>
              CEO, CFO, Manager &amp; HR review your pipeline automatically every 6 hours.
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
            'Turn on to let the CEO, CFO, Manager & HR agents review your pipeline automatically every 6 hours. They stay advisory — nothing is sent and nothing is changed.'
          )}
        </p>
      </div>
      <button
        onClick={() => {
          void (async () => {
            await toggle();
            if (!on) window.dispatchEvent(new Event('manzo:agents-run-now'));
          })();
        }}
        className={`flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-full transition-all active:scale-[0.98] ${
          on
            ? 'text-gray-700 bg-white border border-gray-200 hover:border-red-300 hover:text-red-600'
            : 'text-white bg-emerald-600 hover:bg-emerald-500'
        }`}
      >
        <Loader2 size={0} className="hidden" />
        {on ? 'Turn Off' : 'Turn On'}
      </button>
    </div>
  );
}
