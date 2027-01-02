import { useState, useEffect } from 'react';
import { X, Key, Globe, Trash2, AlertTriangle, Loader2, Check, ShieldCheck } from 'lucide-react';
import {
  SERVER_KEY_PROVIDERS, KEYLESS_PROVIDERS, MAPS_PROVIDERS,
  type AppSettings, type SearchProvider, type MapsProvider,
} from '@/lib/liveSearch';

interface Props {
  settings: AppSettings | null;
  onSave: (s: Partial<AppSettings>) => Promise<void>;
  onPurgeDemo: () => Promise<void>;
  onClose: () => void;
}

export default function SettingsModal({ settings, onSave, onPurgeDemo, onClose }: Props) {
  const [searchProvider, setSearchProvider] = useState<SearchProvider>(settings?.search_provider ?? 'duckduckgo');
  const [mapsProvider, setMapsProvider] = useState<MapsProvider>(settings?.maps_provider ?? 'nominatim');
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [purging, setPurging] = useState(false);
  const [purgeConfirm, setPurgeConfirm] = useState(false);
  const [serverKeys, setServerKeys] = useState<Record<string, boolean> | null>(null);
  const [serverStatusError, setServerStatusError] = useState(false);

  useEffect(() => {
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

  const saveProviderPrefs = async () => {
    setSavingPrefs(true);
    await onSave({ search_provider: searchProvider, maps_provider: mapsProvider });
    setSavingPrefs(false);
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
              Search and email providers read keys from the server environment only. No key is sent from or saved in this browser.
            </p>
          </section>
          <section>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2">Live Search Provider</h3>
            <div className="flex flex-col gap-2">
              {[...KEYLESS_PROVIDERS, ...SERVER_KEY_PROVIDERS].map((p) => (
                <button
                  key={p.value}
                  onClick={() => setSearchProvider(p.value)}
                  className={`flex items-center justify-between px-4 py-3 rounded-xl border text-left transition-all ${
                    searchProvider === p.value ? 'border-yellow-400 bg-yellow-50' : 'border-gray-200 hover:border-gray-300'
                  }`}
                >
                  <div>
                    <div className="text-sm font-semibold text-gray-900">{p.label}</div>
                    <div className={`text-xs ${'note' in p && p.value !== 'duckduckgo' && p.value !== 'searxng' ? 'text-gray-400' : 'text-emerald-600'}`}>{p.note}</div>
                  </div>
                  {searchProvider === p.value && <Check size={16} className="text-yellow-600" />}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-gray-400 mt-2">
              Paid search providers use only their server environment keys. No API key can be entered or stored in this browser.
            </p>
          </section>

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
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2">Outreach sending</h3>
            <div className="bg-gray-50 border border-gray-200 rounded-xl p-4">
              <p className="text-sm font-semibold text-gray-700">Server-only email sending</p>
              <p className="text-[11px] text-gray-400 mt-1">
                Approved emails use the server environment key. This browser never accepts or stores an email service key.
              </p>
              {serverKeys?.resend && <p className="text-[11px] text-emerald-600 mt-2">Email service is connected.</p>}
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
