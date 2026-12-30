import { useEffect, useState } from 'react';
import { PhoneCall, RefreshCw, AlertTriangle, Mail, Phone, MessageCircle, Globe, Linkedin, Instagram, ShieldCheck, ShieldAlert, ShieldQuestion, X } from 'lucide-react';
import { enrichCompanyContacts, fetchEnrichmentForLead, saveEnrichment, type ContactChannel, type ContactEnrichment, type ContactStatus } from '@/lib/contacts';
import { getKV } from '@/lib/vault';

interface Props {
  leadId: string;
  companyName: string;
  website: string;
  city: string;
  country: string;
  knownEmail: string;
  knownPhone: string;
}

const STATUS_META: Record<ContactStatus, { label: string; tone: string; Icon: typeof ShieldCheck }> = {
  verified: { label: 'Verified', tone: 'bg-emerald-50 text-emerald-700 border-emerald-200', Icon: ShieldCheck },
  unverified: { label: 'Unverified', tone: 'bg-amber-50 text-amber-700 border-amber-200', Icon: ShieldQuestion },
  unavailable: { label: 'Unavailable', tone: 'bg-gray-100 text-gray-400 border-gray-200', Icon: ShieldAlert },
};

const CHANNELS: Array<{ key: keyof ContactEnrichment; label: string; Icon: typeof Mail }> = [
  { key: 'email', label: 'Email', Icon: Mail },
  { key: 'phone', label: 'Phone', Icon: Phone },
  { key: 'whatsapp', label: 'WhatsApp', Icon: MessageCircle },
  { key: 'website', label: 'Website', Icon: Globe },
  { key: 'linkedin', label: 'LinkedIn', Icon: Linkedin },
  { key: 'instagram', label: 'Instagram', Icon: Instagram },
];

function channelHref(key: string, value: string): string {
  switch (key) {
    case 'email': return `mailto:${value}`;
    case 'phone': return `tel:${value.replace(/\s/g, '')}`;
    case 'whatsapp': return `https://wa.me/${value}`;
    case 'website': return value.startsWith('http') ? value : `https://${value}`;
    default: return value;
  }
}

export default function ContactPanel({ leadId, companyName, website, city, country, knownEmail, knownPhone }: Props) {
  const [scanning, setScanning] = useState(false);
  const [result, setResult] = useState<(ContactEnrichment & { id?: string; createdAt?: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    fetchEnrichmentForLead(leadId)
      .then((rows) => { if (alive && rows[0]) setResult(rows[0]); })
      .catch(() => { /* best-effort load */ });
    return () => { alive = false; };
  }, [leadId]);

  const runEnrich = async () => {
    setScanning(true);
    setError(null);
    try {
      const keys = await getKV<Record<string, string>>('api_keys').catch(() => ({}) as Record<string, string>);
      const providerKey = keys?.firecrawl ? `firecrawl:${keys.firecrawl}` : null;
      const enrichment = await enrichCompanyContacts({
        name: companyName,
        website,
        city,
        country,
        knownEmail,
        knownPhone,
        providerKey,
      });
      setResult(enrichment);
      try {
        await saveEnrichment(leadId, companyName, enrichment);
      } catch {
        // persistence is best-effort; the result still shows
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Enrichment failed');
    } finally {
      setScanning(false);
    }
  };

  const copyEmail = (value: string) => {
    void navigator.clipboard.writeText(value).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="border border-gray-200 rounded-2xl p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex items-center justify-center w-8 h-8 rounded-lg bg-sky-100 text-sky-700">
            <PhoneCall size={16} />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-gray-900">Contact Agent — Enrichment</h3>
            <p className="text-[11px] text-gray-400">Waterfall lookup via web, OSM & DNS/MX checks</p>
          </div>
        </div>
        <button
          onClick={() => void runEnrich()}
          disabled={scanning}
          className="flex items-center gap-1.5 text-xs font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 px-3.5 py-2 rounded-xl transition-colors disabled:opacity-50 shrink-0"
        >
          <RefreshCw size={13} className={scanning ? 'animate-spin' : ''} />
          {scanning ? 'Enriching…' : 'Enrich Contacts'}
        </button>
      </div>

      {error && (
        <div className="flex items-start gap-2 bg-amber-50 border border-amber-200 text-amber-800 text-xs rounded-xl px-3 py-2.5">
          <AlertTriangle size={13} className="shrink-0 mt-0.5" />
          {error}
        </div>
      )}

      {result && (
        <div className="flex flex-col gap-2">
          {result.mx_ok !== null && result.email_domain && (
            <p className="text-[11px] text-gray-500">
              Email domain <span className="font-medium text-gray-700">{result.email_domain}</span>{' '}
              {result.mx_ok ? 'accepts mail (MX record found).' : 'has no mail server on record.'}
            </p>
          )}
          {CHANNELS.map(({ key, label, Icon }) => {
            const ch = result[key] as ContactChannel;
            const meta = STATUS_META[ch.status];
            const empty = !ch.value;
            return (
              <div key={key} className="flex items-center gap-2.5 bg-gray-50 border border-gray-100 rounded-xl px-3 py-2.5">
                <span className="flex items-center justify-center w-7 h-7 rounded-lg bg-white border border-gray-200 text-gray-500 shrink-0">
                  <Icon size={13} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">{label}</span>
                    <span className={`flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide px-1.5 py-0.5 rounded-full border ${meta.tone}`}>
                      <meta.Icon size={9} /> {meta.label}
                    </span>
                  </div>
                  {empty ? (
                    <div className="flex items-center gap-1 text-xs text-gray-400 mt-0.5">
                      <X size={11} /> Not found in public sources
                    </div>
                  ) : (
                    <div className="text-xs font-medium text-gray-900 truncate mt-0.5">
                      {ch.source && <span className="text-[10px] font-normal text-gray-400">{ch.source} · </span>}
                      {ch.value}
                    </div>
                  )}
                </div>
                {!empty && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {key === 'email' && (
                      <button
                        onClick={() => copyEmail(ch.value)}
                        className="text-[11px] font-semibold px-2 py-1 rounded-lg border border-gray-200 bg-white text-gray-600 hover:border-yellow-400 hover:text-gray-900 transition-colors"
                      >
                        {copied ? 'Copied!' : 'Copy'}
                      </button>
                    )}
                    <a
                      href={channelHref(key, ch.value)}
                      target={key === 'email' || key === 'phone' ? undefined : '_blank'}
                      rel="noreferrer"
                      className="text-[11px] font-semibold px-2 py-1 rounded-lg border border-gray-200 bg-white text-gray-600 hover:border-yellow-400 hover:text-gray-900 transition-colors"
                    >
                      Open
                    </a>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {!result && !scanning && !error && (
        <p className="text-xs text-gray-400">
          Run the waterfall to look up {companyName}'s public email, phone, WhatsApp, website and socials. Missing details stay empty — nothing is guessed.
        </p>
      )}
    </div>
  );
}
