// Live-search edge function: real buyer/supplier search via pluggable web
// providers, scored against the user's own Product Catalog (no hardcoded
// industries or demo data — catalog terms come from the DB at runtime).
// Also serves mode:'signals' (public web signals for one company).

import { createClient } from "npm:@supabase/supabase-js@2.57.4";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

const TIMEOUT_MS = 25000;
const UA = "ManzoGlobalLeadFinder/1.0 (lead discovery tool)";

// ---------- Rate limiting ----------
// Simple per-client token bucket backed by the same store as the cache
// (Redis when configured, in-memory otherwise). Caps abuse of the free
// providers; limits are generous enough that normal use never notices.
const RATE_LIMIT_MAX = 30; // requests...
const RATE_LIMIT_WINDOW_MS = 60 * 1000; // ...per minute per client

const memRateBuckets = new Map<string, { count: number; windowStart: number }>();

async function rateLimitCheck(clientId: string): Promise<boolean> {
  const now = Date.now();
  const key = `rl:${clientId}`;
  const redis = redisConfig();
  if (redis) {
    try {
      // Atomic counter with an expiry on first increment
      const countRes = await timedFetch(
        `${redis.url}/incr/${encodeURIComponent(key)}`, { headers: { Authorization: `Bearer ${redis.token}` } },
      );
      const countBody = countRes.ok ? await countRes.json() as { result?: string | number } : null;
      const count = Number(countBody?.result ?? 0);
      if (count === 1) {
        await timedFetch(
          `${redis.url}/pexpire/${encodeURIComponent(key)}/${RATE_LIMIT_WINDOW_MS}`,
          { headers: { Authorization: `Bearer ${redis.token}` } },
        );
      }
      return count <= RATE_LIMIT_MAX;
    } catch {
      // fall through to the in-memory bucket
    }
  }
  const mem = memRateBuckets.get(clientId);
  if (!mem || now - mem.windowStart >= RATE_LIMIT_WINDOW_MS) {
    memRateBuckets.set(clientId, { count: 1, windowStart: now });
    return true;
  }
  mem.count += 1;
  return mem.count <= RATE_LIMIT_MAX;
}

function clientIpOf(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for") ?? "";
  return fwd.split(",")[0].trim() || "unknown";
}

// ---------- Redis cache (Upstash REST, optional) ----------
// Activates only when UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN
// are set in the server environment. Without them, every lookup is a miss
// and the function behaves exactly as before (no cache, no errors).
const REDIS_TTL_SECONDS = 60 * 60 * 24; // 24 hours

function redisConfig(): { url: string; token: string } | null {
  const url = (Deno.env.get("UPSTASH_REDIS_REST_URL") ?? "").trim().replace(/\/$/, "");
  const token = (Deno.env.get("UPSTASH_REDIS_REST_TOKEN") ?? "").trim();
  return url && token ? { url, token } : null;
}

async function cacheGet(key: string): Promise<string | null> {
  const redis = redisConfig();
  if (!redis) return null;
  try {
    const res = await timedFetch(`${redis.url}/get/${encodeURIComponent(key)}`, {
      headers: { Authorization: `Bearer ${redis.token}` },
    });
    if (!res.ok) return null;
    const body = await res.json() as { result?: string | null };
    return typeof body.result === "string" ? body.result : null;
  } catch {
    return null;
  }
}

async function cacheSet(key: string, value: unknown): Promise<void> {
  const redis = redisConfig();
  if (!redis) return;
  try {
    await timedFetch(
      `${redis.url}/set/${encodeURIComponent(key)}/${encodeURIComponent(JSON.stringify(value))}?EX=${REDIS_TTL_SECONDS}`,
      { method: "POST", headers: { Authorization: `Bearer ${redis.token}` } },
    );
  } catch {
    // cache writes are best-effort
  }
}

// ---------- Circuit breaker ----------
// After CB_THRESHOLD consecutive provider failures the circuit opens and
// requests fail fast for CB_COOLDOWN_MS instead of hanging on timeouts.
// State lives in Redis when configured (shared across instances), with an
// in-memory fallback so the breaker still works with no Redis.
const CB_THRESHOLD = 3;
const CB_COOLDOWN_MS = 2 * 60 * 1000;

interface CircuitState { fails: number; openedAt: number }

const memCircuits = new Map<string, CircuitState>();

async function readCircuit(provider: string): Promise<CircuitState> {
  const raw = await cacheGet(`cb:${provider}`);
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as CircuitState;
      if (typeof parsed.fails === "number") return parsed;
    } catch {
      // corrupt entry — fall back to memory
    }
  }
  return memCircuits.get(provider) ?? { fails: 0, openedAt: 0 };
}

async function writeCircuit(provider: string, state: CircuitState): Promise<void> {
  memCircuits.set(provider, state);
  await cacheSet(`cb:${provider}`, state);
}

async function recordProviderSuccess(provider: string): Promise<void> {
  await writeCircuit(provider, { fails: 0, openedAt: 0 });
}

async function recordProviderFailure(provider: string): Promise<void> {
  const cur = await readCircuit(provider);
  const fails = cur.fails + 1;
  await writeCircuit(provider, { fails, openedAt: fails >= CB_THRESHOLD ? Date.now() : 0 });
}

function circuitIsOpen(state: CircuitState): boolean {
  return state.openedAt > 0 && Date.now() - state.openedAt < CB_COOLDOWN_MS;
}

interface CatalogRow {
  id: string;
  name: string;
  keywords: string;
}
interface ProductRow {
  id: string;
  category_id: string;
  name: string;
  description: string;
}

interface NormalizedResult {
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
}

interface Signal {
  kind: "funding" | "hiring" | "website_change" | "activity";
  severity: "info" | "watch" | "alert";
  title: string;
  detail: string;
  source: string;
  url: string;
}

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

async function timedFetch(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function str(v: unknown, max = 300): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function num(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

function tokens(text: string): string[] {
  return text.toLowerCase().split(/[^a-z0-9]+/).filter((t) => t.length > 2);
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

function emailFrom(text: string): string {
  const m = text.match(/[\w.+-]+@[\w-]+\.[\w.]{2,}/);
  return m ? m[0] : "";
}

function phoneFrom(text: string): string {
  const m = text.match(/\+?\d[\d\s()-]{7,}\d/);
  return m ? m[0].trim().slice(0, 24) : "";
}

// ---------- Catalog ----------

async function loadCatalog(admin: ReturnType<typeof createClient>): Promise<{ categories: CatalogRow[]; products: ProductRow[] }> {
  const [cats, prods] = await Promise.all([
    admin.from("product_categories").select("id, name, keywords"),
    admin.from("products").select("id, category_id, name, description"),
  ]);
  return {
    categories: (cats.data ?? []) as CatalogRow[],
    products: (prods.data ?? []) as ProductRow[],
  };
}

// Score a result against the saved catalog. Zero means no catalog term
// appears anywhere in the result — the lead is still returned, just with a
// base score, so the user sees everything and decides.
function scoreAgainstCatalog(
  result: { name: string; description: string; industry: string; address: string; website: string },
  catalogTerms: string[],
): number {
  if (catalogTerms.length === 0) return 70;
  const hay = tokens([result.name, result.description, result.industry, result.address, hostOf(result.website)].join(" "));
  let hits = 0;
  for (const term of catalogTerms) {
    if (hay.some((h) => h === term || h.includes(term) || term.includes(h))) hits += 1;
  }
  if (hits === 0) return 55;
  return Math.min(95, 65 + hits * 10);
}

// ---------- Providers (search) ----------

async function searchSerper(query: string, key: string): Promise<NormalizedResult[]> {
  const res = await timedFetch("https://google.serper.dev/search", {
    method: "POST",
    headers: { "X-API-KEY": key, "Content-Type": "application/json" },
    body: JSON.stringify({ q: query, num: 20 }),
  });
  if (!res.ok) throw new Error(`Serper error ${res.status}`);
  const body = await res.json() as { organic?: Array<{ title?: string; link?: string; snippet?: string }> };
  return (body.organic ?? []).slice(0, 20).map((o) => {
    const link = str(o.link, 500);
    const snippet = str(o.snippet, 500);
    return {
      source: "serper",
      name: str(o.title, 150) || hostOf(link) || "Unknown",
      business_type: "",
      industry: "",
      address: "",
      city: "",
      country: "",
      contact_name: "",
      contact_role: "",
      contact_email: emailFrom(snippet),
      phone: phoneFrom(snippet),
      whatsapp: "",
      website: link,
      lat: null,
      lon: null,
      description: snippet,
      match_score: 70,
      source_link: link,
    };
  });
}

async function searchTavily(query: string, key: string): Promise<NormalizedResult[]> {
  const res = await timedFetch("https://api.tavily.com/search", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ api_key: key, query, max_results: 20, search_depth: "basic" }),
  });
  if (!res.ok) throw new Error(`Tavily error ${res.status}`);
  const body = await res.json() as { results?: Array<{ title?: string; url?: string; content?: string }> };
  return (body.results ?? []).slice(0, 20).map((r) => {
    const link = str(r.url, 500);
    const content = str(r.content, 500);
    return {
      source: "tavily",
      name: str(r.title, 150) || hostOf(link) || "Unknown",
      business_type: "",
      industry: "",
      address: "",
      city: "",
      country: "",
      contact_name: "",
      contact_role: "",
      contact_email: emailFrom(content),
      phone: phoneFrom(content),
      whatsapp: "",
      website: link,
      lat: null,
      lon: null,
      description: content,
      match_score: 70,
      source_link: link,
    };
  });
}

async function searchDuckDuckGo(query: string): Promise<NormalizedResult[]> {
  // Primary HTML endpoint plus a mirror; whichever answers first wins.
  const endpoints = [
    "https://html.duckduckgo.com/html/",
    "https://lite.duckduckgo.com/lite/",
  ];
  let lastErr = "no endpoint reachable";
  for (const base of endpoints) {
    try {
      const res = await timedFetch(`${base}?q=${encodeURIComponent(query)}`, {
        headers: { "User-Agent": UA },
      });
      if (!res.ok) { lastErr = `DuckDuckGo error ${res.status}`; continue; }
      const html = await res.text();
      const results: NormalizedResult[] = [];
      const blockRe = /<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>([\s\S]*?)(?=<a[^>]+class="result__a"|<\/body>)/g;
      let m: RegExpExecArray | null;
      while ((m = blockRe.exec(html)) !== null && results.length < 20) {
        let link = m[1].replace(/&amp;/g, "&");
        const uddg = link.match(/uddg=([^&]+)/);
        if (uddg) link = decodeURIComponent(uddg[1]);
        if (!/^https?:\/\//.test(link)) continue;
        const title = m[2].replace(/<[^>]+>/g, "").trim();
        const snippet = m[3].replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
        results.push({
          source: "duckduckgo",
          name: title.slice(0, 150) || hostOf(link) || "Unknown",
          business_type: "",
          industry: "",
          address: "",
          city: "",
          country: "",
          contact_name: "",
          contact_role: "",
          contact_email: emailFrom(snippet),
          phone: phoneFrom(snippet),
          whatsapp: "",
          website: link,
          lat: null,
          lon: null,
          description: snippet.slice(0, 500),
          match_score: 70,
          source_link: link,
        });
      }
      if (results.length > 0) return results;
      lastErr = "DuckDuckGo returned no parseable results (likely blocked)";
    } catch (err) {
      lastErr = err instanceof Error ? err.message : String(err);
    }
  }
  throw new Error(lastErr);
}

async function searchSearxng(query: string): Promise<NormalizedResult[]> {
  // Public instances rotate; try several known keyless endpoints.
  const instances = [
    "https://searx.be",
    "https://search.bus-hit.me",
    "https://searx.tiekoetter.com",
    "https://paulgo.io",
    "https://search.inetol.net",
  ];
  let lastErr = "no instance reachable";
  for (const base of instances) {
    try {
      const res = await timedFetch(`${base}/search?q=${encodeURIComponent(query)}&format=json`, {
        headers: { "User-Agent": UA, "Accept": "application/json" },
      });
      if (!res.ok) { lastErr = `${base} error ${res.status}`; continue; }
      const body = await res.json() as { results?: Array<{ title?: string; url?: string; content?: string }> };
      return (body.results ?? []).slice(0, 20).map((r) => {
        const link = str(r.url, 500);
        const content = str(r.content, 500);
        return {
          source: "searxng",
          name: str(r.title, 150) || hostOf(link) || "Unknown",
          business_type: "",
          industry: "",
          address: "",
          city: "",
          country: "",
          contact_name: "",
          contact_role: "",
          contact_email: emailFrom(content),
          phone: phoneFrom(content),
          whatsapp: "",
          website: link,
          lat: null,
          lon: null,
          description: content,
          match_score: 70,
          source_link: link,
        };
      });
    } catch (err) {
      lastErr = err instanceof Error ? err.message : String(err);
    }
  }
  throw new Error(`SearXNG unavailable — ${lastErr}`);
}

async function searchFirecrawl(query: string, key: string): Promise<NormalizedResult[]> {
  const res = await timedFetch("https://api.firecrawl.dev/v1/search", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ query, limit: 15 }),
  });
  if (!res.ok) throw new Error(`Firecrawl error ${res.status}`);
  const body = await res.json() as { data?: Array<{ title?: string; url?: string; description?: string; markdown?: string }> };
  return (body.data ?? []).slice(0, 15).map((r) => {
    const link = str(r.url, 500);
    const text = str(r.description, 500) || str(r.markdown, 500).slice(0, 500);
    return {
      source: "firecrawl",
      name: str(r.title, 150) || hostOf(link) || "Unknown",
      business_type: "",
      industry: "",
      address: "",
      city: "",
      country: "",
      contact_name: "",
      contact_role: "",
      contact_email: emailFrom(text),
      phone: phoneFrom(text),
      whatsapp: "",
      website: link,
      lat: null,
      lon: null,
      description: text,
      match_score: 70,
      source_link: link,
    };
  });
}

async function searchApify(query: string, tokenAndActor: string): Promise<NormalizedResult[]> {
  const [token, actorId] = tokenAndActor.split("::").map((s) => s.trim());
  if (!token || !actorId) throw new Error("Apify key must be in the format <token>::<actor-id>");
  const res = await timedFetch(`https://api.apify.com/v2/acts/${encodeURIComponent(actorId)}/run-sync-get-dataset-items?timeout=60`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ searchStringsArray: [query], maxCrawledPlaces: 20 }),
  });
  if (!res.ok) throw new Error(`Apify error ${res.status}`);
  const rows = await res.json() as Array<Record<string, unknown>>;
  return rows.slice(0, 20).map((r) => {
    const name = str(r.title, 150) || str(r.name, 150) || "Unknown";
    const address = str(r.address, 300);
    const website = str(r.website, 500) || str(r.url, 500);
    const phone = str(r.phoneNumber, 24) || phoneFrom(JSON.stringify(r));
    const lat = num(r.lat ?? r.latitude ?? (r.location as Record<string, unknown> | undefined)?.lat);
    const lon = num(r.lng ?? r.longitude ?? (r.location as Record<string, unknown> | undefined)?.lng);
    return {
      source: "apify",
      name,
      business_type: "",
      industry: "",
      address,
      city: str(r.city, 80),
      country: str(r.country, 80),
      contact_name: "",
      contact_role: "",
      contact_email: emailFrom(JSON.stringify(r)),
      phone,
      whatsapp: "",
      website,
      lat,
      lon,
      description: str(r.description, 500) || address,
      match_score: 70,
      source_link: website || `https://www.google.com/maps/search/${encodeURIComponent(name)}`,
    };
  });
}

// Geocode a free-text place via Nominatim (also used as the maps provider).
async function geocode(text: string): Promise<{ lat: number; lon: number } | null> {
  try {
    const res = await timedFetch(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(text)}&format=json&limit=1`,
      { headers: { "User-Agent": UA } },
    );
    if (!res.ok) return null;
    const rows = await res.json() as Array<{ lat?: string; lon?: string }>;
    const lat = rows[0]?.lat != null ? Number(rows[0].lat) : NaN;
    const lon = rows[0]?.lon != null ? Number(rows[0].lon) : NaN;
    return Number.isFinite(lat) && Number.isFinite(lon) ? { lat, lon } : null;
  } catch {
    return null;
  }
}

// ---------- Signals mode ----------

function classifySignals(results: NormalizedResult[], companyName: string): Signal[] {
  const signals: Signal[] = [];
  for (const r of results) {
    const text = `${r.name} ${r.description}`.toLowerCase();
    let kind: Signal["kind"] = "activity";
    let severity: Signal["severity"] = "info";
    if (/(funding|raised|series [a-c]|investment|acquisition)/.test(text)) { kind = "funding"; severity = "alert"; }
    else if (/(hiring|we are hiring|job opening|careers|vacancy)/.test(text)) { kind = "hiring"; severity = "watch"; }
    else if (/(new website|launch|relaunch|expansion|new office|new branch)/.test(text)) { kind = "website_change"; severity = "watch"; }
    signals.push({
      kind,
      severity,
      title: r.name.slice(0, 120) || `${companyName} mention`,
      detail: r.description.slice(0, 300),
      source: r.source,
      url: r.source_link,
    });
    if (signals.length >= 10) break;
  }
  return signals;
}

// ---------- Handler ----------

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method === "OPTIONS") return new Response(null, { status: 200, headers: corsHeaders });

  try {
    if (req.method !== "GET" && req.method !== "POST") return json({ error: "Method not allowed" }, 405);

    // Rate limit: per-client token bucket. The GET status probe shares the
    // same budget as searches — both hit free third-party infrastructure.
    const clientId = clientIpOf(req);
    if (!(await rateLimitCheck(clientId))) {
      return json({ error: "Too many requests — wait a minute and try again." }, 429);
    }
  } catch {
    // rate limiting is best-effort; never block a valid request on its failure
  }

  // Key status probe: reports ONLY whether server-side keys are present
  // (booleans). Key values never leave the server. These are the secrets
  // available to this Supabase Edge Function.
  if (req.method === "GET") {
    const envKey = (name: string): boolean => {
      try { return !!(Deno.env.get(name) ?? "").trim(); } catch { return false; }
    };
    return json({
      keys: {
        serper: envKey("SERPER_API_KEY"),
        tavily: envKey("TAVILY_API_KEY"),
        firecrawl: envKey("FIRECRAWL_API_KEY"),
        apify: envKey("APIFY_API_KEY"),
        resend: envKey("RESEND_API_KEY"),
      },
      redis: envKey("UPSTASH_REDIS_REST_URL") && envKey("UPSTASH_REDIS_REST_TOKEN"),
    });
  }

  try {
    const input = await req.json().catch(() => ({})) as {
      mode?: string;
      provider?: string;
      query?: string;
      apiKey?: string | null;
    };
    const mode = input.mode === "signals" ? "signals" : "search";
    const provider = (input.provider ?? "duckduckgo").trim();
    const query = str(input.query, 300);
    const apiKey = input.apiKey ? str(input.apiKey, 200) : "";

    // Server-side key fallback: browser-supplied key wins, else read from
    // the secrets available to this Supabase Edge Function. Vercel-only
    // environment variables are not available inside Supabase Functions.
    const envKey = (name: string): string => {
      try { return (Deno.env.get(name) ?? "").trim(); } catch { return ""; }
    };
    const providerKeys: Record<string, string> = {
      serper: envKey("SERPER_API_KEY"),
      tavily: envKey("TAVILY_API_KEY"),
      firecrawl: envKey("FIRECRAWL_API_KEY"),
      apify: envKey("APIFY_API_KEY"),
    };
    const effectiveKey = apiKey || providerKeys[provider] || "";

    if (!query) return json({ error: "Provide a search query" }, 400);
    if (["serper", "tavily", "firecrawl", "apify"].includes(provider) && !effectiveKey) {
      return json({ error: `${provider} needs an API key. Add it in Settings or configure it for the Supabase search service.` }, 400);
    }

    // Repeated identical searches (same mode + provider + query) are served
    // from Redis for 24h when the cache is configured.
    const cacheKey = `ls:${mode}:${provider}:${query.toLowerCase()}`;
    const cachedRaw = await cacheGet(cacheKey);
    if (cachedRaw) {
      try {
        const cached = JSON.parse(cachedRaw) as unknown;
        if (mode === "signals" && Array.isArray((cached as { signals?: unknown }).signals)) {
          return json({ signals: (cached as { signals: unknown }).signals, cached: true });
        }
        if (mode === "search" && Array.isArray((cached as { results?: unknown }).results)) {
          return json({ results: (cached as { results: unknown }).results, cached: true });
        }
      } catch {
        // corrupt entry — ignore and run the live search
      }
    }

    const admin = createClient(
      Deno.env.get("SUPABASE_URL") ?? "",
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    );

    const catalog = await loadCatalog(admin);
    const catalogTerms = [
      ...catalog.categories.flatMap((c) => tokens(`${c.name} ${c.keywords}`)),
      ...catalog.products.flatMap((p) => tokens(`${p.name} ${p.description}`)),
    ];

    // Route the search to the chosen provider. Nominatim as a "search"
    // provider answers with geocoded place results (used by the app for
    // map pins and free lookups).
    let results: NormalizedResult[];
    try {
      switch (provider) {
        case "serper": results = await searchSerper(query, effectiveKey); break;
        case "tavily": results = await searchTavily(query, effectiveKey); break;
        case "firecrawl": results = await searchFirecrawl(query, effectiveKey); break;
        case "apify": results = await searchApify(query, effectiveKey); break;
        case "searxng": results = await searchSearxng(query); break;
        case "nominatim": {
          const geo = await geocode(query);
          results = geo
            ? [{
                source: "nominatim", name: query, business_type: "", industry: "",
                address: query, city: "", country: "", contact_name: "", contact_role: "",
                contact_email: "", phone: "", whatsapp: "", website: "",
                lat: geo.lat, lon: geo.lon, description: "Geocoded location", match_score: 70,
                source_link: "",
              }]
            : [];
          break;
        }
        case "duckduckgo":
        default: results = await searchDuckDuckGo(query);
      }
      await recordProviderSuccess(provider);
    } catch {
      await recordProviderFailure(provider);
      return json({ error: `The ${provider} search provider did not respond. Try again shortly or pick another provider in Settings.` }, 200);
    }

    if (mode === "signals") {
      const signals = classifySignals(results, query);
      if (signals.length > 0) await cacheSet(cacheKey, { signals });
      return json({ signals });
    }

    // Score every result against the live catalog and attach coordinates
    // for the few keyless results that lack them (bounded to keep latency).
    const needsGeo = results.filter((r) => r.lat == null && (r.address || r.city || r.country));
    const geoLimit = Math.min(needsGeo.length, 8);
    const geoResults = await Promise.allSettled(
      needsGeo.slice(0, geoLimit).map((r) => geocode([r.name, r.address || r.city || r.country].filter(Boolean).join(" "))),
    );
    const geocoded = results.map((r) => {
      const idx = needsGeo.indexOf(r);
      if (idx !== -1 && idx < geoLimit) {
        const g = geoResults[idx];
        if (g.status === "fulfilled" && g.value) return { ...r, lat: g.value.lat, lon: g.value.lon };
      }
      return r;
    }).map((r) => ({ ...r, match_score: scoreAgainstCatalog(r, catalogTerms) }));

    if (geocoded.length > 0) await cacheSet(cacheKey, { results: geocoded });

    return json({ results: geocoded });
  } catch {
    return json({ error: "Live search failed. Please try again in a moment." }, 500);
  }
});
