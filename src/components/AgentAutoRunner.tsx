// Invisible background runner: when Auto AI Agents is ON, checks the vault
// every 10 minutes and runs every advisory agent. Listens for the
// "manzo:agents-run-now" event — fired by the Run Scan Now buttons — which
// forces an immediate scan of every agent, bypassing the auto_run switch.
// Every failure is swallowed — agents always fall back to their last cached
// result, never fake success.

import { useEffect } from 'react';
import { loadAgentSettings, runAgent, type AgentId } from '@/lib/agentAuto';

const AGENTS: AgentId[] = ['ceo', 'cfo', 'manager', 'hr'];
const CHECK_MS = 10 * 60 * 1000;

export default function AgentAutoRunner() {
  useEffect(() => {
    const runDue = async () => {
      try {
        const settings = await loadAgentSettings();
        if (!settings.auto_run) return;
        for (const agent of AGENTS) {
          try {
            await runAgent(agent);
          } catch {
            // keep the previous cached result; retry next cycle
          }
        }
      } catch {
        // best-effort background work
      }
    };

    const runNow = async () => {
      for (const agent of AGENTS) {
        try {
          await runAgent(agent);
        } catch {
          // keep the previous cached result
        }
      }
      window.dispatchEvent(new Event('manzo:agents-scanned'));
    };

    const onRunNow = () => { void runNow(); };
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
