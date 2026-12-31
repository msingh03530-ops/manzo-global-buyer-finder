import { Copy, Check, MessageCircle, Globe, Instagram, Linkedin, Phone, UserPlus, Trash2, ShieldCheck, Wand2 } from 'lucide-react';
import { useState } from 'react';
import { businessTypeLabel } from '@/components/CompanyCard';
import { resolveCompanyCurrency, formatPrice, demoPriceFor } from '@/lib/pricing';
import type { Company } from '@/lib/types';

interface Props {
  companies: Company[];
  product: string;
  leadByCompany: Record<string, { id: string }>;
  onSave: (company: Company) => void;
  onRemove: (leadId: string) => void;
  onOpen: (company: Company) => void;
  onPitch: (company: Company) => void;
}

function CopyEmailCell({ company }: { company: Company }) {
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(company.contact_email);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = company.contact_email;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <button
      onClick={(e) => { e.stopPropagation(); void copy(); }}
      className={`flex items-center gap-1.5 text-xs font-medium px-2 py-1 rounded-lg border transition-colors ${
        copied ? 'bg-emerald-50 border-emerald-300 text-emerald-700' : 'bg-white border-gray-200 text-gray-600 hover:border-yellow-400 hover:text-gray-900'
      }`}
      title="Copy email address"
    >
      {copied ? <Check size={12} className="text-emerald-600" /> : <Copy size={12} />}
      {copied ? 'Copied' : 'Copy'}
    </button>
  );
}

function PriceCell({ company, product }: { company: Company; product: string }) {
  const { currency } = resolveCompanyCurrency(company.country, company.currency);
  const price = company.selling_price ?? (company.verified ? demoPriceFor(company.id, product, currency) : null);
  return (
    <div>
      <div className={`text-xs font-semibold ${price != null ? 'text-gray-900' : 'text-gray-400'}`}>
        {formatPrice(price, currency)}
      </div>
      {price != null && (company.source_link || company.website) ? (
        <a
          href={company.source_link || company.website}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="text-[11px] text-yellow-600 hover:text-yellow-700 underline underline-offset-2"
        >
          Source
        </a>
      ) : null}
    </div>
  );
}

export default function ResultsTable({ companies, product, leadByCompany, onSave, onRemove, onOpen, onPitch }: Props) {
  return (
    <div className="bg-white border border-gray-200 rounded-2xl overflow-hidden shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-gray-200 bg-gray-50 text-left">
              <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-gray-500 whitespace-nowrap">Business</th>
              <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-gray-500 whitespace-nowrap">Type</th>
              <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-gray-500 whitespace-nowrap">Selling Price</th>
              <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-gray-500 whitespace-nowrap">Location</th>
              <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-gray-500 whitespace-nowrap">Email</th>
              <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-gray-500 whitespace-nowrap">Contact</th>
              <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-gray-500">Match Reason</th>
              <th className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wider text-gray-500 text-right whitespace-nowrap">Action</th>
            </tr>
          </thead>
          <tbody>
            {companies.map((c) => {
              const leadId = leadByCompany[c.id]?.id ?? null;
              return (
                <tr key={c.id} className="border-b border-gray-100 last:border-0 hover:bg-yellow-50/40 transition-colors cursor-pointer" onClick={() => onOpen(c)}>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5 font-semibold text-gray-900 whitespace-nowrap">
                      <span className="truncate max-w-[180px]">{c.name}</span>
                      {c.verified && <ShieldCheck size={13} className="text-emerald-500 shrink-0" />}
                    </div>
                    <div className="text-[11px] text-gray-400 mt-0.5">{c.industry}</div>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full border border-gray-200 bg-gray-50 text-gray-700">
                      {businessTypeLabel(c.business_type)}
                    </span>
                  </td>
                  <td className="px-4 py-3 whitespace-nowrap">
                    <PriceCell company={c} product={product} />
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-600 max-w-[180px]">
                    <div className="truncate">{c.address || `${c.city}, ${c.country}`}</div>
                  </td>
                  <td className="px-4 py-3">
                    <CopyEmailCell company={c} />
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      {c.whatsapp && (
                        <a
                          href={`https://wa.me/${c.whatsapp}`}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="flex items-center justify-center w-7 h-7 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-600 hover:bg-emerald-100 transition-colors"
                          title="WhatsApp"
                        >
                          <MessageCircle size={13} />
                        </a>
                      )}
                      <a
                        href={c.website}
                        target="_blank"
                        rel="noreferrer"
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center justify-center w-7 h-7 rounded-lg bg-white border border-gray-200 text-gray-500 hover:border-yellow-400 hover:text-gray-800 transition-colors"
                        title="Website"
                      >
                        <Globe size={13} />
                      </a>
                      {c.instagram && (
                        <a
                          href={c.instagram}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="flex items-center justify-center w-7 h-7 rounded-lg bg-white border border-gray-200 text-gray-500 hover:border-yellow-400 hover:text-gray-800 transition-colors"
                          title="Instagram"
                        >
                          <Instagram size={13} />
                        </a>
                      )}
                      {c.linkedin && (
                        <a
                          href={c.linkedin}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="flex items-center justify-center w-7 h-7 rounded-lg bg-white border border-gray-200 text-gray-500 hover:border-yellow-400 hover:text-gray-800 transition-colors"
                          title="LinkedIn"
                        >
                          <Linkedin size={13} />
                        </a>
                      )}
                      <a
                        href={`tel:${c.phone.replace(/\s/g, '')}`}
                        onClick={(e) => e.stopPropagation()}
                        className="flex items-center justify-center w-7 h-7 rounded-lg bg-white border border-gray-200 text-gray-500 hover:border-yellow-400 hover:text-gray-800 transition-colors"
                        title={`Call ${c.phone}`}
                      >
                        <Phone size={13} />
                      </a>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-xs text-gray-600 max-w-[240px]">
                    <div className="line-clamp-2">{c.match_reason}</div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        onClick={(e) => { e.stopPropagation(); onPitch(c); }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 px-2.5 py-1.5 rounded-full transition-colors whitespace-nowrap"
                        title="Draft a cold outreach message"
                      >
                        <Wand2 size={12} /> Pitch
                      </button>
                      {leadId ? (
                      <button
                        onClick={(e) => { e.stopPropagation(); onRemove(leadId); }}
                        className="inline-flex items-center gap-1 text-xs font-medium text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 px-2.5 py-1.5 rounded-full transition-colors whitespace-nowrap"
                      >
                        <Trash2 size={12} /> Saved
                      </button>
                    ) : (
                      <button
                        onClick={(e) => { e.stopPropagation(); onSave(c); }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 px-2.5 py-1.5 rounded-full transition-colors whitespace-nowrap"
                      >
                        <UserPlus size={12} /> Save
                      </button>
                    )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
