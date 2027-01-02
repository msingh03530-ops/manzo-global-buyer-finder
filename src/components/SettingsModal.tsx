import { useState, useEffect } from 'react';
import { X, Key, Globe, Trash2, AlertTriangle, ExternalLink, Loader2, Check, ShieldCheck } from 'lucide-react';
import { getKV, setKV } from '@/lib/vault';
import { supabase } from '@/lib/supabase';
import {
  API_KEY_PROVIDERS, KEYLESS_PROVIDERS, MAPS_PROVIDERS,
  type AppSettings, type SearchProvider, type MapsProvider,
} from '@/lib/liveSearch';

interface Props {
  settings: AppSettings | null;
  onSave: (s: Partial<AppSettings>) => Promise<void>;
  onSaveKey: (provider: SearchProvider, key: string) => Promise<void>;
  onPurgeDemo: () => Promise<void>;
  onClose: () => void;
}

export default function SettingsModal({ settings, onSave, onSaveKey, onPurgeDemo, onClose }: Props) {
  const [searchProvider, setSearchProvider] = useState<SearchProvider>(settings?.search_provider ?? 'duckduckgo');
  const [mapsProvider, setMapsProvider] = useState<MapsProvider>(settings?.maps_provider ?? 'nominatim');
  const [keyDrafts, setKeyDrafts] = useState<Record<string, string>>({});
  const [keyStatus, setKeyStatus] = useState<Record<string, 'saving' | 'saved' | 'error'>>({});
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [purging, setPurging] = useState(false);
  const [purgeConfirm, setPurgeConfirm] = useState(false);
  const [resendDraft, setResendDraft] = useState('');
  const [resendStatus, setResendStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [serverKeys, setServerKeys] = useState<Record<string, boolean> | null>(null);
  const [serverStatusError, setServerStatusError] = useState(false);

  useEffect(() => {
    getKV<Record<string, string>>('api_keys')
      .then((stored) => { if (stored?.resend) setResendStatus('saved'); })
      .catch(() => undefined);
    // Server-side key presence only (true/false) — values stay on the server.
    fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/live-search`, {
      headers: {
        Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
        apikey: import.meta.env.VITE_SUPABASE_ANON_KEY,
      },
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((b) => {
        if (b?.keys) setServerKeys(b.keys as Record<string, boolean>);
        else setServerStatusError(true);
      })
      .catch(() => setServerStatusError(true));
  }, []);

  const saveResendKey = async () => {
    const key = resendDraft.trim();
    if (!key) return;
    setResendStatus('saving');
    try {
      const stored = await getKV<Record<string, string>>('api_keys').catch(() => ({}) as Record<string, string>);
      await setKV('api_keys', { ...(stored ?? {}), resend: key });
      setResendStatus('saved');
      setResendDraft('');
    } catch {
      setResendStatus('error');
    }
  };

  const needsKey = (p: SearchProvider) => ['serper', 'tavily', 'firecrawl', 'apify'].includes(p);

  const saveProviderPrefs = async () => {
    setSavingPrefs(true);
    await onSave({ search_provider: searchProvider, maps_provider: mapsProvider });
    setSavingPrefs(false);
  };

  const saveKey = async (provider: SearchProvider) => {
    const key = (keyDrafts[provider] ?? '').trim();
    if (!key) return;
    setKeyStatus((s) => ({ ...s, [provider]: 'saving' }));
    try {
      await onSaveKey(provider, key);
      setKeyStatus((s) => ({ ...s, [provider]: 'saved' }));
      setKeyDrafts((d) => ({ ...d, [provider]: '' }));
    } catch {
      setKeyStatus((s) => ({ ...s, [provider]: 'error' }));
    }
  };

  const purge = async () => {
    setPurging(true);
    try {
      await onPurgeDemo();
      setPurgeConfirm(false);
    } finally {
      setPurging(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-2xl max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
          <div className="flex items-center gap-2">
            <span className="flex items-center justify-center w-8 h-8 rounded-lg bg-yellow-100 text-yellow-700">
              <Key size={16} />
            </span>
            <h2 className="text-base font-bold text-gray-900">Settings — API Integration</h2>
          </div>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-gray-100 text-gray-500 transition-colors" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="px-5 py-4 overflow-y-auto flex-1 flex flex-col gap-5">
          <section className="bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-gray-500 mb-2">
              <ShieldCheck size={13} /> Server key status (values never leave the server)
            </div>
            {serverKeys === null && !serverStatusError ? (
              <p className="text-[11px] text-gray-400">Checking…</p>
            ) : serverStatusError ? (
              <p className="text-[11px] text-red-500">Search service could not be reached. Use DuckDuckGo or try again after the service is published.</p>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(serverKeys ?? {}).map(([name, present]) => (
                  <span key={name} className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-full ${
                    present ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-400'
                  }`}>
                    <span className={`w-1.5 h-1.5 rounded-full ${present ? 'bg-emerald-500' : 'bg-gray-300'}`} />
                    {name}: {present ? 'set on server' : 'not set'}
                  </span>
                ))}
              </div>
            )}
            <p className="text-[11px] text-gray-400 mt-2">
              Keys available to the Supabase search service work automatically — no browser key needed. Vercel-only keys are not visible to this service.
            </p>
          </section>
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2">Live Search Provider</h3>
            <div className="flex flex-col gap-2">
              {KEYLESS_PROVIDERS.map((p) => (
                <button
                  key={p.value}
                  onClick={() => setSearchProvider(p.value)}
                  className={`flex items-center justify-between px-4 py-3 rounded-xl border text-left transition-all ${
                    searchProvider === p.value ? 'border-yellow-400 bg-yellow-50' : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold text-gray-900">{p.label}</div>
                    <div className="text-xs text-emerald-600">{p.note}</div>
                  </div>
                  {searchProvider === p.value && <Check size={16} className="text-yellow-600" />}
                </button>
              ))}
              {API_KEY_PROVIDERS.map((p) => (
                <button
                  key={p.value}
                  onClick={() => setSearchProvider(p.value)}
                  className={`flex items-center justify-between px-4 py-3 rounded-xl border text-left transition-all ${
                    searchProvider === p.value ? 'border-yellow-400 bg-yellow-50' : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold text-gray-900">{p.label}</div>
                    <div className="text-xs text-gray-400">Free tier — API key required</div>
                  </div>
                  {searchProvider === p.value && <Check size={16} className="text-yellow-600" />}
                </button>
              ))}
            </div>
          </section>

          {needsKey(searchProvider) && (() => {
            const p = API_KEY_PROVIDERS.find((x) => x.value === searchProvider)!;
            return (
              <section className="bg-gray-50 border border-gray-200 rounded-xl p-4">
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-gray-700">{p.keyLabel}</label>
                  <a href={p.signupUrl} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-[11px] font-medium text-yellow-600 hover:text-yellow-700">
                    Get a free key <ExternalLink size={11} />
                  </a>
                </div>
                <div className="flex gap-2">
                  <input
                    type="password"
                    value={keyDrafts[p.value] ?? ''}
                    onChange={(e) => setKeyDrafts((d) => ({ ...d, [p.value]: e.target.value }))}
                    placeholder={p.keyHint}
                    className="flex-1 px-3 py-2 text-sm bg-white border border-gray-200 rounded-lg outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100"
                  />
                  <button
                    onClick={() => void saveKey(p.value)}
                    disabled={!(keyDrafts[p.value] ?? '').trim() || keyStatus[p.value] === 'saving'}
                    className="px-4 py-2 text-xs font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                  >
                    {keyStatus[p.value] === 'saving' ? <Loader2 size={13} className="animate-spin" /> : keyStatus[p.value] === 'saved' ? <Check size={13} /> : 'Save'}
                  </button>
                </div>
                <p className="text-[11px] text-gray-400 mt-2">
                  Saved in your own browser vault only — it is sent only with this search request. A key available to the Supabase search service is the safer option.
                </p>
                {keyStatus[p.value] === 'error' && (
                  <p className="text-[11px] text-red-500 mt-1">Could not save the key. Try again.</p>
                )}
                {keyStatus[p.value] === 'saved' && (
                  <p className="text-[11px] text-emerald-600 mt-1">Key saved. Switch to Live mode to use it.</p>
                )}
              </section>
            );
          })()}

          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2 flex items-center gap-1.5">
              <Globe size={13} /> Maps &amp; Store Locations (worldwide, free)
            </h3>
            <div className="flex flex-col gap-2">
              {MAPS_PROVIDERS.map((p) => (
                <button
                  key={p.value}
                  onClick={() => setMapsProvider(p.value)}
                  className={`flex items-center justify-between px-4 py-3 rounded-xl border text-left transition-all ${
                    mapsProvider === p.value ? 'border-yellow-400 bg-yellow-50' : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold text-gray-900">{p.label}</div>
                    <div className="text-xs text-emerald-600">{p.note}</div>
                  </div>
                  {mapsProvider === p.value && <Check size={16} className="text-yellow-600" />}
                </button>
              ))}
            </div>
          </section>

          <section className="border-t border-gray-100 pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2">Outreach sending (Resend, free tier)</h3>
            <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
              <div className="flex items-center justify-between mb-2">
                <label className="text-xs font-semibold text-gray-700">Resend API key — sends approved emails directly</label>
                <a href="https://resend.com" target="_blank" rel="noreferrer" className="flex items-center gap-1 text-[11px] font-medium text-yellow-600 hover:text-yellow-700">
                  Get a free key <ExternalLink size={11} />
                </a>
              </div>
              <div className="flex gap-2">
                <input
                  type="password"
                  value={resendDraft}
                  onChange={(e) => setResendDraft(e.target.value)}
                  placeholder="re_..."
                  className="flex-1 px-3 py-2 text-sm bg-white border border-gray-200 rounded-lg outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100"
                />
                <button
                  onClick={() => void saveResendKey()}
                  disabled={!(resendDraft ?? '').trim() || resendStatus === 'saving'}
                  className="px-4 py-2 text-xs font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 rounded-lg transition-colors disabled:opacity-40 disabled:cursor-not-allowed shrink-0"
                >
                  {resendStatus === 'saving' ? <Loader2 size={13} className="animate-spin" /> : resendStatus === 'saved' ? <Check size={13} /> : 'Save'}
                </button>
              </div>
              <p className="text-[11px] text-gray-400 mt-2">
                Saved in your own browser vault only. For the most secure setup, keep RESEND_API_KEY on the server so no key ever touches the browser.
              </p>
              {resendStatus === 'saved' && <p className="text-[11px] text-emerald-600 mt-1">Key saved.</p>}
              {resendStatus === 'error' && <p className="text-[11px] text-red-500 mt-1">Could not save the key. Try again.</p>}
            </div>
          </section>

          <button
            onClick={() => void saveProviderPrefs()}
            disabled={savingPrefs}
            className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 transition-colors disabled:opacity-50"
          >
            {savingPrefs ? <Loader2 size={15} className="animate-spin" /> : <Check size={15} />}
            Save Provider Preferences
          </button>

          <section className="border-t border-gray-100 pt-4">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2">Production</h3>
            {!purgeConfirm ? (
              <button
                onClick={() => setPurgeConfirm(true)}
                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl font-medium text-red-600 bg-red-50 hover:bg-red-100 transition-colors text-sm"
              >
                <Trash2 size={14} /> Purge / Disable Demo Data
              </button>
            ) : (
              <div className="bg-red-50 border border-red-200 rounded-xl p-4">
                <div className="flex items-start gap-2 text-sm text-red-700">
                  <AlertTriangle size={16} className="shrink-0 mt-0.5" />
                  <span>This permanently deletes all seeded demo companies from the directory. Saved leads referencing them will also be removed. This cannot be undone.</span>
                </div>
                <div className="flex gap-2 mt-3">
                  <button
                    onClick={() => setPurgeConfirm(false)}
                    className="flex-1 py-2 rounded-lg text-sm font-medium text-gray-600 bg-white border border-gray-200 hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={() => void purge()}
                    disabled={purging}
                    className="flex-1 py-2 rounded-lg text-sm font-semibold text-white bg-red-600 hover:bg-red-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5"
                  >
                    {purging ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
                    Delete permanently
                  </button>
                </div>
              </div>
            )}
            <p className="text-[11px] text-gray-400 mt-2">
              For production use: removes all demo/sample companies so only live web-fetched leads remain.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
