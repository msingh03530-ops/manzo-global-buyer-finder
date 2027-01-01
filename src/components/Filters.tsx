import { useEffect, useRef } from 'react';
import { Search, MapPin, Building2, SlidersHorizontal, X, Loader2 } from 'lucide-react';

export interface FilterState {
  product: string;
  country: string;
  city: string;
  buyerType: string;
  minScore: number;
}

export const EMPTY_FILTERS: FilterState = { product: '', country: '', city: '', buyerType: '', minScore: 0 };

interface Props {
  filters: FilterState;
  onChange: (f: FilterState) => void;
  onSearch: () => void;
  searching?: boolean;
}

const BUYER_TYPES = [
  { value: '', label: 'All Business Types' },
  { value: 'importer', label: 'Importers' },
  { value: 'exporter', label: 'Exporters' },
  { value: 'wholesaler', label: 'Wholesalers' },
  { value: 'retailer', label: 'Retailers / Shopkeepers' },
  { value: 'distributor', label: 'Distributors' },
  { value: 'manufacturer', label: 'Manufacturers' },
  { value: 'dealer', label: 'Dealers' },
  { value: 'corporate buyer', label: 'Corporate Buyers' },
  { value: 'normal customer', label: 'Normal Customers' },
];

export default function Filters({ filters, onChange, onSearch, searching = false }: Props) {
  const set = (patch: Partial<FilterState>) => onChange({ ...filters, ...patch });

  // Debounced auto-search: fire 600ms after the user stops typing in any text box
  const debounceRef = useRef<number | undefined>(undefined);
  const prevTextRef = useRef({ product: filters.product, country: filters.country, city: filters.city });
  const onSearchRef = useRef(onSearch);
  onSearchRef.current = onSearch;

  useEffect(() => {
    const prev = prevTextRef.current;
    if (prev.product === filters.product && prev.country === filters.country && prev.city === filters.city) return;
    prevTextRef.current = { product: filters.product, country: filters.country, city: filters.city };
    window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => onSearchRef.current(), 600);
    return () => window.clearTimeout(debounceRef.current);
  }, [filters.product, filters.country, filters.city]);

  return (
    <div className="glass rounded-2xl p-4 sm:p-5">
      <div className="flex items-center gap-2 text-sm font-semibold text-gray-900 mb-4">
        <SlidersHorizontal size={16} className="text-yellow-500" />
        Search & Filter
        {(filters.country || filters.city || filters.buyerType || filters.minScore > 0) && (
          <button
            onClick={() => onChange({ ...EMPTY_FILTERS, product: filters.product })}
            className="ml-auto flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-gray-800 transition-colors"
          >
            <X size={12} /> Clear filters
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="relative md:col-span-2">
          <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={filters.product}
            onChange={(e) => set({ product: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && onSearch()}
            placeholder="Product name / category — e.g. basmati rice, LED bulbs, coffee…"
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:bg-white focus:ring-2 focus:ring-yellow-100 transition-all placeholder:text-gray-400"
          />
        </div>
        <div className="relative">
          <MapPin size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={filters.country}
            onChange={(e) => set({ country: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && onSearch()}
            placeholder="Country — any country, or blank for Global (Auto)"
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:bg-white focus:ring-2 focus:ring-yellow-100 transition-all placeholder:text-gray-400"
          />
        </div>
        <div className="relative">
          <Building2 size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
          <input
            value={filters.city}
            onChange={(e) => set({ city: e.target.value })}
            onKeyDown={(e) => e.key === 'Enter' && onSearch()}
            placeholder="City — e.g. Mumbai, Dubai (optional)"
            className="w-full pl-10 pr-4 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:bg-white focus:ring-2 focus:ring-yellow-100 transition-all placeholder:text-gray-400"
          />
        </div>
        <select
          value={filters.buyerType}
          onChange={(e) => set({ buyerType: e.target.value })}
          className="w-full px-3.5 py-2.5 text-sm bg-gray-50 border border-gray-200 rounded-xl outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 transition-all text-gray-700 cursor-pointer"
        >
          {BUYER_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
        </select>
        <button
          onClick={onSearch}
          disabled={searching}
          className="px-6 py-2.5 text-sm font-semibold text-gray-900 bg-yellow-400 hover:bg-yellow-300 active:scale-[0.98] disabled:opacity-60 disabled:cursor-not-allowed rounded-xl transition-all shrink-0 flex items-center gap-2"
        >
          {searching && <Loader2 size={14} className="animate-spin" />}
          {searching ? 'Searching…' : 'Find Buyers'}
        </button>
      </div>

      <div className="flex items-center gap-4 mt-4">
        <span className="text-xs font-medium text-gray-500 whitespace-nowrap">Min. match score: <span className="text-gray-900 font-semibold">{filters.minScore}</span></span>
        <input
          type="range"
          min={0}
          max={95}
          step={5}
          value={filters.minScore}
          onChange={(e) => set({ minScore: Number(e.target.value) })}
          className="flex-1 max-w-xs accent-yellow-400 cursor-pointer"
        />
      </div>
    </div>
  );
}
