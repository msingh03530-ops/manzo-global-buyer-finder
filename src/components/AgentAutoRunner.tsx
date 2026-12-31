// Invisible background runner: checks the vault every 10 minutes and runs
// each advisory agent that is due (at most once per 6 hours). Listens for
// the "manzo:agents-run-now" event so toggling auto mode on kicks a run
// immediately. Every failure is swallowed — agents always fall back to
// their last cached result, never fake success.

import { useEffect } from 'react';
import { AGENT_INTERVAL_MS, loadAgentSettings, runAgent, type AgentId } from '@/lib/agentAuto';

const AGENTS: AgentId[] = ['ceo', 'cfo', 'manager', 'hr'];
const CHECK_MS = 10 * 60 * 1000;

export default function AgentAutoRunner() {
  useEffect(() => {
    const runDue = async () => {
      try {
        const settings = await loadAgentSettings();
        if (!settings.auto_run) return;
        for (const agent of AGENTS) {
          const last = settings.last_run[agent] ?? 0;
          if (Date.now() - last >= AGENT_INTERVAL_MS) {
            try {
              await runAgent(agent);
            } catch {
              // keep the previous cached result; retry next cycle
            }
          }
        }
      } catch {
        // best-effort background work
      }
    };
    const onRunNow = () => { void runDue(); };
    window.addEventListener('manzo:agents-run-now', onRunNow);
    void runDue();
    const timer = window.setInterval(runDue, CHECK_MS);
    return () => {
      window.removeEventListener('manzo:agents-run-now', onRunNow);
      window.clearInterval(timer);
    };
  }, []);
  return null;
}
