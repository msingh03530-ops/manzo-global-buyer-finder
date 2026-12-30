import { useState } from 'react';
import { Copy, Check, MessageCircle, Globe, Instagram, Linkedin, Phone } from 'lucide-react';
import type { Company } from '@/lib/types';

interface Props {
  company: Company;
  compact?: boolean;
}

const BTN = 'flex items-center justify-center gap-1.5 text-xs font-medium px-2.5 py-1.5 rounded-lg border transition-colors';
const BTN_IDLE = 'bg-white border-gray-200 text-gray-600 hover:border-yellow-400 hover:text-gray-900';
const ICON_BTN = 'flex items-center justify-center w-8 h-8 rounded-lg border transition-colors';

export default function ContactButtons({ company, compact }: Props) {
  const [copied, setCopied] = useState(false);
  const hasEmail = Boolean(company.contact_email);
  const hasPhone = Boolean(company.phone);

  const copyEmail = async () => {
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

  if (compact) {
    return (
      <div className="flex items-center flex-wrap gap-1.5">
        {hasEmail && (
          <button
            onClick={(e) => { e.stopPropagation(); void copyEmail(); }}
            className={`flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-lg border transition-colors shrink-0 ${
              copied ? 'bg-emerald-50 border-emerald-300 text-emerald-700' : 'bg-white border-gray-200 text-gray-700 hover:border-yellow-400 hover:text-gray-900'
            }`}
            title="Copy email address"
          >
            {copied ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
            {copied ? 'Copied!' : 'Copy Email'}
          </button>
        )}
        {company.whatsapp && (
          <a
            href={`https://wa.me/${company.whatsapp}`}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className={`${ICON_BTN} bg-emerald-50 border-emerald-200 text-emerald-600 hover:bg-emerald-100 shrink-0`}
            title="Chat on WhatsApp"
          >
            <MessageCircle size={14} />
          </a>
        )}
        {hasPhone && (
          <a
            href={`tel:${company.phone.replace(/\s/g, '')}`}
            onClick={(e) => e.stopPropagation()}
            className={`${ICON_BTN} bg-white border-gray-200 text-gray-500 hover:border-yellow-400 hover:text-gray-800 shrink-0`}
            title={`Call ${company.phone}`}
          >
            <Phone size={14} />
          </a>
        )}
        {company.website && (
          <a
            href={company.website}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className={`${ICON_BTN} bg-white border-gray-200 text-gray-500 hover:border-yellow-400 hover:text-gray-800 shrink-0`}
            title="Visit website"
          >
            <Globe size={14} />
          </a>
        )}
        {company.instagram && (
          <a
            href={company.instagram}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className={`${ICON_BTN} bg-white border-gray-200 text-gray-500 hover:border-yellow-400 hover:text-gray-800 shrink-0`}
            title="Instagram"
          >
            <Instagram size={14} />
          </a>
        )}
        {company.linkedin && (
          <a
            href={company.linkedin}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className={`${ICON_BTN} bg-white border-gray-200 text-gray-500 hover:border-yellow-400 hover:text-gray-800 shrink-0`}
            title="LinkedIn"
          >
            <Linkedin size={14} />
          </a>
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2 flex-wrap">
        {hasEmail && (
          <>
            <button
              onClick={(e) => { e.stopPropagation(); void copyEmail(); }}
              className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl border transition-colors ${
                copied ? 'bg-emerald-50 border-emerald-300 text-emerald-700' : 'bg-white border-gray-200 text-gray-700 hover:border-yellow-400 hover:text-gray-900'
              }`}
            >
              {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
              {copied ? 'Copied!' : 'Copy Email'}
            </button>
            <a
              href={`mailto:${company.contact_email}`}
              onClick={(e) => e.stopPropagation()}
              className="flex items-center gap-1.5 text-xs font-medium px-3 py-2 rounded-xl border border-gray-200 bg-white text-gray-600 hover:border-yellow-400 hover:text-gray-900 transition-colors truncate max-w-full"
            >
              {company.contact_email}
            </a>
          </>
        )}
      </div>

      <div className="flex items-center flex-wrap gap-2">
        {company.whatsapp && (
          <a
            href={`https://wa.me/${company.whatsapp}`}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className={`${BTN} bg-emerald-500 hover:bg-emerald-600 border-emerald-500 text-white`}
          >
            <MessageCircle size={14} /> WhatsApp
          </a>
        )}
        {company.website && (
          <a
            href={company.website}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className={`${BTN} ${BTN_IDLE}`}
          >
            <Globe size={14} /> Website
          </a>
        )}
        {company.instagram && (
          <a href={company.instagram} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className={`${BTN} ${BTN_IDLE}`}>
            <Instagram size={14} /> Instagram
          </a>
        )}
        {company.linkedin && (
          <a href={company.linkedin} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className={`${BTN} ${BTN_IDLE}`}>
            <Linkedin size={14} /> LinkedIn
          </a>
        )}
        {hasPhone && (
          <a
            href={`tel:${company.phone.replace(/\s/g, '')}`}
            onClick={(e) => e.stopPropagation()}
            className={`${BTN} ${BTN_IDLE}`}
          >
            <Phone size={14} /> {company.phone}
          </a>
        )}
      </div>
    </div>
  );
}
