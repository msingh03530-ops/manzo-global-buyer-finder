import { useMemo, useState } from 'react';
import { Calculator, TrendingUp, TrendingDown, ArrowRightLeft } from 'lucide-react';
import { computeMargin, formatPrice, hasKnownRate } from '@/lib/pricing';

interface Props {
  price: number | null;
  currency: string;
}

export default function MarginCalculator({ price, currency }: Props) {
  const [costInput, setCostInput] = useState('');
  const [myPriceInput, setMyPriceInput] = useState('');

  const cost = useMemo(() => {
    const n = Number(costInput);
    return costInput !== '' && Number.isFinite(n) && n > 0 ? n : null;
  }, [costInput]);

  const myPrice = useMemo(() => {
    const n = Number(myPriceInput);
    return myPriceInput !== '' && Number.isFinite(n) && n > 0 ? n : null;
  }, [myPriceInput]);

  // Margin gap on my own cost -> my selling price
  const mine = useMemo(() => computeMargin(myPrice, cost), [myPrice, cost]);

  // Gap vs the buyer's listed market price
  const vsMarket = useMemo(() => {
    if (myPrice == null || price == null) return null;
    return price - myPrice; // positive = market pays more than my price
  }, [myPrice, price]);

  const marketMargin = useMemo(() => {
    if (price == null || cost == null || cost <= 0) return null;
    return computeMargin(price, cost);
  }, [price, cost]);

  return (
    <div className="bg-gray-50 border border-gray-200 rounded-xl p-3" onClick={(e) => e.stopPropagation()}>
      <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 mb-2">
        <Calculator size={13} className="text-yellow-600" />
        Margin Gap Calculator
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div className="relative">
          <input
            type="number"
            min={0}
            value={costInput}
            onChange={(e) => setCostInput(e.target.value)}
            onClick={(e) => e.stopPropagation()}
            placeholder="My cost price"
            className="w-full px-2.5 py-1.5 text-xs bg-white border border-gray-200 rounded-lg outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 transition-all"
          />
        </div>
        <div className="relative">
          <input
            type="number"
            min={0}
            value={myPriceInput}
            onChange={(e) => setMyPriceInput(e.target.value)}
            onClick={(e) => e.stopPropagation()}
            placeholder="My selling price"
            className="w-full px-2.5 py-1.5 text-xs bg-white border border-gray-200 rounded-lg outline-none focus:border-yellow-400 focus:ring-2 focus:ring-yellow-100 transition-all"
          />
        </div>
      </div>

      <div className="mt-2 flex items-center gap-1.5 text-[11px] text-gray-500">
        <ArrowRightLeft size={11} className="shrink-0" />
        <span>
          Market: {price != null ? formatPrice(price, currency) : 'Price not listed publicly'}
          {price != null && !hasKnownRate(currency) && ' (FX rate unknown — margin comparisons are on HOLD)'}
          {marketMargin?.marginPct != null && (
            <> · market margin <span className="font-semibold text-gray-700">{marketMargin.marginPct.toFixed(1)}%</span></>
          )}
        </span>
      </div>

      {mine.profit != null && mine.marginPct != null && hasKnownRate(currency) && (
        <div className={`mt-1.5 flex items-center gap-2 text-xs font-semibold ${mine.profit >= 0 ? 'text-emerald-700' : 'text-red-700'}`}>
          {mine.profit >= 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />}
          <span>
            My profit {formatPrice(mine.profit, currency)} · Margin {mine.marginPct.toFixed(1)}%
            {vsMarket != null && (
              <> · vs market <span className={vsMarket >= 0 ? 'text-emerald-700' : 'text-red-700'}>{vsMarket >= 0 ? '+' : ''}{formatPrice(vsMarket, currency)}</span></>
            )}
          </span>
        </div>
      )}
    </div>
  );
}
