import { KanbanSquare, X, Inbox } from 'lucide-react';
import ContactButtons from '@/components/ContactButtons';
import { businessTypeLabel } from '@/components/CompanyCard';
import { LEAD_STATUSES, STATUS_STYLES, type Company, type LeadStatus, type SavedLead } from '@/lib/types';

interface Props {
  leads: SavedLead[];
  leadByCompany: Record<string, SavedLead>;
  onRemove: (leadId: string) => void;
  onStatusChange: (leadId: string, status: LeadStatus) => void;
  onNotesChange: (leadId: string, notes: string) => void;
  onOpen: (company: Company) => void;
}

const COLUMNS: LeadStatus[] = ['new', 'contacted', 'qualified', 'proposal', 'won', 'lost'];

export default function Pipeline({
  leads, leadByCompany, onRemove, onStatusChange, onNotesChange, onOpen,
}: Props) {
  const byStatus = (status: LeadStatus) => leads.filter((l) => l.status === status);

  if (leads.length === 0) {
    return (
      <div className="bg-white border border-dashed border-gray-300 rounded-2xl py-20 flex flex-col items-center text-center px-6">
        <span className="flex items-center justify-center w-14 h-14 rounded-2xl bg-yellow-50 text-yellow-500 mb-4">
          <KanbanSquare size={26} />
        </span>
        <h3 className="font-semibold text-gray-900">Your pipeline is empty</h3>
        <p className="text-sm text-gray-500 mt-1 max-w-sm">
          Browse the Discover tab and click “Save Lead” on any company to start building your deal flow here.
        </p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto pb-2 -mx-4 px-4 sm:mx-0 sm:px-0">
      <div className="flex gap-3 min-w-max lg:min-w-0 lg:grid lg:grid-cols-6">
        {COLUMNS.map((status) => {
          const items = byStatus(status);
          return (
            <div key={status} className="w-[260px] lg:w-auto bg-gray-50 border border-gray-200 rounded-2xl p-3 flex flex-col gap-2">
              <div className="flex items-center justify-between px-1 pb-1">
                <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${STATUS_STYLES[status]}`}>
                  {LEAD_STATUSES.find((s) => s.value === status)?.label}
                </span>
                <span className="text-xs text-gray-400 font-medium">{items.length}</span>
              </div>

              {items.length === 0 && (
                <div className="flex flex-col items-center py-6 text-gray-300">
                  <Inbox size={20} />
                </div>
              )}

              {items.map((lead) => {
                const c = lead.company;
                if (!c) return null;
                return (
                  <div
                    key={lead.id}
                    className="bg-white border border-gray-200 rounded-xl p-3 flex flex-col gap-2 shadow-sm hover:border-yellow-300 transition-colors"
                  >
                    <button onClick={() => onOpen(c)} className="text-left">
                      <div className="text-sm font-semibold text-gray-900 truncate hover:text-yellow-700 transition-colors">{c.name}</div>
                      <div className="text-[11px] text-gray-500 truncate">{businessTypeLabel(c.business_type)} · {c.country}</div>
                    </button>
                    <div className="text-[11px] text-gray-500 truncate">
                      <span className="font-medium text-gray-700">{c.contact_name}</span> · {c.contact_role}
                    </div>

                    <ContactButtons company={c} compact />

                    <select
                      value={lead.status}
                      onChange={(e) => onStatusChange(lead.id, e.target.value as LeadStatus)}
                      className={`w-full text-[11px] font-medium px-2 py-1.5 rounded-lg border bg-white outline-none cursor-pointer focus:ring-2 focus:ring-yellow-100 ${STATUS_STYLES[lead.status]}`}
                    >
                      {LEAD_STATUSES.map((s) => (
                        <option key={s.value} value={s.value}>{s.label}</option>
                      ))}
                    </select>

                    <textarea
                      value={lead.notes}
                      onChange={(e) => onNotesChange(lead.id, e.target.value)}
                      placeholder="Add notes…"
                      rows={2}
                      className="w-full text-[11px] px-2 py-1.5 rounded-lg bg-gray-50 border border-gray-200 outline-none resize-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 placeholder:text-gray-400"
                    />

                    <div className="flex items-center justify-between">
                      <button
                        onClick={() => onRemove(lead.id)}
                        className="flex items-center gap-1 text-[11px] font-medium text-red-500 hover:text-red-700 transition-colors"
                      >
                        <X size={12} /> Remove
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
