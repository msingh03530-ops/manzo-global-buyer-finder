// Competitor scan — public web search for a lead's market competitors.
// Server route reads search keys from process.env only.
import { bodyOf, send, type RequestLike, type ResponseLike } from './_lib/agent-runtime';

interface CompetitorItem {
  name: string;
  domain: string;
  url: string;
  description: string;
  source: string;
  engagement: {
    posts: Array<{ title: string; url: string; snippet: string }>;
    signals: string[];
    hasSocial: boolean;
    hasNews: boolean;
  };
}

const UA = 'ManzoGlobalCompetitorScan/1.0';

function text(value: unknown, max = 500): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function hostOf(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
}

async function fetchWithTimeout(url: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try { return await fetch(url, { ...init, signal: controller.signal }); }
  finally { clearTimeout(timeout); }
}

async function searchResults(query: string): Promise<Array<{ title: string; url: string; snippet: string; source: string }>> {
  const serper = (process.env.SERPER_API_KEY ?? '').trim();
  if (serper) {
    const res = await fetchWithTimeout('https://google.serper.dev/search', {
      method: 'POST',
      headers: { 'X-API-KEY': serper, 'Content-Type': 'application/json' },
      body: JSON.stringify({ q: query, num: 15 }),
    });
    if (res.ok) {
      const body = await res.json() as { organic?: Array<{ title?: string; link?: string; snippet?: string }> };
      return (body.organic ?? []).slice(0, 15).map((item) => ({
        title: text(item.title, 150), url: text(item.link, 500), snippet: text(item.snippet, 400), source: 'serper',
      }));
    }
  }
  const tavily = (process.env.TAVILY_API_KEY ?? '').trim();
  if (tavily) {
    const res = await fetchWithTimeout('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: tavily, query, max_results: 15, search_depth: 'basic' }),
    });
    if (res.ok) {
      const body = await res.json() as { results?: Array<{ title?: string; url?: string; content?: string }> };
      return (body.results ?? []).slice(0, 15).map((item) => ({
        title: text(item.title, 150), url: text(item.url, 500), snippet: text(item.content, 400), source: 'tavily',
      }));
    }
  }
  for (const endpoint of ['https://html.duckduckgo.com/html/', 'https://lite.duckduckgo.com/lite/']) {
    try {
      const res = await fetchWithTimeout(`${endpoint}?q=${encodeURIComponent(query)}`, { headers: { 'User-Agent': UA } });
      if (!res.ok) continue;
      const html = await res.text();
      const found: Array<{ title: string; url: string; snippet: string; source: string }> = [];
      const block = /<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>([\s\S]*?)(?=<a[^>]+class="result__a"|<\/body>)/g;
      let match: RegExpExecArray | null;
      while ((match = block.exec(html)) && found.length < 15) {
        let link = match[1].replace(/&amp;/g, '&');
        const redirect = link.match(/uddg=([^&]+)/);
        if (redirect) link = decodeURIComponent(redirect[1]);
        if (/^https?:\/\//.test(link)) {
          found.push({ title: match[2].replace(/<[^>]+>/g, '').trim(), url: link, snippet: match[3].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), source: 'duckduckgo' });
        }
      }
      if (found.length) return found;
    } catch { /* next endpoint */ }
  }
  throw new Error('No search provider returned results');
}

export default async function handler(req: RequestLike, res: ResponseLike): Promise<void> {
  if (req.method === 'OPTIONS') { send(res, 200, {}); return; }
  if (req.method !== 'POST') { send(res, 405, { error: 'Use POST' }); return; }
  try {
    const input = bodyOf(req);
    const query = text(input.query, 300);
    if (!query) { send(res, 400, { error: 'Provide a competitor scan query' }); return; }

    const results = await searchResults(query);
    const items: CompetitorItem[] = [];
    const seen = new Set<string>();
    for (const r of results) {
      const domain = hostOf(r.url);
      if (!domain || seen.has(domain)) continue;
      seen.add(domain);
      const social = /(facebook|instagram|linkedin|twitter|x\.com|youtube)\./.test(r.url);
      const news = /(news|press|blog|magazine|article)/.test(r.url);
      items.push({
        name: r.title || domain,
        domain,
        url: r.url,
        description: r.snippet,
        source: r.source,
        engagement: {
          posts: r.snippet ? [{ title: r.title, url: r.url, snippet: r.snippet }] : [],
          signals: [
            ...(social ? ['Social presence'] : []),
            ...(news ? ['News / blog mention'] : []),
          ],
          hasSocial: social,
          hasNews: news,
        },
      });
      if (items.length >= 10) break;
    }
    send(res, 200, { competitors: items });
  } catch (error) {
    send(res, 502, { error: error instanceof Error ? error.message : 'Competitor scan failed' });
  }
}
