// Country -> currency mapping + deterministic demo selling prices.
export function currencyForCountry(country: string): string {
  const c = country.trim().toLowerCase();
  if (!c) return 'USD';
  const map: Record<string, string> = {
    india: 'INR', 'united states': 'USD', usa: 'USD', us: 'USD', america: 'USD',
    'united kingdom': 'GBP', uk: 'GBP', england: 'GBP',
    germany: 'EUR', france: 'EUR', spain: 'EUR', italy: 'EUR', netherlands: 'EUR',
    belgium: 'EUR', ireland: 'EUR', austria: 'EUR', portugal: 'EUR', greece: 'EUR',
    finland: 'EUR', 'saudi arabia': 'SAR', uae: 'AED', 'united arab emirates': 'AED',
    dubai: 'AED', qatar: 'QAR', kuwait: 'KWD', singapore: 'SGD', japan: 'JPY',
    'south korea': 'KRW', korea: 'KRW', china: 'CNY', australia: 'AUD', canada: 'CAD',
    brazil: 'BRL', 'south africa': 'ZAR', kenya: 'KES', nigeria: 'NGN', turkey: 'TRY',
    vietnam: 'VND', thailand: 'THB', indonesia: 'IDR', malaysia: 'MYR', pakistan: 'PKR',
    bangladesh: 'BDT', 'sri lanka': 'LKR', poland: 'PLN', sweden: 'SEK', norway: 'NOK',
    denmark: 'DKK', switzerland: 'CHF', mexico: 'MXN', argentina: 'ARS', chile: 'CLP',
    colombia: 'COP', egypt: 'EGP', morocco: 'MAD', ghana: 'GHS', tanzania: 'TZS',
  };
  if (map[c]) return map[c];
  for (const key of Object.keys(map)) {
    if (c.includes(key)) return map[key];
  }
  return 'USD';
}

const USD_RATES: Record<string, number> = {
  USD: 1, INR: 84, EUR: 0.92, GBP: 0.79, AED: 3.67, SAR: 3.75, QAR: 3.64,
  KWD: 0.31, SGD: 1.34, JPY: 152, KRW: 1380, CNY: 7.25, AUD: 1.52, CAD: 1.37,
  BRL: 5.8, ZAR: 18.2, KES: 129, NGN: 1650, TRY: 34.5, VND: 25400, THB: 34.5,
  IDR: 15800, MYR: 4.45, PKR: 278, BDT: 120, LKR: 295, PLN: 3.95, SEK: 10.6,
  NOK: 10.8, DKK: 6.9, CHF: 0.88, MXN: 20.2, ARS: 1030, CLP: 950, COP: 4300,
  EGP: 48.5, MAD: 9.9, GHS: 15.5, TZS: 2700,
};

// A comparison/conversion is only honest when we actually hold an FX rate
// for the currency — never silently fall back to 1:1.
export function hasKnownRate(currency: string): boolean {
  return currency.trim().toUpperCase() in USD_RATES;
}

function convertFromUsd(usdAmount: number, currency: string): number {
  return usdAmount * (USD_RATES[currency] ?? 1);
}

// Deterministic USD base price from a company id + searched product, so demo
// prices are stable across reloads but vary per company and product.
function usdBasePrice(companyId: string, product: string): number | null {
  if (!product) return null;
  const key = `${companyId}:${product.toLowerCase().trim()}`;
  let h = 0;
  for (let i = 0; i < key.length; i++) {
    h = (h * 31 + key.charCodeAt(i)) >>> 0;
  }
  const base = [450, 1200, 2600, 4800, 8200][h % 5];
  return base + (h % 23) * 37;
}

export function demoPriceFor(companyId: string, product: string, currency: string): number | null {
  if (!hasKnownRate(currency)) return null; // no FX rate -> no invented price
  const usd = usdBasePrice(companyId, product);
  if (usd == null) return null;
  return Math.round(convertFromUsd(usd, currency) / 10) * 10;
}

export function formatPrice(amount: number | null, currency: string): string {
  if (amount == null) return 'Price not listed publicly';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString()}`;
  }
}

export interface MarginResult {
  profit: number | null;
  marginPct: number | null;
}

export function computeMargin(price: number | null, cost: number | null): MarginResult {
  if (price == null || cost == null || cost <= 0) return { profit: null, marginPct: null };
  const profit = price - cost;
  return { profit, marginPct: (profit / price) * 100 };
}

// Resolves the currency a lead card should display. A stored currency that
// differs from the country's own is treated as an explicit conversion and
// flagged, so the same country never shows mixed currencies by accident.
export function resolveCompanyCurrency(country: string, stored?: string | null): { currency: string; converted: boolean } {
  const expected = currencyForCountry(country);
  const c = (stored ?? '').trim().toUpperCase();
  if (!c) return { currency: expected, converted: false };
  return { currency: c, converted: c !== expected };
}
