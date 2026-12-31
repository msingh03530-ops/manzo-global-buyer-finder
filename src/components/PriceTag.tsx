import { ExternalLink, Tag } from 'lucide-react';
import { formatPrice } from '@/lib/pricing';

interface Props {
  price: number | null;
  currency: string;
  converted?: boolean;
  sourceUrl: string;
}

export default function PriceTag({ price, currency, converted = false, sourceUrl }: Props) {
  return (
    <div className="flex items-start gap-2 bg-emerald-50/60 border border-emerald-100 rounded-xl px-3 py-2.5">
      <Tag size={13} className="text-emerald-600 shrink-0 mt-0.5" />
      <div className="min-w-0">
        <div className="text-[10px] uppercase tracking-wide text-emerald-700/70 font-semibold">Current Selling Price</div>
        <div className="flex items-center gap-1.5">
          <div className="text-sm font-bold text-gray-900">{formatPrice(price, currency)}</div>
          {converted && price != null && (
            <span className="text-[9px] font-bold uppercase tracking-wide bg-sky-100 text-sky-700 px-1.5 py-0.5 rounded" title="This price is shown in a converted currency, not the country's own">
              converted
            </span>
          )}
        </div>
        {sourceUrl ? (
          <a
            href={sourceUrl}
            target="_blank"
            rel="noreferrer"
            onClick={(e) => e.stopPropagation()}
            className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:text-emerald-900 underline underline-offset-2"
          >
            Source link <ExternalLink size={10} />
          </a>
        ) : (
          price == null && <div className="text-[11px] text-gray-400 mt-0.5">No public listing available</div>
        )}
      </div>
    </div>
  );
}
