import { ShieldCheck, Building2, UserPlus, Trash2, ExternalLink, X, Sparkles, Wand2 } from 'lucide-react';
import ContactButtons from '@/components/ContactButtons';
import PriceTag from '@/components/PriceTag';
import MarginCalculator from '@/components/MarginCalculator';
import SignalsPanel from '@/components/SignalsPanel';
import CompetitorPanel from '@/components/CompetitorPanel';
import ContactPanel from '@/components/ContactPanel';
import TriagePanel from '@/components/TriagePanel';
import VisionPanel from '@/components/VisionPanel';
import { businessTypeLabel } from '@/components/CompanyCard';
import { resolveCompanyCurrency, demoPriceFor } from '@/lib/pricing';
import type { Company } from '@/lib/types';

interface Props {
  company: Company;
  product: string;
  leadId?: string;
  savedLeadId: string | null;
  onSave: (company: Company) => void;
  onRemove: (leadId: string) => void;
  onPitch: (company: Company) => void;
  onClose: () => void;
}

export default function CompanyDetail({ company, product, leadId, savedLeadId, onSave, onRemove, onPitch, onClose }: Props) {
  const { currency, converted } = resolveCompanyCurrency(company.country, company.currency);
  const price = company.selling_price ?? (company.verified ? demoPriceFor(company.id, product, currency) : null);
  const facts = [
    { label: 'Industry', value: company.industry },
    { label: 'Location', value: `${company.city}, ${company.country}` },
    { label: 'Employees', value: company.employees },
    { label: 'Revenue', value: company.revenue },
    { label: 'Type', value: businessTypeLabel(company.business_type) },
  ];

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className="relative w-full max-w-lg bg-white h-full overflow-y-auto shadow-2xl animate-[slideIn_.25s_ease-out]">
        <div className="sticky top-0 bg-white/90 backdrop-blur border-b border-gray-100 px-6 py-4 flex items-center justify-between z-10">
          <span className="text-xs font-semibold uppercase tracking-wider text-gray-400">Company Profile</span>
          <button onClick={onClose} className="p-2 rounded-full hover:bg-gray-100 text-gray-500 transition-colors" aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="px-6 py-6 flex flex-col gap-6">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-bold text-gray-900">{company.name}</h2>
              {company.verified && (
                <span className="flex items-center gap-1 text-xs font-medium text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                  <ShieldCheck size={12} /> Verified
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 text-sm text-gray-500 mt-1.5">
              <Building2 size={14} />
              {company.website.replace('https://', '')}
              <a href={company.website} target="_blank" rel="noreferrer" className="text-yellow-600 hover:text-yellow-700 flex items-center gap-0.5 font-medium">
                Visit <ExternalLink size={12} />
              </a>
            </div>
          </div>

          <div className="flex items-center gap-4 bg-gradient-to-r from-yellow-50 to-white border border-yellow-200 rounded-2xl p-4">
            <div className="text-center">
              <div className="text-3xl font-bold text-gray-900">{company.match_score}</div>
              <div className="text-[10px] uppercase tracking-wide text-gray-500">Match Score</div>
            </div>
            <div className="flex-1 h-2 rounded-full bg-yellow-100 overflow-hidden">
              <div className="h-full rounded-full bg-yellow-400 transition-all duration-500" style={{ width: `${company.match_score}%` }} />
            </div>
          </div>

          <div className="flex items-start gap-2 bg-yellow-50/70 border border-yellow-100 rounded-xl px-4 py-3">
            <Sparkles size={14} className="text-yellow-600 shrink-0 mt-0.5" />
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wide text-yellow-700">Why this match</div>
              <p className="text-sm text-yellow-900/80 leading-relaxed mt-0.5">{company.match_reason}</p>
            </div>
          </div>

          <p className="text-sm text-gray-600 leading-relaxed">{company.description}</p>

          <PriceTag price={price} currency={currency} converted={converted} sourceUrl={company.source_link || company.website} />

          <MarginCalculator price={price} currency={currency} />

          {leadId && (
            <>
              <SignalsPanel leadId={leadId} companyName={company.name} />
              <CompetitorPanel leadId={leadId} companyName={company.name} industry={company.industry} country={company.country} />
              <ContactPanel
                leadId={leadId}
                companyName={company.name}
                website={company.website}
                city={company.city}
                country={company.country}
                knownEmail={company.contact_email}
                knownPhone={company.phone}
              />
              <TriagePanel
                leadId={leadId}
                companyName={company.name}
                description={company.description}
                businessType={company.business_type}
                industry={company.industry}
                country={company.country}
                city={company.city}
                website={company.website}
                matchScore={company.match_score}
              />
              <VisionPanel
                companyName={company.name}
                productHint={company.industry}
              />
            </>
          )}

          <div className="bg-gray-50 rounded-xl px-4 py-3">
            <div className="text-[11px] uppercase tracking-wide text-gray-400">Address</div>
            <div className="text-sm font-medium text-gray-800 mt-0.5">{company.address || `${company.city}, ${company.country}`}</div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            {facts.map((f) => (
              <div key={f.label} className="bg-gray-50 rounded-xl px-4 py-3">
                <div className="text-[11px] uppercase tracking-wide text-gray-400">{f.label}</div>
                <div className="text-sm font-medium text-gray-800 capitalize mt-0.5">{f.value}</div>
              </div>
            ))}
          </div>

          <div className="border border-gray-200 rounded-2xl p-5 flex flex-col gap-4">
            <h3 className="text-sm font-semibold text-gray-900">Direct Contact</h3>
            <div className="flex flex-col gap-1">
              <div className="font-medium text-gray-800 text-sm">{company.contact_name}</div>
              <div className="text-gray-500 text-xs">{company.contact_role}</div>
            </div>
            <ContactButtons company={company} />
          </div>

          <button
            onClick={() => onPitch(company)}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 transition-colors"
          >
            <Wand2 size={16} /> Generate Pitch
          </button>

          {savedLeadId ? (
            <button
              onClick={() => onRemove(savedLeadId)}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-red-600 bg-red-50 hover:bg-red-100 transition-colors"
            >
              <Trash2 size={16} /> Remove from Pipeline
            </button>
          ) : (
            <button
              onClick={() => onSave(company)}
              className="w-full flex items-center justify-center gap-2 py-3 rounded-xl font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 transition-colors"
            >
              <UserPlus size={16} /> Save to Pipeline
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
