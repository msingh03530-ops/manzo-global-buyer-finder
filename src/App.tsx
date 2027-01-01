import { useCallback, useEffect, useMemo, useState } from 'react';
import { SearchX, Loader2, Sparkles, LayoutGrid, Table2, Globe2, MapPin, Download, Settings, Radio, FlaskConical, KeyRound, Map as MapIcon } from 'lucide-react';
import Header from '@/components/Header';
import Filters, { EMPTY_FILTERS, type FilterState } from '@/components/Filters';
import StatsBar from '@/components/StatsBar';
import CompanyCard from '@/components/CompanyCard';
import CompanyDetail from '@/components/CompanyDetail';
import ResultsTable from '@/components/ResultsTable';
import PitchModal from '@/components/PitchModal';
import OutreachQueue from '@/components/OutreachQueue';
import RepliesPanel from '@/components/RepliesPanel';
import Pipeline from '@/components/Pipeline';
import SavedBuyers from '@/components/SavedBuyers';
import SettingsModal from '@/components/SettingsModal';
import MapView from '@/components/MapView';
import ProductCatalog from '@/components/ProductCatalog';
import EstimatesPanel from '@/components/EstimatesPanel';
import CeoPanel from '@/components/CeoPanel';
import CfoPanel from '@/components/CfoPanel';
import ManagerPanel from '@/components/ManagerPanel';
import HrPanel from '@/components/HrPanel';
import AgentAutoRunner from '@/components/AgentAutoRunner';
import AutoAgentsBanner from '@/components/AutoAgentsBanner';
import { downloadLeadsCsv } from '@/lib/csv';
import { currencyForCountry } from '@/lib/pricing';
import { getAllLeads, putLead, deleteLead as vaultDeleteLead, getKV, setKV } from '@/lib/vault';
import { supabase } from '@/lib/supabase';
import { DEFAULT_SETTINGS, providerNeedsKey, type AppSettings, type LiveLead, type LiveSearchResponse, type RawLiveResult, type SearchProvider, type MapsProvider } from '@/lib/liveSearch';
import { fetchCategories, fetchProducts, type CatalogCategory, type CatalogProduct } from '@/lib/catalog';
import type { VaultLead } from '@/lib/vault';
import type { Company, LeadStatus, SavedBuyerStatus, SavedLead } from '@/lib/types';

const FN_URL = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/live-search`;
const FN_HEADERS = {
  Authorization: `Bearer ${import.meta.env.VITE_SUPABASE_ANON_KEY}`,
  'Content-Type': 'application/json',
};

async function fetchLiveLeads(
  provider: SearchProvider | MapsProvider,
  query: string,
  apiKey: string | null,
): Promise<RawLiveResult[]> {
  const res = await fetch(FN_URL, {
    method: 'POST',
    headers: FN_HEADERS,
    body: JSON.stringify({ provider, query, apiKey }),
  });
  const body = await res.json().catch(() => ({}) as LiveSearchResponse) as LiveSearchResponse;
  if (!res.ok || body.error) {
    throw new Error(body.error || `Live search failed (${res.status})`);
  }
  if (!Array.isArray(body.results)) {
    throw new Error('Unexpected response from live search');
  }
  return body.results;
}

export default function App() {
  const [view, setView] = useState<'discover' | 'pipeline' | 'saved' | 'outreach' | 'catalog' | 'estimates' | 'ceo' | 'cfo' | 'manager' | 'hr'>('discover');
  const [companies, setCompanies] = useState<Company[]>([]);
  const [leads, setLeads] = useState<SavedLead[]>([]);
  const [searchCount, setSearchCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<FilterState>(EMPTY_FILTERS);
  const [selected, setSelected] = useState<Company | null>(null);
  const [pitchCompany, setPitchCompany] = useState<Company | null>(null);
  const [resultView, setResultView] = useState<'cards' | 'table' | 'map'>('cards');
  const [region, setRegion] = useState<'all' | 'india' | 'international'>('all');

  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [apiKeys, setApiKeys] = useState<Record<string, string>>({});
  const [showSettings, setShowSettings] = useState(false);
  const [liveLeads, setLiveLeads] = useState<LiveLead[]>([]);
  const [liveSearching, setLiveSearching] = useState(false);
  const [liveError, setLiveError] = useState<string | null>(null);
  const [hasSearchedLive, setHasSearchedLive] = useState(false);
  const [catalogCategories, setCatalogCategories] = useState<CatalogCategory[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<CatalogProduct[]>([]);

  const mode: 'demo' | 'live' = settings?.mode ?? 'demo';
  const demoMode = mode === 'demo';

  const loadSettings = useCallback(async () => {
    const stored = await getKV<AppSettings>('app_settings');
    if (stored) {
      setSettings({ ...DEFAULT_SETTINGS, ...stored });
    } else {
      const fresh = { id: 'default', ...DEFAULT_SETTINGS, updated_at: new Date().toISOString() } as AppSettings;
      await setKV('app_settings', fresh);
      setSettings(fresh);
    }
  }, []);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    const [compRes, vaultLeads, searchRes] = await Promise.all([
      supabase.from('companies').select('*').order('match_score', { ascending: false }).limit(1000),
      getAllLeads().catch(() => [] as VaultLead[]),
      supabase.from('search_history').select('*', { count: 'exact', head: true }),
    ]);
    if (compRes.error || searchRes.error) {
      setError('Could not load data. Please check your connection and try again.');
    } else {
      setCompanies(compRes.data ?? []);
      setSearchCount(searchRes.count ?? 0);
    }
    setLeads(vaultLeads as unknown as SavedLead[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadSettings();
    loadAll();
    fetchCategories().then(setCatalogCategories).catch(() => undefined);
    fetchProducts().then(setCatalogProducts).catch(() => undefined);
  }, [loadSettings, loadAll]);

  const leadByCompany = useMemo(() => {
    const map: Record<string, SavedLead> = {};
    for (const l of leads) map[l.company_id] = l;
    return map;
  }, [leads]);

  const results = useMemo(() => {
    const q = applied.product.trim().toLowerCase();
    const country = applied.country.trim().toLowerCase();
    const city = applied.city.trim().toLowerCase();
    const type = applied.buyerType;
    const source = demoMode ? companies : liveLeads;
    return source.filter((c) => {
      if (c.match_score < applied.minScore) return false;
      if (type && c.business_type !== type) return false;
      const haystack = [c.name, c.description, c.industry, c.country, c.city, c.contact_name, c.contact_role].join(' ').toLowerCase();
      if (country) {
        // every word of the country (e.g. "united", "states") must appear in the profile
        const countryWords = country.split(/\s+/).filter((w) => w.length > 1);
        if (countryWords.length > 0 && !countryWords.every((w) => haystack.includes(w))) return false;
      }
      if (city && !haystack.includes(city)) return false;
      if (!q) return true;
      return q.split(/\s+/).every((t) => haystack.includes(t));
    });
  }, [companies, liveLeads, demoMode, applied]);

  const regionOf = useCallback((c: Company): 'india' | 'international' =>
    c.country.trim().toLowerCase() === 'india' ? 'india' : 'international', []);

  const regionCounts = useMemo(() => {
    let india = 0;
    for (const c of results) if (regionOf(c) === 'india') india += 1;
    return { india, international: results.length - india };
  }, [results, regionOf]);

  const visibleResults = useMemo(
    () => (region === 'all' ? results : results.filter((c) => regionOf(c) === region)),
    [results, region, regionOf],
  );

  const runLiveSearch = useCallback(async (f: FilterState) => {
    const provider = settings?.search_provider ?? 'duckduckgo';
    const product = f.product.trim();
    const country = f.country.trim();
    const city = f.city.trim();
    const typeLabel = f.buyerType ? f.buyerType.replace(/s$/, '') : 'business';

    // A browser key is optional now — the search server falls back to its
    // own environment keys (e.g. set in Supabase secrets or on Vercel).
    setLiveSearching(true);
    setLiveError(null);
    setHasSearchedLive(true);
    try {
      const queryParts: string[] = [];
      if (product) queryParts.push(product);
      queryParts.push(typeLabel);
      if (city) queryParts.push(city);
      queryParts.push(country ? `${country} buyers suppliers directory` : 'international buyers suppliers directory');
      const query = queryParts.join(' ');

      const providerKey = apiKeys[provider] ?? null;

      // Primary provider search, then enrich locations via the chosen maps provider
      const found = await fetchLiveLeads(provider, query, providerKey);

      // For keyless web results without coordinates, try Nominatim per unique name+location for map pins
      const mapsProvider = settings?.maps_provider ?? 'nominatim';
      const needsGeocode = found.filter((r) => r.lat == null && (r.address || (r.city && r.country)));
      let geocoded: RawLiveResult[] = found;
      if (mapsProvider === 'nominatim' && needsGeocode.length > 0 && needsGeocode.length <= 10) {
        const geoResults = await Promise.allSettled(
          needsGeocode.slice(0, 10).map((r) =>
            fetchLiveLeads('nominatim', `${r.name} ${r.city || r.address}`.trim(), null),
          ),
        );
        geocoded = found.map((r) => {
          const idx = needsGeocode.indexOf(r);
          if (idx === -1) return r;
          const g = geoResults[idx];
          if (g.status === 'fulfilled' && g.value[0]?.lat != null) {
            return { ...r, lat: g.value[0].lat, lon: g.value[0].lon };
          }
          return r;
        });
      }

      if (geocoded.length === 0) {
        throw new Error('The live provider returned no results for this search. Try different keywords.');
      }

      const rows: LiveLead[] = geocoded.map((r) => ({
        ...r,
        id: crypto.randomUUID(),
        query,
        employees: '',
        revenue: '',
        buyer_type: 'buyer' as const,
        verified: false,
        instagram: '',
        linkedin: '',
        selling_price: null,
        currency: currencyForCountry(r.country),
        source_link: r.source_link || r.website,
        match_reason: `Live result from ${r.source} for "${query}"`,
      }));
      // Live results stay in memory only — nothing is saved to the vault
      // unless the user explicitly clicks Save Lead on a result.
      setLiveLeads((prev) => {
        const seen = new Set(prev.map((l) => `${l.source}|${l.name}|${l.city}`));
        return [...rows.filter((l) => !seen.has(`${l.source}|${l.name}|${l.city}`)), ...prev];
      });
    } catch (err) {
      setLiveError(err instanceof Error ? err.message : 'Live search failed. Check your provider settings.');
    } finally {
      setLiveSearching(false);
    }
  }, [settings, apiKeys]);

  const runSearch = useCallback(async () => {
    setApplied({ ...filters });
    setRegion('all');
    setView('discover');
    if (!demoMode) {
      await runLiveSearch(filters);
      return;
    }
    try {
      await supabase.from('search_history').insert({
        query: filters.product.trim(),
        industry: '',
        country: [filters.city.trim(), filters.country.trim()].filter(Boolean).join(', '),
        buyer_type: filters.buyerType,
        result_count: 0,
      });
      setSearchCount((n) => n + 1);
    } catch {
      // search logging is best-effort
    }
  }, [filters, demoMode, runLiveSearch]);

  const updateSettings = useCallback(async (patch: Partial<AppSettings>) => {
    const next = { ...(settings ?? { id: 'default', ...DEFAULT_SETTINGS, updated_at: '' }), ...patch, updated_at: new Date().toISOString() } as AppSettings;
    try {
      await setKV('app_settings', next);
      setSettings(next);
    } catch {
      setError('Could not save settings.');
      return;
    }
    if (patch.mode === 'demo') {
      setLiveLeads([]);
      setHasSearchedLive(false);
      setLiveError(null);
    }
  }, [settings]);

  const saveApiKey = useCallback(async (provider: SearchProvider, key: string) => {
    const next = { ...apiKeys, [provider]: key };
    try {
      await setKV('api_keys', next);
    } catch {
      setError('Could not save the API key in the local vault.');
      return;
    }
    setApiKeys(next);
  }, [apiKeys]);

  useEffect(() => {
    getKV<Record<string, string>>('api_keys')
      .then((stored) => { if (stored) setApiKeys(stored); })
      .catch(() => undefined);
  }, []);

  const savedCount = leads.length;
  const [queueCount, setQueueCount] = useState(0);
  const [hotLeadIds, setHotLeadIds] = useState<Set<string>>(new Set());

  // Pending approval count for the Outreach badge (polls lightly)
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      (async () => {
        try {
          const { count } = await supabase
            .from('outreach_queue')
            .select('id', { count: 'exact', head: true })
            .in('status', ['pending', 'scheduled']);
          if (alive && count != null) setQueueCount(count);
        } catch { /* badge refresh is best-effort */ }
      })();
    };
    refresh();
    const timer = window.setInterval(refresh, 30000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [view]);

  const purgeDemoData = useCallback(async () => {
    const { error: err } = await supabase.from('companies').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    if (err) {
      setError('Could not purge demo data. You may not have permission — check table policies.');
      return;
    }
    setCompanies([]);
    await loadAll();
  }, [loadAll]);

  const saveLead = useCallback(async (company: Company) => {
    const lead: VaultLead = {
      id: crypto.randomUUID(),
      company_id: company.id,
      status: 'new',
      notes: '',
      created_at: new Date().toISOString(),
      company,
    };
    // Optimistic: show the lead as saved immediately; roll back if the vault write fails.
    setLeads((prev) => [lead as unknown as SavedLead, ...prev]);
    try {
      await putLead(lead);
    } catch {
      setLeads((prev) => prev.filter((l) => l.id !== lead.id));
      setError('Could not save this lead to your vault. Please try again.');
    }
  }, []);

  const removeLead = useCallback(async (leadId: string) => {
    setLeads((prev) => prev.filter((l) => l.id !== leadId));
    try {
      await vaultDeleteLead(leadId);
    } catch {
      setError('Could not remove this lead. Please try again.');
    }
  }, []);

  const changeStatus = useCallback(async (leadId: string, status: LeadStatus | SavedBuyerStatus) => {
    let updated: SavedLead | null = null;
    setLeads((prev) => prev.map((l) => {
      if (l.id !== leadId) return l;
      updated = { ...l, status };
      return updated;
    }));
    if (!updated) return;
    try {
      await putLead(updated as unknown as VaultLead);
    } catch {
      setError('Could not update this lead. Please try again.');
    }
  }, []);

  const changeNotes = useCallback(async (leadId: string, notes: string) => {
    let updated: SavedLead | null = null;
    setLeads((prev) => prev.map((l) => {
      if (l.id !== leadId) return l;
      updated = { ...l, notes };
      return updated;
    }));
    if (!updated) return;
    try {
      await putLead(updated as unknown as VaultLead);
    } catch {
      setError('Could not save notes. Please try again.');
    }
  }, []);

  // Load hot flags (interested replies) and refresh with the queue badge
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      (async () => {
        try {
          const { data } = await supabase
            .from('inbound_replies')
            .select('lead_id, is_hot')
            .eq('is_hot', true);
          if (alive) setHotLeadIds(new Set((data ?? []).map((r) => r.lead_id)));
        } catch { /* best-effort */ }
      })();
    };
    refresh();
    return () => { alive = false; };
  }, [view]);

  const exportCsv = useCallback(() => {
    if (leads.length === 0) return;
    const stamp = new Date().toISOString().slice(0, 10);
    downloadLeadsCsv(leads, `manzo-global-leads-${stamp}.csv`);
  }, [leads]);

  const modeIsUsable = true; // server-side env keys make browser keys optional

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-200 via-indigo-100 to-amber-100 bg-fixed text-slate-900">
      <Header
        view={view}
        onViewChange={setView}
        outreachCount={queueCount}
        savedCount={savedCount}
        mode={mode}
        onModeChange={(m) => {
          updateSettings({ mode: m });
        }}
        onOpenSettings={() => setShowSettings(true)}
      />

      <main className="max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 pt-24 pb-8 lg:pl-[16.5rem] flex flex-col gap-6">
        <AutoAgentsBanner />
        {error && (
          <div className="flex items-center justify-between gap-3 bg-red-50 border border-red-200 text-red-700 text-sm rounded-xl px-4 py-3">
            <span>{error}</span>
            <button onClick={() => setError(null)} className="text-red-500 hover:text-red-700 font-medium shrink-0">Dismiss</button>
          </div>
        )}

        {view === 'discover' && (
          <>
            <section className="relative overflow-hidden glass rounded-3xl px-6 py-8 sm:px-10 sm:py-12">
              <div className="absolute -top-20 -right-20 w-64 h-64 rounded-full bg-yellow-300/30 blur-3xl" />
              <div className="absolute -bottom-24 -left-16 w-56 h-56 rounded-full bg-sky-300/30 blur-3xl" />
              <div className="relative max-w-2xl">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-yellow-800 bg-white/60 border border-white/70 px-3 py-1 rounded-full backdrop-blur-sm">
                    <Sparkles size={13} /> B2B Buyer & Lead Finder
                  </span>
                  <span className={`inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide px-3 py-1 rounded-full backdrop-blur-sm ${
                    demoMode ? 'bg-gray-900/85 text-yellow-300' : 'bg-emerald-500/90 text-white'
                  }`}>
                    {demoMode ? <FlaskConical size={12} /> : <Radio size={12} />}
                    {demoMode ? 'Demo data' : 'Live data'}
                  </span>
                </div>
                <h1 className="mt-4 text-2xl sm:text-3xl lg:text-4xl font-bold tracking-tight text-gray-900 leading-tight">
                  Discover businesses, buyers, suppliers &amp; opportunities worldwide.
                </h1>
                <p className="text-sm text-gray-600 mt-2">Discover, qualify and connect with buyers for your published catalog.</p>
              </div>
            </section>

            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-gray-900">Global Buyer Search</h2>
              </div>
            </div>

            <Filters filters={filters} onChange={setFilters} onSearch={runSearch} searching={liveSearching || loading} />

            <section className="relative overflow-hidden glass rounded-3xl p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3 px-1">
                <h2 className="text-base sm:text-lg font-bold tracking-tight text-gray-900">Global Buyer Map</h2>
                <span className="text-[11px] text-gray-500">OpenStreetMap — worldwide leads with locations</span>
              </div>
              <MapView
                leads={visibleResults.map((c) => ({
                  id: c.id,
                  name: c.name,
                  lat: 'lat' in c ? ((c as unknown as { lat?: number | null }).lat ?? null) : null,
                  lon: 'lon' in c ? ((c as unknown as { lon?: number | null }).lon ?? null) : null,
                  address: c.address,
                  business_type: c.business_type,
                }))}
                demoMode={demoMode}
              />
            </section>

            <StatsBar
              totalCompanies={demoMode ? companies.length : liveLeads.length}
              resultCount={visibleResults.length}
              savedCount={savedCount}
              searchCount={searchCount}
              loading={loading}
            />

            {!demoMode && liveError && (
              <div className="flex items-start justify-between gap-3 bg-amber-50 border border-amber-300 text-amber-800 text-sm rounded-xl px-4 py-3">
                <span className="flex items-start gap-2">
                  <KeyRound size={16} className="shrink-0 mt-0.5" />
                  {liveError}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button onClick={() => setShowSettings(true)} className="font-semibold underline">Open Settings</button>
                  <button onClick={() => setLiveError(null)} className="text-amber-600 hover:text-amber-800">Dismiss</button>
                </div>
              </div>
            )}

            {loading ? (
              <div className="flex items-center justify-center py-24 text-gray-500 gap-3">
                <Loader2 size={20} className="animate-spin" />
                <span className="text-sm">Loading the global directory…</span>
              </div>
            ) : !demoMode && liveSearching ? (
              <div className="flex items-center justify-center py-24 text-gray-500 gap-3">
                <Loader2 size={20} className="animate-spin" />
                <span className="text-sm">Searching the live web via {settings?.search_provider}…</span>
              </div>
            ) : results.length === 0 ? (
              <div className="bg-white border border-dashed border-gray-300 rounded-2xl py-20 flex flex-col items-center text-center px-6">
                <span className="flex items-center justify-center w-14 h-14 rounded-2xl bg-yellow-50 text-yellow-500 mb-4">
                  <SearchX size={26} />
                </span>
                <h3 className="font-semibold text-gray-900">
                  {!demoMode && hasSearchedLive ? 'No live results found' : 'No companies match your search'}
                </h3>
                <p className="text-sm text-gray-500 mt-1">
                  {!demoMode && hasSearchedLive
                    ? 'The provider returned nothing. Try different keywords or another provider in Settings.'
                    : 'Try different keywords, a wider location, or clearing the filters.'}
                </p>
                <button
                  onClick={() => { setFilters(EMPTY_FILTERS); setApplied(EMPTY_FILTERS); }}
                  className="mt-4 text-sm font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 px-5 py-2 rounded-xl transition-colors"
                >
                  Reset search
                </button>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center gap-3">
                  <h2 className="text-sm font-semibold text-gray-500">
                    {visibleResults.length} {visibleResults.length === 1 ? 'company' : 'companies'} found
                  </h2>
                  <div className="flex items-center gap-1 bg-gray-100 rounded-full p-1">
                    {([
                      { key: 'all', label: 'All', icon: Globe2, count: results.length },
                      { key: 'india', label: 'India', icon: MapPin, count: regionCounts.india },
                      { key: 'international', label: 'International', icon: Globe2, count: regionCounts.international },
                    ] as const).map((t) => (
                      <button
                        key={t.key}
                        onClick={() => setRegion(t.key)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                          region === t.key ? 'bg-yellow-400 text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'
                        }`}
                      >
                        <t.icon size={13} /> {t.label}
                        <span className={`text-[10px] font-bold ${region === t.key ? 'text-gray-700' : 'text-gray-400'}`}>({t.count})</span>
                      </button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1 bg-gray-100 rounded-full p-1 ml-auto">
                    <button
                      onClick={() => setResultView('cards')}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                        resultView === 'cards' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'
                      }`}
                    >
                      <LayoutGrid size={13} /> Cards
                    </button>
                    <button
                      onClick={() => setResultView('table')}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                        resultView === 'table' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'
                      }`}
                    >
                      <Table2 size={13} /> Table
                    </button>
                    <button
                      onClick={() => setResultView('map')}
                      className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                        resultView === 'map' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'
                      }`}
                    >
                      <MapIcon size={13} /> Map
                    </button>
                  </div>
                </div>
                {resultView === 'map' ? (
                  <MapView
                    leads={visibleResults.map((c) => ({
                      id: c.id,
                      name: c.name,
                      lat: 'lat' in c ? ((c as unknown as { lat?: number | null }).lat ?? null) : null,
                      lon: 'lon' in c ? ((c as unknown as { lon?: number | null }).lon ?? null) : null,
                      address: c.address,
                      business_type: c.business_type,
                    }))}
                    demoMode={demoMode}
                  />
                ) : resultView === 'cards' ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                    {visibleResults.map((c) => (
                      <CompanyCard
                        key={c.id}
                        company={c}
                        product={applied.product}
                        savedLeadId={leadByCompany[c.id]?.id ?? null}
                        onSave={saveLead}
                        onRemove={removeLead}
                        onOpen={setSelected}
                        onPitch={setPitchCompany}
                      />
                    ))}
                  </div>
                ) : (
                  <ResultsTable
                    companies={visibleResults}
                    product={applied.product}
                    leadByCompany={leadByCompany}
                    onSave={saveLead}
                    onRemove={removeLead}
                    onOpen={setSelected}
                    onPitch={setPitchCompany}
                  />
                )}
              </>
            )}
          </>
        )}

        {view === 'catalog' && <ProductCatalog />}

        {view === 'estimates' && <EstimatesPanel />}

        {view === 'ceo' && <CeoPanel />}

        {view === 'cfo' && <CfoPanel />}

        {view === 'manager' && <ManagerPanel />}

        {view === 'hr' && <HrPanel />}

        {view === 'outreach' && (
          <div className="flex flex-col gap-8">
            <OutreachQueue resendKey={apiKeys.resend ?? null} fromEmail="" />
            <div className="border-t border-gray-100" />
            <RepliesPanel
              leads={leads
                .filter((l) => l.company?.contact_email)
                .map((l) => ({ id: l.id, companyName: l.company?.name ?? '', contactEmail: l.company?.contact_email ?? '' }))}
              onProcessed={() => {
                // refresh hot flags + queue badge
                setQueueCount((n) => n);
              }}
            />
          </div>
        )}

        {view === 'saved' && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-gray-900">Saved Buyers</h1>
                <p className="text-sm text-gray-500 mt-1">
                  Your bookmarked leads with quick status tags. Tap New, Contacted, or Replied to update.
                </p>
              </div>
              <button
                onClick={exportCsv}
                disabled={leads.length === 0}
                className="flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 active:scale-[0.98] rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100"
                title="Download all saved leads as CSV (UTF-8)"
              >
                <Download size={15} /> Export Leads to CSV
              </button>
            </div>
            <SavedBuyers
              leads={leads}
              hotLeadIds={hotLeadIds}
              onRemove={removeLead}
              onStatusChange={changeStatus}
              onOpen={setSelected}
            />
          </>
        )}

        {view === 'pipeline' && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1 className="text-2xl font-bold tracking-tight text-gray-900">Lead Pipeline</h1>
                <p className="text-sm text-gray-500 mt-1">
                  Track every saved company through your sales stages. Status and notes save automatically.
                </p>
              </div>
              <button
                onClick={exportCsv}
                disabled={leads.length === 0}
                className="flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 active:scale-[0.98] rounded-xl transition-all disabled:opacity-40 disabled:cursor-not-allowed disabled:active:scale-100"
                title="Download all saved leads as CSV (UTF-8)"
              >
                <Download size={15} /> Export Leads to CSV
              </button>
            </div>
            <Pipeline
              leads={leads}
              leadByCompany={leadByCompany}
              onRemove={removeLead}
              onStatusChange={changeStatus}
              onNotesChange={changeNotes}
              onOpen={setSelected}
            />
          </>
        )}

      </main>

      <AgentAutoRunner />

      <footer className="border-t border-slate-200 mt-8 lg:ml-60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-gray-400">
          <span>© {new Date().getFullYear()} Manzo Global Enterprise. All rights reserved.</span>
          <span>B2B Buyer & Lead Finder Platform</span>
        </div>
      </footer>

      {selected && (
        <CompanyDetail
          company={selected}
          product={applied.product}
          leadId={leadByCompany[selected.id]?.id ?? null}
          savedLeadId={leadByCompany[selected.id]?.id ?? null}
          onSave={saveLead}
          onRemove={removeLead}
          onPitch={setPitchCompany}
          onClose={() => setSelected(null)}
        />
      )}

      {pitchCompany && (
        <PitchModal
          company={pitchCompany}
          product={applied.product}
          leadId={leadByCompany[pitchCompany.id]?.id ?? null}
          catalog={{ categories: catalogCategories, products: catalogProducts, leadId: leadByCompany[pitchCompany.id]?.id ?? null }}
          onClose={() => setPitchCompany(null)}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          onSave={updateSettings}
          onSaveKey={saveApiKey}
          onPurgeDemo={purgeDemoData}
          onClose={() => setShowSettings(false)}
        />
      )}
    </div>
  );
}
