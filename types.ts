export type BuyerType = 'buyer' | 'supplier' | 'both';

export type LeadStatus =
  | 'new'
  | 'contacted'
  | 'qualified'
  | 'proposal'
  | 'won'
  | 'lost'
  | 'replied';

export type SavedBuyerStatus = 'new' | 'contacted' | 'replied';

export interface Company {
  id: string;
  name: string;
  industry: string;
  country: string;
  city: string;
  employees: string;
  revenue: string;
  website: string;
  buyer_type: BuyerType;
  address: string;
  business_type: string;
  whatsapp: string;
  instagram: string;
  linkedin: string;
  match_reason: string;
  description: string;
  contact_name: string;
  contact_role: string;
  contact_email: string;
  phone: string;
  verified: boolean;
  match_score: number;
  selling_price: number | null;
  currency: string;
  source_link: string;
}

export interface SavedLead {
  id: string;
  company_id: string;
  status: LeadStatus;
  notes: string;
  created_at: string;
  company?: Company;
}

export interface SearchRecord {
  query: string;
  industry: string;
  country: string;
  buyer_type: string;
  result_count: number;
}

export const LEAD_STATUSES: { value: LeadStatus; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'qualified', label: 'Qualified' },
  { value: 'proposal', label: 'Proposal' },
  { value: 'won', label: 'Won' },
  { value: 'lost', label: 'Lost' },
];

export const STATUS_STYLES: Record<LeadStatus, string> = {
  new: 'bg-blue-50 text-blue-700 border-blue-200',
  contacted: 'bg-amber-50 text-amber-700 border-amber-200',
  qualified: 'bg-teal-50 text-teal-700 border-teal-200',
  proposal: 'bg-violet-50 text-violet-700 border-violet-200',
  won: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  lost: 'bg-red-50 text-red-700 border-red-200',
  replied: 'bg-emerald-50 text-emerald-700 border-emerald-200',
};

export const SAVED_BUYER_STATUSES: { value: SavedBuyerStatus; label: string }[] = [
  { value: 'new', label: 'New' },
  { value: 'contacted', label: 'Contacted' },
  { value: 'replied', label: 'Replied' },
];
