type RequestLike = {
  method?: string;
  body?: unknown;
  headers: Record<string, string | string[] | undefined>;
};

type ResponseLike = {
  status: (code: number) => ResponseLike;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
};

type Result = {
  source: string;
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
  match_score: number;
  source_link: string;
};

const headers = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, Apikey',
};
const rateBuckets = new Map<string, { count: number; startedAt: number }>();
const userAgent = 'ManzoGlobalLeadFinder/1.0 (lead discovery tool)';

function text(value: unknown, max = 500): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function hostOf(value: string): string {
  try { return new URL(value).hostname.replace(/^www\./, ''); } catch { return ''; }
}

function emailFrom(value: string): string {
  return value.match(/[\w.+-]+@[\w-]+\.[\w.]{2,}/)?.[0] ?? '';
}

function phoneFrom(value: string): string {
  return value.match(/\+?\d[\d\s()-]{7,}\d/)?.[0]?.trim().slice(0, 24) ?? '';
}

function result(source: string, title: unknown, url: unknown, description: unknown, extra: Partial<Result> = {}): Result {
  const website = text(url);
  const details = text(description);
  return {
    source,
    name: text(title, 150) || hostOf(website) || 'Unknown',
    business_type: '',
    industry: '',
    address: '',
    city: '',
    country: '',
    contact_name: '',
    contact_role: '',
    contact_email: emailFrom(details),
    phone: phoneFrom(details),
    whatsapp: '',
    website,
    lat: null,
    lon: null,
    description: details,
    match_score: 70,
    source_link: website,
    ...extra,
  };
}

async function fetchWithTimeout(url: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25000);
  try { return await fetch(url, { ...init, signal: controller.signal }); }
  finally { clearTimeout(timeout); }
}

async function searchSerper(query: string, key: string): Promise<Result[]> {
  const response = await fetchWithTimeout('https://google.serper.dev/search', {
    method: 'POST',
    headers: { 'X-API-KEY': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ q: query, num: 20 }),
  });
  if (!response.ok) throw new Error(`Serper returned ${response.status}`);
  const body = await response.json() as { organic?: Array<{ title?: string; link?: string; snippet?: string }> };
  return (body.organic ?? []).slice(0, 20).map((item) => result('serper', item.title, item.link, item.snippet));
}

async function searchTavily(query: string, key: string): Promise<Result[]> {
  const response = await fetchWithTimeout('https://api.tavily.com/search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_key: key, query, max_results: 20, search_depth: 'basic' }),
  });
  if (!response.ok) throw new Error(`Tavily returned ${response.status}`);
  const body = await response.json() as { results?: Array<{ title?: string; url?: string; content?: string }> };
  return (body.results ?? []).slice(0, 20).map((item) => result('tavily', item.title, item.url, item.content));
}

async function searchFirecrawl(query: string, key: string): Promise<Result[]> {
  const response = await fetchWithTimeout('https://api.firecrawl.dev/v1/search', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, limit: 15 }),
  });
  if (!response.ok) throw new Error(`Firecrawl returned ${response.status}`);
  const body = await response.json() as { data?: Array<{ title?: string; url?: string; description?: string; markdown?: string }> };
  return (body.data ?? []).slice(0, 15).map((item) => result('firecrawl', item.title, item.url, item.description || item.markdown));
}

async function searchApify(query: string, keyAndActor: string): Promise<Result[]> {
  const [token, actorId] = keyAndActor.split('::').map((value) => value.trim());
  if (!token || !actorId) throw new Error('Apify server key must use token::actor-id format');
  const response = await fetchWithTimeout(`https://api.apify.com/v2/acts/${encodeURIComponent(actorId)}/run-sync-get-dataset-items?timeout=60`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ searchStringsArray: [query], maxCrawledPlaces: 20 }),
  });
  if (!response.ok) throw new Error(`Apify returned ${response.status}`);
  const rows = await response.json() as Array<Record<string, unknown>>;
  return rows.slice(0, 20).map((row) => {
    const name = text(row.title, 150) || text(row.name, 150) || 'Unknown';
    const address = text(row.address, 300);
    const website = text(row.website, 500) || text(row.url, 500);
    const lat = Number(row.lat ?? row.latitude);
    const lon = Number(row.lng ?? row.longitude);
    return result('apify', name, website, text(row.description, 500) || address, {
      address,
      city: text(row.city, 80),
      country: text(row.country, 80),
      phone: text(row.phoneNumber, 24) || phoneFrom(JSON.stringify(row)),
      lat: Number.isFinite(lat) ? lat : null,
      lon: Number.isFinite(lon) ? lon : null,
      contact_email: emailFrom(JSON.stringify(row)),
      source_link: website || `https://www.google.com/maps/search/${encodeURIComponent(name)}`,
    });
  });
}

async function searchDuckDuckGo(query: string): Promise<Result[]> {
  for (const endpoint of ['https://html.duckduckgo.com/html/', 'https://lite.duckduckgo.com/lite/']) {
    try {
      const response = await fetchWithTimeout(`${endpoint}?q=${encodeURIComponent(query)}`, { headers: { 'User-Agent': userAgent } });
      if (!response.ok) continue;
      const html = await response.text();
      const found: Result[] = [];
      const block = /<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>([\s\S]*?)(?=<a[^>]+class="result__a"|<\/body>)/g;
      let match: RegExpExecArray | null;
      while ((match = block.exec(html)) && found.length < 20) {
        let link = match[1].replace(/&amp;/g, '&');
        const redirect = link.match(/uddg=([^&]+)/);
        if (redirect) link = decodeURIComponent(redirect[1]);
        if (/^https?:\/\//.test(link)) found.push(result('duckduckgo', match[2].replace(/<[^>]+>/g, ''), link, match[3].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ')));
      }
      if (found.length) return found;
    } catch { /* try the next free provider endpoint */ }
  }
  throw new Error('DuckDuckGo did not return results');
}

async function searchSearxng(query: string): Promise<Result[]> {
  for (const instance of ['https://searx.be', 'https://search.bus-hit.me', 'https://paulgo.io']) {
    try {
      const response = await fetchWithTimeout(`${instance}/search?q=${encodeURIComponent(query)}&format=json`, { headers: { 'User-Agent': userAgent, Accept: 'application/json' } });
      if (!response.ok) continue;
      const body = await response.json() as { results?: Array<{ title?: string; url?: string; content?: string }> };
      return (body.results ?? []).slice(0, 20).map((item) => result('searxng', item.title, item.url, item.content));
    } catch { /* try the next free provider endpoint */ }
  }
  throw new Error('SearXNG did not return results');
}

async function geocode(query: string): Promise<Result[]> {
  const response = await fetchWithTimeout(`https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(query)}&format=json&limit=1`, { headers: { 'User-Agent': userAgent } });
  if (!response.ok) return [];
  const rows = await response.json() as Array<{ lat?: string; lon?: string; display_name?: string }>;
  const lat = Number(rows[0]?.lat);
  const lon = Number(rows[0]?.lon);
  return Number.isFinite(lat) && Number.isFinite(lon)
    ? [result('nominatim', query, '', 'Geocoded location', { address: text(rows[0]?.display_name, 300), lat, lon, source_link: '' })]
    : [];
}

function classifySignals(results: Result[], companyName: string) {
  return results.slice(0, 10).map((item) => {
    const content = `${item.name} ${item.description}`.toLowerCase();
    const kind = /(funding|raised|series [a-c]|investment|acquisition)/.test(content)
      ? 'funding'
      : /(hiring|careers|vacancy|job opening)/.test(content) ? 'hiring'
        : /(launch|relaunch|expansion|new office|new branch)/.test(content) ? 'website_change' : 'activity';
    const severity = kind === 'funding' ? 'alert' : kind === 'activity' ? 'info' : 'watch';
    return { kind, severity, title: item.name || `${companyName} mention`, detail: item.description.slice(0, 300), source: item.source, url: item.source_link };
  });
}

function bodyOf(req: RequestLike): Record<string, unknown> {
  if (req.body && typeof req.body === 'object') return req.body as Record<string, unknown>;
  if (typeof req.body === 'string') {
    try { return JSON.parse(req.body) as Record<string, unknown>; } catch { return {}; }
  }
  return {};
}

function key(name: string): string { return (process.env[name] ?? '').trim(); }

function limited(req: RequestLike): boolean {
  const forwarded = req.headers['x-forwarded-for'];
  const client = Array.isArray(forwarded) ? forwarded[0] : forwarded?.split(',')[0] || 'unknown';
  const now = Date.now();
  const current = rateBuckets.get(client);
  if (!current || now - current.startedAt >= 60000) { rateBuckets.set(client, { count: 1, startedAt: now }); return false; }
  current.count += 1;
  return current.count > 30;
}

function send(res: ResponseLike, status: number, body: unknown): void {
  Object.entries(headers).forEach(([name, value]) => res.setHeader(name, value));
  res.status(status).json(body);
}

export default async function handler(req: RequestLike, res: ResponseLike): Promise<void> {
  if (req.method === 'OPTIONS') { send(res, 200, {}); return; }
  if (req.method === 'GET') {
    send(res, 200, {
      keys: { serper: Boolean(key('SERPER_API_KEY')), tavily: Boolean(key('TAVILY_API_KEY')), firecrawl: Boolean(key('FIRECRAWL_API_KEY')), apify: Boolean(key('APIFY_API_KEY')), resend: Boolean(key('RESEND_API_KEY')) },
      redis: Boolean(key('UPSTASH_REDIS_REST_URL') && key('UPSTASH_REDIS_REST_TOKEN')),
    });
    return;
  }
  if (req.method !== 'POST') { send(res, 405, { error: 'Method not allowed' }); return; }
  if (limited(req)) { send(res, 429, { error: 'Too many requests — wait a minute and try again.' }); return; }

  try {
    const input = bodyOf(req);
    const provider = text(input.provider || 'duckduckgo', 30);
    const query = Array.isArray(input.query)
      ? input.query.map((part) => text(part, 100)).filter(Boolean).join(' ').slice(0, 300)
      : text(input.query, 300);
    if (!query) { send(res, 400, { error: 'Provide a search query' }); return; }
    const keys: Record<string, string> = { serper: key('SERPER_API_KEY'), tavily: key('TAVILY_API_KEY'), firecrawl: key('FIRECRAWL_API_KEY'), apify: key('APIFY_API_KEY') };
    if (provider in keys && !keys[provider]) { send(res, 400, { error: `${provider} key is not configured in the Vercel server environment.` }); return; }

    let results: Result[];
    switch (provider) {
      case 'serper': results = await searchSerper(query, keys.serper); break;
      case 'tavily': results = await searchTavily(query, keys.tavily); break;
      case 'firecrawl': results = await searchFirecrawl(query, keys.firecrawl); break;
      case 'apify': results = await searchApify(query, keys.apify); break;
      case 'searxng': results = await searchSearxng(query); break;
      case 'nominatim': results = await geocode(query); break;
      case 'duckduckgo': results = await searchDuckDuckGo(query); break;
      default: send(res, 400, { error: 'Unknown search provider' }); return;
    }
    if (input.mode === 'signals') { send(res, 200, { signals: classifySignals(results, query) }); return; }
    send(res, 200, { results });
  } catch (error) {
    send(res, 502, { error: error instanceof Error ? error.message : 'Live search provider failed' });
  }
}
