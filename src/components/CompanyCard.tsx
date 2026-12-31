import { MapPin, ShieldCheck, UserPlus, Trash2, Sparkles, Wand2 } from 'lucide-react';
import ContactButtons from '@/components/ContactButtons';
import PriceTag from '@/components/PriceTag';
import MarginCalculator from '@/components/MarginCalculator';
import { resolveCompanyCurrency, demoPriceFor } from '@/lib/pricing';
import type { Company } from '@/lib/types';

const ROLE_BADGE_STYLES: Record<string, string> = {
  importer: 'bg-violet-50 text-violet-700 border-violet-200',
  exporter: 'bg-sky-50 text-sky-700 border border-sky-200',
  wholesaler: 'bg-amber-50 text-amber-700 border-amber-200',
  retailer: 'bg-rose-50 text-rose-700 border-rose-200',
  distributor: 'bg-blue-50 text-blue-700 border-blue-200',
  manufacturer: 'bg-teal-50 text-teal-700 border-teal-200',
  dealer: 'bg-orange-50 text-orange-700 border-orange-200',
  'corporate buyer': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  'normal customer': 'bg-gray-100 text-gray-700 border-gray-300',
};

const roleLabel = (t: string) => {
  if (!t) return 'Trader';
  if (t === 'retailer') return 'Retailer / Shopkeeper';
  if (t === 'corporate buyer') return 'Corporate Buyer';
  if (t === 'normal customer') return 'Normal Customer';
  return t.charAt(0).toUpperCase() + t.slice(1);
};

export const businessTypeLabel = roleLabel;

interface Props {
  company: Company;
  product: string;
  savedLeadId: string | null;
  onSave: (company: Company) => void;
  onRemove: (leadId: string) => void;
  onOpen: (company: Company) => void;
  onPitch: (company: Company) => void;
}

function scoreColor(score: number) {
  if (score >= 90) return 'text-emerald-600';
  if (score >= 80) return 'text-yellow-600';
  return 'text-gray-500';
}

export default function CompanyCard({ company, product, savedLeadId, onSave, onRemove, onOpen, onPitch }: Props) {
  const { currency, converted } = resolveCompanyCurrency(company.country, company.currency);
  const price = company.selling_price ?? (company.verified ? demoPriceFor(company.id, product, currency) : null);

  return (
    <div
      onClick={() => onOpen(company)}
      className="group bg-white border border-gray-200 rounded-2xl p-5 flex flex-col gap-3.5 cursor-pointer transition-all duration-200 hover:border-yellow-400 hover:shadow-[0_8px_30px_rgba(234,179,8,0.15)] hover:-translate-y-0.5"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap">
            <h3 className="font-semibold text-gray-900 truncate group-hover:text-yellow-700 transition-colors">
              {company.name}
            </h3>
            {company.verified && (
              <span title="Verified company">
                <ShieldCheck size={15} className="text-emerald-500 shrink-0" />
              </span>
            )}
          </div>
          <div className="flex items-center gap-1 text-xs text-gray-500 mt-1">
            <MapPin size={12} className="shrink-0" />
            <span className="truncate">{company.address || `${company.city}, ${company.country}`}</span>
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className={`text-lg font-bold leading-none ${scoreColor(company.match_score)}`}>
            {company.match_score}
          </div>
          <div className="text-[10px] uppercase tracking-wide text-gray-400 mt-0.5">Match</div>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${ROLE_BADGE_STYLES[company.business_type] ?? 'border-gray-200 bg-gray-50 text-gray-700'}`}>
          {roleLabel(company.business_type)}
        </span>
        <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-gray-100 text-gray-600">
          {company.industry}
        </span>
      </div>

      <PriceTag price={price} currency={currency} converted={converted} sourceUrl={company.source_link || company.website} />

      <MarginCalculator price={price} currency={currency} />

      <div className="flex items-start gap-2 bg-yellow-50/70 border border-yellow-100 rounded-xl px-3 py-2.5">
        <Sparkles size={13} className="text-yellow-600 shrink-0 mt-0.5" />
        <p className="text-xs text-yellow-900/80 leading-relaxed">{company.match_reason}</p>
      </div>

      <ContactButtons company={company} compact />

      <div className="flex items-center justify-between border-t border-gray-100 pt-3">
        <div className="text-xs text-gray-500 truncate pr-2">
          <span className="font-medium text-gray-700">{company.contact_name}</span> · {company.contact_role}
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={(e) => { e.stopPropagation(); onPitch(company); }}
            className="flex items-center gap-1.5 text-xs font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 px-3 py-1.5 rounded-full transition-colors"
            title="Draft a cold outreach message"
          >
            <Wand2 size={13} />
            Generate Pitch
          </button>
          {savedLeadId ? (
          <button
            onClick={(e) => { e.stopPropagation(); onRemove(savedLeadId); }}
            className="flex items-center gap-1.5 text-xs font-medium text-red-600 hover:text-red-700 bg-red-50 hover:bg-red-100 px-3 py-1.5 rounded-full transition-colors shrink-0"
            title="Remove from pipeline"
          >
            <Trash2 size={13} />
            Saved
          </button>
          ) : (
          <button
            onClick={(e) => { e.stopPropagation(); onSave(company); }}
            className="flex items-center gap-1.5 text-xs font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 px-3 py-1.5 rounded-full transition-colors"
          >
            <UserPlus size={13} />
            Save Lead
          </button>
          )}
        </div>
      </div>
    </div>
  );
}
