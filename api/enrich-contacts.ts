// Contact enrichment — find website/email/phone/social for a saved lead.
// Server route reads search keys from process.env only.
import { bodyOf, send, type RequestLike, type ResponseLike } from './_lib/agent-runtime';

type ContactStatus = 'verified' | 'unverified' | 'unavailable';

interface ContactChannel {
  value: string;
  status: ContactStatus;
  source: string;
}

interface Enrichment {
  website: ContactChannel;
  email: ContactChannel;
  phone: ContactChannel;
  whatsapp: ContactChannel;
  linkedin: ContactChannel;
  instagram: ContactChannel;
  email_domain: string;
  mx_ok: boolean | null;
}

const UA = 'ManzoGlobalContactEnrichment/1.0';

function text(value: unknown, max = 500): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function emailFrom(value: string): string {
  return value.match(/[\w.+-]+@[\w-]+\.[\w.]{2,}/)?.[0] ?? '';
}

function phoneFrom(value: string): string {
  return value.match(/\+?\d[\d\s()-]{7,}\d/)?.[0]?.trim().slice(0, 24) ?? '';
}

async function fetchWithTimeout(url: string, init: RequestInit = {}): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20000);
  try { return await fetch(url, { ...init, signal: controller.signal }); }
  finally { clearTimeout(timeout); }
}

async function webSearch(query: string): Promise<Array<{ title: string; url: string; snippet: string }>> {
  const serper = (process.env.SERPER_API_KEY ?? '').trim();
  if (serper) {
    const res = await fetchWithTimeout('https://google.serper.dev/search', {
      method: 'POST',
      headers: { 'X-API-KEY': serper, 'Content-Type': 'application/json' },
      body: JSON.stringify({ q: query, num: 10 }),
    });
    if (res.ok) {
      const body = await res.json() as { organic?: Array<{ title?: string; link?: string; snippet?: string }> };
      return (body.organic ?? []).slice(0, 10).map((i) => ({ title: text(i.title, 150), url: text(i.link, 500), snippet: text(i.snippet, 400) }));
    }
  }
  const tavily = (process.env.TAVILY_API_KEY ?? '').trim();
  if (tavily) {
    const res = await fetchWithTimeout('https://api.tavily.com/search', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ api_key: tavily, query, max_results: 10, search_depth: 'basic' }),
    });
    if (res.ok) {
      const body = await res.json() as { results?: Array<{ title?: string; url?: string; content?: string }> };
      return (body.results ?? []).slice(0, 10).map((i) => ({ title: text(i.title, 150), url: text(i.url, 500), snippet: text(i.content, 400) }));
    }
  }
  for (const endpoint of ['https://html.duckduckgo.com/html/', 'https://lite.duckduckgo.com/lite/']) {
    try {
      const res = await fetchWithTimeout(`${endpoint}?q=${encodeURIComponent(query)}`, { headers: { 'User-Agent': UA } });
      if (!res.ok) continue;
      const html = await res.text();
      const found: Array<{ title: string; url: string; snippet: string }> = [];
      const block = /<a[^>]+class="result__a"[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>([\s\S]*?)(?=<a[^>]+class="result__a"|<\/body>)/g;
      let match: RegExpExecArray | null;
      while ((match = block.exec(html)) && found.length < 10) {
        let link = match[1].replace(/&amp;/g, '&');
        const redirect = link.match(/uddg=([^&]+)/);
        if (redirect) link = decodeURIComponent(redirect[1]);
        if (/^https?:\/\//.test(link)) found.push({ title: match[2].replace(/<[^>]+>/g, '').trim(), url: link, snippet: match[3].replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim() });
      }
      if (found.length) return found;
    } catch { /* next endpoint */ }
  }
  return [];
}

export default async function handler(req: RequestLike, res: ResponseLike): Promise<void> {
  if (req.method === 'OPTIONS') { send(res, 200, {}); return; }
  if (req.method !== 'POST') { send(res, 405, { error: 'Use POST' }); return; }
  try {
    const input = bodyOf(req);
    const name = text(input.name, 150);
    if (!name) { send(res, 400, { error: 'Provide a company name to enrich' }); return; }
    const website = text(input.website, 300);
    const city = text(input.city, 80);
    const country = text(input.country, 80);
    const knownEmail = text(input.knownEmail, 200);
    const knownPhone = text(input.knownPhone, 40);

    const results = await webSearch([name, city, country, 'contact email phone'].filter(Boolean).join(' '));
    const allContent = `${name} ${results.map((r) => `${r.url} ${r.snippet}`).join(' ')}`;

    let site = website;
    if (!site) {
      const hit = results.map((r) => r.url).find((u) => {
        const host = (() => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } })();
        return host && !/(facebook|instagram|linkedin|twitter|x\.com|youtube|justdial|indiamart|wikipedia)\./.test(host);
      });
      site = hit ?? '';
    }

    const email = knownEmail || emailFrom(allContent);
    const phone = knownPhone || phoneFrom(allContent);
    const waMatch = allContent.match(/wa\.me\/(\+?\d[\d]{7,})/);
    const linkedin = allContent.match(/https?:\/\/(?:[a-z]{2,3}\.)?linkedin\.com\/[^\s"')]+/i)?.[0] ?? '';
    const instagram = allContent.match(/https?:\/\/(?:www\.)?instagram\.com\/[^\s"')]+/i)?.[0] ?? '';

    const channel = (value: string, status: ContactStatus): ContactChannel => ({ value, status, source: '' });
    const enrichment: Enrichment = {
      website: channel(site, site ? (site === website ? 'verified' : 'unverified') : 'unavailable'),
      email: channel(email, email ? (email === knownEmail ? 'verified' : 'unverified') : 'unavailable'),
      phone: channel(phone, phone ? (phone === knownPhone ? 'verified' : 'unverified') : 'unavailable'),
      whatsapp: channel(waMatch ? (waMatch[1].startsWith('+') ? waMatch[1] : `+${waMatch[1]}`) : '', waMatch ? 'unverified' : 'unavailable'),
      linkedin: channel(linkedin, linkedin ? 'unverified' : 'unavailable'),
      instagram: channel(instagram, instagram ? 'unverified' : 'unavailable'),
      email_domain: email.includes('@') ? email.split('@')[1] ?? '' : '',
      mx_ok: email ? null : null,
    };

    send(res, 200, { enrichment });
  } catch (error) {
    send(res, 502, { error: error instanceof Error ? error.message : 'Contact enrichment failed' });
  }
}
