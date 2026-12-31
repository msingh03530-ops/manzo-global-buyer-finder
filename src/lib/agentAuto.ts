// Auto-run scheduler for the advisory AI agents (CEO, CFO, Manager, HR).
// Default OFF — the founder must explicitly switch it on. When on, each
// agent runs at most once per interval and its latest result is cached in
// the local vault so panels can show it on open. Agents stay advisory:
// this only fetches analyses, never sends messages or mutates the DB.

import { useCallback, useEffect, useState } from 'react';
import { getKV, setKV } from './vault';
import { fetchCeoBrief } from './ceo';
import { runGatekeeper } from './cfo';
import { fetchManagerPlan } from './manager';
import { fetchHrReview } from './hr';

export type AgentId = 'ceo' | 'cfo' | 'manager' | 'hr';

export interface AgentAutoSettings {
  auto_run: boolean;
  last_run: Partial<Record<AgentId, number>>;
}

const SETTINGS_KEY = 'agent_auto_settings';
export const AGENT_INTERVAL_MS = 6 * 60 * 60 * 1000; // 6 hours

export async function loadAgentSettings(): Promise<AgentAutoSettings> {
  const stored = await getKV<AgentAutoSettings>(SETTINGS_KEY);
  return { auto_run: false, last_run: {}, ...stored };
}

async function saveAgentSettings(settings: AgentAutoSettings): Promise<void> {
  await setKV(SETTINGS_KEY, settings);
}

export async function getCachedResult<T>(agent: AgentId): Promise<T | null> {
  return getKV<T>(`agent_result_${agent}`);
}

export async function runAgent(agent: AgentId): Promise<void> {
  if (agent === 'ceo') {
    await setKV('agent_result_ceo', await fetchCeoBrief(''));
  } else if (agent === 'cfo') {
    await setKV('agent_result_cfo', await runGatekeeper(
      [],
      'Automatic routine risk sweep. No specific document supplied — flag anything in the current pipeline that needs attention, and say what documents you would need for a deeper audit.',
      '',
    ));
  } else if (agent === 'manager') {
    await setKV('agent_result_manager', await fetchManagerPlan(''));
  } else {
    await setKV('agent_result_hr', await fetchHrReview('', '', ''));
  }
  const settings = await loadAgentSettings();
  settings.last_run = { ...settings.last_run, [agent]: Date.now() };
  await saveAgentSettings(settings);
}

export function useAgentAuto() {
  const [settings, setSettings] = useState<AgentAutoSettings | null>(null);
  useEffect(() => {
    loadAgentSettings().then(setSettings).catch(() => undefined);
  }, []);
  const toggle = useCallback(async () => {
    const current = settings ?? await loadAgentSettings();
    const next = { ...current, auto_run: !current.auto_run };
    await saveAgentSettings(next);
    setSettings(next);
  }, [settings]);
  return { settings, toggle };
}

export function useCachedResult<T>(agent: AgentId) {
  const [cached, setCached] = useState<T | null>(null);
  useEffect(() => {
    getCachedResult<T>(agent).then((r) => { if (r) setCached(r); }).catch(() => undefined);
  }, [agent]);
  return cached;
}
