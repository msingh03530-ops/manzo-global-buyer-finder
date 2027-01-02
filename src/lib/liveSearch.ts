export type SearchProvider = 'serper' | 'tavily' | 'firecrawl' | 'apify' | 'duckduckgo' | 'searxng';
export type MapsProvider = 'nominatim';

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

export const SERVER_KEY_PROVIDERS: { value: SearchProvider; label: string; note: string }[] = [
  { value: 'serper', label: 'Serper (Google Search)', note: 'Uses the server environment key' },
  { value: 'tavily', label: 'Tavily', note: 'Uses the server environment key' },
  { value: 'firecrawl', label: 'Firecrawl', note: 'Uses the server environment key' },
  { value: 'apify', label: 'Apify (Google Maps scraper)', note: 'Uses the server environment key' },
];

export const KEYLESS_PROVIDERS: { value: SearchProvider; label: string; note: string }[] = [
  { value: 'duckduckgo', label: 'DuckDuckGo', note: 'Free, no key needed' },
  { value: 'searxng', label: 'SearXNG', note: 'Free public instances, no key needed' },
];

export const MAPS_PROVIDERS: { value: MapsProvider; label: string; note: string }[] = [
  { value: 'nominatim', label: 'OpenStreetMap / Nominatim', note: 'Free geocoding + map pins' },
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

