import { useEffect, useMemo, useState } from 'react';
import { BookmarkCheck, Download, X, Inbox, Flame, BrainCircuit, Loader2, Ban } from 'lucide-react';
import ContactButtons from '@/components/ContactButtons';
import { businessTypeLabel } from '@/components/CompanyCard';
import { supabase } from '@/lib/supabase';
import { triageBadge, type TriageRow } from '@/lib/triage';
import { SAVED_BUYER_STATUSES, type Company, type SavedBuyerStatus, type SavedLead } from '@/lib/types';

interface Props {
  leads: SavedLead[];
  hotLeadIds?: Set<string>;
  onRemove: (leadId: string) => void;
  onStatusChange: (leadId: string, status: SavedBuyerStatus) => void;
  onOpen: (company: Company) => void;
}

const STATUS_TAG_STYLES: Record<SavedBuyerStatus, string> = {
  new: 'bg-blue-50 text-blue-700 border-blue-200',
  contacted: 'bg-amber-50 text-amber-700 border-amber-200',
  replied: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

type AiFilter = '' | 'wholesaler' | 'retailer' | 'distributor' | 'spam';

const AI_FILTERS: Array<{ value: AiFilter; label: string }> = [
  { value: '', label: 'All' },
  { value: 'wholesaler', label: 'Wholesaler' },
  { value: 'retailer', label: 'Retailer' },
  { value: 'distributor', label: 'Distributor' },
  { value: 'spam', label: 'Spam' },
];

export default function SavedBuyers({ leads, hotLeadIds, onRemove, onStatusChange, onOpen }: Props) {
  const [statusFilter, setStatusFilter] = useState<SavedBuyerStatus | ''>('');
  const [aiFilter, setAiFilter] = useState<AiFilter>('');
  const [triageByLead, setTriageByLead] = useState<Record<string, TriageRow>>({});
  const [triageLoading, setTriageLoading] = useState(false);

  // Load AI triage verdicts for the saved leads (used for the filter + badges)
  useEffect(() => {
    let alive = true;
    if (leads.length === 0) {
      setTriageByLead({});
      return;
    }
    setTriageLoading(true);
    (async () => {
      try {
        const { data } = await supabase
          .from('ai_triage')
          .select('*')
          .order('created_at', { ascending: false });
        if (!alive) return;
        const map: Record<string, TriageRow> = {};
        for (const row of (data ?? []) as TriageRow[]) {
          if (!map[row.lead_id]) map[row.lead_id] = row; // latest verdict per lead
        }
        setTriageByLead(map);
      } catch {
        if (alive) setTriageByLead({});
      } finally {
        if (alive) setTriageLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [leads]);

  // latest classification per lead id
  const classificationOf = useMemo(() => {
    const map: Record<string, string> = {};
    for (const [leadId, row] of Object.entries(triageByLead)) map[leadId] = row.classification;
    return map;
  }, [triageByLead]);

  if (leads.length === 0) {
    return (
      <div className="bg-white border border-dashed border-gray-300 rounded-2xl py-20 flex flex-col items-center text-center px-6">
        <span className="flex items-center justify-center w-14 h-14 rounded-2xl bg-yellow-50 text-yellow-500 mb-4">
          <BookmarkCheck size={26} />
        </span>
        <h3 className="font-semibold text-gray-900">No saved buyers yet</h3>
        <p className="text-sm text-gray-500 mt-1 max-w-sm">
          Browse the Discover tab and click “Save Lead” on promising companies to bookmark them here.
        </p>
      </div>
    );
  }

  const aiCount = (f: AiFilter) =>
    f === '' ? leads.length : leads.filter((l) => classificationOf[l.id] === f).length;

  const visible = leads
    .filter((l) => (statusFilter ? l.status === statusFilter : true))
    .filter((l) => (aiFilter ? classificationOf[l.id] === aiFilter : true));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 bg-gray-100 rounded-full p-1">
          {([ '', ...SAVED_BUYER_STATUSES.map((s) => s.value) ] as const).map((val) => {
            const label = val === '' ? 'All' : SAVED_BUYER_STATUSES.find((s) => s.value === val)?.label ?? val;
            const count = val === '' ? leads.length : leads.filter((l) => l.status === val).length;
            return (
              <button
                key={val || 'all'}
                onClick={() => setStatusFilter(val as SavedBuyerStatus | '')}
                className={`px-3.5 py-1.5 rounded-full text-xs font-medium transition-all ${
                  statusFilter === val ? 'bg-yellow-400 text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                {label} <span className={`text-[10px] font-bold ${statusFilter === val ? 'text-gray-700' : 'text-gray-400'}`}>({count})</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1 bg-white border border-gray-200 rounded-full p-1">
          <span className="flex items-center gap-1 pl-2 pr-1 text-[10px] font-semibold uppercase tracking-wide text-gray-400">
            <BrainCircuit size={11} /> AI
          </span>
          {AI_FILTERS.map(({ value, label }) => {
            const count = aiCount(value);
            return (
              <button
                key={value || 'ai-all'}
                onClick={() => setAiFilter(value)}
                className={`px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                  aiFilter === value ? 'bg-gray-900 text-yellow-300 shadow-sm' : 'text-gray-500 hover:text-gray-800'
                }`}
              >
                {label} <span className={`text-[10px] font-bold ${aiFilter === value ? 'text-yellow-200' : 'text-gray-400'}`}>({count})</span>
              </button>
            );
          })}
        </div>
        {triageLoading && <Loader2 size={14} className="animate-spin text-gray-400" />}
      </div>

      {visible.length === 0 ? (
        <div className="bg-white border border-dashed border-gray-300 rounded-2xl py-14 flex flex-col items-center text-center px-6">
          <Inbox size={22} className="text-gray-300 mb-2" />
          <p className="text-sm text-gray-500">
            {aiFilter
              ? `No leads classified as ${aiFilter} yet. Open a lead and run AI Triage to classify it.`
              : 'No buyers with this status yet.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {visible.map((lead) => {
            const c = lead.company;
            if (!c) return null;
            const triage = triageByLead[lead.id];
            const badge = triage ? triageBadge(triage.match_probability) : null;
            return (
              <div
                key={lead.id}
                className="bg-white border border-gray-200 rounded-2xl p-5 flex flex-col gap-3 transition-all hover:border-yellow-300 hover:shadow-[0_8px_30px_rgba(234,179,8,0.12)]"
              >
                <div className="flex items-start justify-between gap-2">
                  <button onClick={() => onOpen(c)} className="text-left min-w-0">
                    <div className="font-semibold text-gray-900 truncate hover:text-yellow-700 transition-colors flex items-center gap-1.5">
                      {c.name}
                      {hotLeadIds?.has(lead.id) && (
                        <span className="flex items-center gap-0.5 text-[10px] font-bold uppercase text-orange-600 bg-orange-50 border border-orange-200 px-1.5 py-0.5 rounded-full shrink-0">
                          <Flame size={10} /> Hot
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-gray-500 mt-0.5 truncate">{businessTypeLabel(c.business_type)} · {c.city}, {c.country}</div>
                  </button>
                  <button
                    onClick={() => onRemove(lead.id)}
                    className="p-1.5 rounded-lg text-gray-300 hover:text-red-500 hover:bg-red-50 transition-colors shrink-0"
                    title="Remove from saved buyers"
                  >
                    <X size={15} />
                  </button>
                </div>

                {(badge || triage) && (
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {badge && (
                      <span className={`text-[10px] font-bold uppercase tracking-wide px-2 py-0.5 rounded-full border ${badge.tone}`}>
                        {badge.label} · {triage.match_probability.toFixed(2)}
                      </span>
                    )}
                    {triage?.classification === 'spam' && (
                      <span className="flex items-center gap-0.5 text-[10px] font-bold uppercase text-red-600 bg-red-50 border border-red-200 px-2 py-0.5 rounded-full">
                        <Ban size={10} /> Spam
                      </span>
                    )}
                    {!triage?.safe_to_run && triage && (
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full" title="Auto-actions held for manual approval">
                        Approval gate
                      </span>
                    )}
                  </div>
                )}

                <div className="text-xs text-gray-500 truncate">
                  <span className="font-medium text-gray-700">{c.contact_name}</span> · {c.contact_role}
                </div>

                <div className="flex items-center gap-1.5">
                  {SAVED_BUYER_STATUSES.map((s) => (
                    <button
                      key={s.value}
                      onClick={() => onStatusChange(lead.id, s.value)}
                      className={`flex-1 text-[11px] font-semibold px-2 py-1.5 rounded-lg border transition-all ${
                        lead.status === s.value
                          ? STATUS_TAG_STYLES[s.value] + ' ring-1 ring-current/20'
                          : 'bg-white border-gray-200 text-gray-400 hover:text-gray-700 hover:border-gray-300'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>

                <ContactButtons company={c} compact />

                {lead.notes && (
                  <div className="text-[11px] text-gray-500 bg-gray-50 border border-gray-100 rounded-lg px-2.5 py-2 line-clamp-2">{lead.notes}</div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
