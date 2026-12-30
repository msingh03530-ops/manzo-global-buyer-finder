/*
# Add selling price, currency and source link fields

1. Plain-English explanation
Lead cards now show each buyer's current selling price in the local
country currency, plus a link to where that price was found (or a note
that the price is not listed publicly). This migration adds the columns
that back those features to both the demo `companies` table and the
live-fetched `live_leads` table.

2. Modified Tables
- `companies` (demo directory)
  - `selling_price` (double precision, nullable) — the listed selling
    price in the company's local currency. Demo rows start with NULL
    ("price not listed publicly") and the app computes deterministic
    sample prices in memory, so no fake prices are stored.
  - `currency` (text, not null, default 'USD') — ISO currency code for
    the selling price, derived from the company's country.
  - `source_link` (text, not null, default '') — URL where the price
    was found; empty means no public listing.
- `live_leads` (web-fetched leads)
  - same three columns, filled by the app when a live result includes
    a price source (website) and currency derived from country.

3. Security
- No new tables, no policy changes. Existing RLS policies continue to
  apply; the new columns are covered by the existing table grants.

4. Notes
- All changes are idempotent (`IF NOT EXISTS`) and safe to re-run.
- Backfill sets `currency` from each row's country using a mapping that
  mirrors the app's `currencyForCountry()` helper; rows in unmapped
  countries stay 'USD'.
*/

ALTER TABLE companies ADD COLUMN IF NOT EXISTS selling_price double precision;
ALTER TABLE companies ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'USD';
ALTER TABLE companies ADD COLUMN IF NOT EXISTS source_link text NOT NULL DEFAULT '';

ALTER TABLE live_leads ADD COLUMN IF NOT EXISTS selling_price double precision;
ALTER TABLE live_leads ADD COLUMN IF NOT EXISTS currency text NOT NULL DEFAULT 'USD';
ALTER TABLE live_leads ADD COLUMN IF NOT EXISTS source_link text NOT NULL DEFAULT '';

-- Backfill currency for demo companies from their country (mirrors the app helper).
UPDATE companies SET currency = CASE
  WHEN lower(country) IN ('india') THEN 'INR'
  WHEN lower(country) IN ('united states', 'usa', 'us', 'america') THEN 'USD'
  WHEN lower(country) IN ('united kingdom', 'uk', 'england') THEN 'GBP'
  WHEN lower(country) IN ('germany', 'france', 'spain', 'italy', 'netherlands', 'belgium', 'ireland', 'austria', 'portugal', 'greece', 'finland') THEN 'EUR'
  WHEN lower(country) IN ('saudi arabia') THEN 'SAR'
  WHEN lower(country) IN ('uae', 'united arab emirates') THEN 'AED'
  WHEN lower(country) IN ('qatar') THEN 'QAR'
  WHEN lower(country) IN ('kuwait') THEN 'KWD'
  WHEN lower(country) IN ('singapore') THEN 'SGD'
  WHEN lower(country) IN ('japan') THEN 'JPY'
  WHEN lower(country) IN ('south korea', 'korea') THEN 'KRW'
  WHEN lower(country) IN ('china') THEN 'CNY'
  WHEN lower(country) IN ('australia') THEN 'AUD'
  WHEN lower(country) IN ('canada') THEN 'CAD'
  WHEN lower(country) IN ('brazil') THEN 'BRL'
  WHEN lower(country) IN ('south africa') THEN 'ZAR'
  WHEN lower(country) IN ('kenya') THEN 'KES'
  WHEN lower(country) IN ('nigeria') THEN 'NGN'
  WHEN lower(country) IN ('turkey') THEN 'TRY'
  WHEN lower(country) IN ('vietnam') THEN 'VND'
  WHEN lower(country) IN ('thailand') THEN 'THB'
  WHEN lower(country) IN ('indonesia') THEN 'IDR'
  WHEN lower(country) IN ('malaysia') THEN 'MYR'
  WHEN lower(country) IN ('pakistan') THEN 'PKR'
  WHEN lower(country) IN ('bangladesh') THEN 'BDT'
  WHEN lower(country) IN ('sri lanka') THEN 'LKR'
  WHEN lower(country) IN ('poland') THEN 'PLN'
  WHEN lower(country) IN ('sweden') THEN 'SEK'
  WHEN lower(country) IN ('norway') THEN 'NOK'
  WHEN lower(country) IN ('denmark') THEN 'DKK'
  WHEN lower(country) IN ('switzerland') THEN 'CHF'
  WHEN lower(country) IN ('mexico') THEN 'MXN'
  WHEN lower(country) IN ('argentina') THEN 'ARS'
  WHEN lower(country) IN ('chile') THEN 'CLP'
  WHEN lower(country) IN ('colombia') THEN 'COP'
  WHEN lower(country) IN ('egypt') THEN 'EGP'
  WHEN lower(country) IN ('morocco') THEN 'MAD'
  WHEN lower(country) IN ('ghana') THEN 'GHS'
  WHEN lower(country) IN ('tanzania') THEN 'TZS'
  ELSE 'USD'
END
WHERE currency = 'USD';
