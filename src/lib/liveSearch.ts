export type SearchProvider = 'serper' | 'tavily' | 'firecrawl' | 'apify' | 'duckduckgo' | 'searxng';
export type MapsProvider = 'nominatim' | 'overpass';

export interface AppSettings {
  id: string;
  mode: 'demo' | 'live';
  search_provider: SearchProvider;
  maps_provider: MapsProvider;
  updated_at: string;
}

export const DEFAULT_SETTINGS: Omit<AppSettings, 'id' | 'updated_at'> = {
  mode: 'demo',
  search_provider: 'duckduckgo',
  maps_provider: 'nominatim',
};

export const API_KEY_PROVIDERS: { value: SearchProvider; label: string; keyLabel: string; keyHint: string; signupUrl: string }[] = [
  {
    value: 'serper',
    label: 'Serper (Google Search)',
    keyLabel: 'Serper API Key',
    keyHint: 'Paste your free-tier key from serper.dev',
    signupUrl: 'https://serper.dev',
  },
  {
    value: 'tavily',
    label: 'Tavily',
    keyLabel: 'Tavily API Key',
    keyHint: 'Paste your free-tier key from tavily.com',
    signupUrl: 'https://tavily.com',
  },
  {
    value: 'firecrawl',
    label: 'Firecrawl',
    keyLabel: 'Firecrawl API Key',
    keyHint: 'Paste your free-tier key from firecrawl.dev',
    signupUrl: 'https://firecrawl.dev',
  },
  {
    value: 'apify',
    label: 'Apify (Google Maps scraper)',
    keyLabel: 'Apify Token + Actor',
    keyHint: 'Format: <token>::<actor-id> e.g. mytoken::aximoorg~google-maps-scraper',
    signupUrl: 'https://apify.com',
  },
];

export const KEYLESS_PROVIDERS: { value: SearchProvider; label: string; note: string }[] = [
  { value: 'duckduckgo', label: 'DuckDuckGo', note: 'Free, no key needed' },
  { value: 'searxng', label: 'SearXNG', note: 'Free public instances, no key needed' },
];

export const MAPS_PROVIDERS: { value: MapsProvider; label: string; note: string }[] = [
  { value: 'nominatim', label: 'OpenStreetMap / Nominatim', note: 'Free geocoding + map pins' },
  { value: 'overpass', label: 'Overpass API', note: 'Free detailed POI lookup' },
];

export interface LiveLead {
  id: string;
  source: string;
  query: string;
  name: string;
  business_type: string;
  industry: string;
  address: string;
  city: string;
  country: string;
  contact_name: string;
  contact_role: string;
  contact_email: string;
  phone: string;
  whatsapp: string;
  website: string;
  lat: number | null;
  lon: number | null;
  description: string;
  match_reason: string;
  match_score: number;
  // Company-compatible extras (live rows have no demo data for these)
  employees: string;
  revenue: string;
  buyer_type: 'buyer' | 'supplier' | 'both';
  verified: boolean;
  instagram: string;
  linkedin: string;
  selling_price: number | null;
  currency: string;
  source_link: string;
}

export type RawLiveResult = Omit<
  LiveLead,
  | 'id'
  | 'query'
  | 'match_reason'
  | 'employees'
  | 'revenue'
  | 'buyer_type'
  | 'verified'
  | 'instagram'
  | 'linkedin'
  | 'selling_price'
  | 'currency'
>;

export interface LiveSearchResponse {
  results?: RawLiveResult[];
  error?: string;
}

// Browser key is now optional: the live-search edge function falls back
// to server-side environment keys (SERPER_API_KEY, TAVILY_API_KEY,
// FIRECRAWL_API_KEY, APIFY_API_KEY) when the user has not pasted one.
// The app therefore never blocks on a missing key — if neither side has
// one, the search itself returns a clear error.
export function providerNeedsKey(provider: SearchProvider): boolean {
  return ['serper', 'tavily', 'firecrawl', 'apify'].includes(provider);
}
