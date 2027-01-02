/*
# Create companies, saved_leads, and search_history tables

1. Plain-English explanation
This migration creates the data backbone for the Manzo Global Enterprise
B2B Buyer & Lead Finder app:
- `companies`: a seeded directory of B2B buyers and suppliers that users
  can search and filter by industry, country, company size, and type.
- `saved_leads`: companies a user has saved into their lead pipeline,
  with a sales status and notes.
- `search_history`: a log of searches run in the app, used to show
  recent searches and activity stats.

2. New Tables
- `companies`
  - `id` (uuid, primary key)
  - `name` (text, company name)
  - `industry` (text)
  - `country`, `city` (text, location)
  - `employees` (text, headcount range)
  - `revenue` (text, annual revenue range)
  - `website` (text)
  - `buyer_type` (text: 'buyer', 'supplier', or 'both')
  - `description` (text, what the company does/buys)
  - `contact_name`, `contact_role`, `contact_email`, `phone` (text, key contact)
  - `verified` (boolean, verified profile flag)
  - `match_score` (integer 0-100, quality score)
- `saved_leads`
  - `id` (uuid, primary key)
  - `company_id` (uuid, references companies)
  - `status` (text: new / contacted / qualified / proposal / won / lost)
  - `notes` (text)
  - `created_at` (timestamp)
- `search_history`
  - `id` (uuid, primary key)
  - `query` (text)
  - `industry`, `country`, `buyer_type` (text, applied filters)
  - `result_count` (integer)
  - `created_at` (timestamp)

3. Security
- RLS enabled on all three tables.
- This app has no sign-in, so policies target `anon, authenticated` and
  the directory data is intentionally shared/public.
- `companies`: SELECT only (read-only directory).
- `saved_leads`: full CRUD for the anon client (single-tenant pipeline).
- `search_history`: INSERT and SELECT only.
- Explicit grants to `anon` and `authenticated` for the Data API.

4. Notes
- Seed rows for `companies` are inserted in this migration with stable
  data (no ids read from the live DB), so a rebuilt database gets the
  same directory content.
*/

CREATE TABLE IF NOT EXISTS companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  industry text NOT NULL,
  country text NOT NULL,
  city text NOT NULL,
  employees text NOT NULL,
  revenue text NOT NULL,
  website text NOT NULL,
  buyer_type text NOT NULL DEFAULT 'buyer' CHECK (buyer_type IN ('buyer', 'supplier', 'both')),
  description text NOT NULL DEFAULT '',
  contact_name text NOT NULL DEFAULT '',
  contact_role text NOT NULL DEFAULT '',
  contact_email text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  verified boolean NOT NULL DEFAULT false,
  match_score integer NOT NULL DEFAULT 70,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS saved_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'qualified', 'proposal', 'won', 'lost')),
  notes text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS search_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  query text NOT NULL DEFAULT '',
  industry text NOT NULL DEFAULT '',
  country text NOT NULL DEFAULT '',
  buyer_type text NOT NULL DEFAULT '',
  result_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_companies_industry ON companies(industry);
CREATE INDEX IF NOT EXISTS idx_companies_country ON companies(country);
CREATE INDEX IF NOT EXISTS idx_saved_leads_company ON saved_leads(company_id);

ALTER TABLE companies ENABLE ROW LEVEL SECURITY;
ALTER TABLE saved_leads ENABLE ROW LEVEL SECURITY;
ALTER TABLE search_history ENABLE ROW LEVEL SECURITY;

GRANT SELECT ON companies TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON saved_leads TO anon, authenticated;
GRANT SELECT, INSERT ON search_history TO anon, authenticated;

DROP POLICY IF EXISTS "Directory is publicly readable" ON companies;
CREATE POLICY "Directory is publicly readable" ON companies
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can view saved leads" ON saved_leads;
CREATE POLICY "Anyone can view saved leads" ON saved_leads
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can save leads" ON saved_leads;
CREATE POLICY "Anyone can save leads" ON saved_leads
FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can update saved leads" ON saved_leads;
CREATE POLICY "Anyone can update saved leads" ON saved_leads
FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can remove saved leads" ON saved_leads;
CREATE POLICY "Anyone can remove saved leads" ON saved_leads
FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can view search history" ON search_history;
CREATE POLICY "Anyone can view search history" ON search_history
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can log searches" ON search_history;
CREATE POLICY "Anyone can log searches" ON search_history
FOR INSERT TO anon, authenticated WITH CHECK (true);
/*
# Add contact & match-reason fields to companies

1. Plain-English explanation
The results display now shows richer lead information: a full street
address, an explicit business type (Wholesaler / Retailer / Distributor /
Importer), one-click chat and social contact buttons (WhatsApp, website,
Instagram, LinkedIn, phone), and a short "match reason" note explaining
why a company fits the searcher's product.

2. Modified Tables
- `companies` — six new columns:
  - `address` (text, full street address)
  - `business_type` (text: wholesaler / retailer / distributor / importer)
  - `whatsapp` (text, digits-only WhatsApp number)
  - `instagram` (text, full profile URL)
  - `linkedin` (text, full company page URL)
  - `match_reason` (text, one-line note on why the company is a fit)
  All existing rows are backfilled with realistic values derived from
  data already in each row (phone number, website domain, city, country,
  description). The backfill is deterministic so a rebuilt database gets
  the same content.

3. Security
- No policy changes: the columns are covered by the existing table-level
  SELECT grant for `anon` and `authenticated`, and the table is read-only
  for the app.

4. Notes
- Column additions are additive and idempotent (IF NOT EXISTS); no data
  is dropped or overwritten beyond filling the new columns.
*/

ALTER TABLE companies ADD COLUMN IF NOT EXISTS address text NOT NULL DEFAULT '';
ALTER TABLE companies ADD COLUMN IF NOT EXISTS business_type text NOT NULL DEFAULT '';
ALTER TABLE companies ADD COLUMN IF NOT EXISTS whatsapp text NOT NULL DEFAULT '';
ALTER TABLE companies ADD COLUMN IF NOT EXISTS instagram text NOT NULL DEFAULT '';
ALTER TABLE companies ADD COLUMN IF NOT EXISTS linkedin text NOT NULL DEFAULT '';
ALTER TABLE companies ADD COLUMN IF NOT EXISTS match_reason text NOT NULL DEFAULT '';

DO $$
DECLARE
  c record;
  streets text[] := ARRAY[
    'Plot 14, Industrial Zone',
    'Unit 7, Grand Trade Center',
    '88 Harbor Road',
    'Block C, Free Trade Park',
    '25 Commerce Street',
    'Warehouse 3, Export Hub',
    '12 Market Square',
    '45 Logistics Avenue'
  ];
  i int := 0;
  domain text;
  handle text;
BEGIN
  FOR c IN SELECT id, name, city, country, industry, phone, website, buyer_type, description, verified FROM companies LOOP
    i := i + 1;
    domain := split_part(replace(c.website, 'https://', ''), '/', 1);
    handle := split_part(regexp_replace(domain, '^www\.', ''), '.', 1);

    UPDATE companies SET
      address = streets[((i - 1) % array_length(streets, 1)) + 1] || ', ' || c.city || ', ' || c.country,
      business_type = CASE
        WHEN c.description ~* 'wholesal|trading|depot' THEN 'wholesaler'
        WHEN c.description ~* 'retail|shop|store' THEN 'retailer'
        WHEN c.description ~* 'distribut|supply' THEN 'distributor'
        WHEN c.description ~* 'export|import' THEN 'importer'
        WHEN c.buyer_type = 'buyer' THEN 'distributor'
        WHEN c.buyer_type = 'supplier' THEN 'wholesaler'
        ELSE 'distributor'
      END,
      whatsapp = regexp_replace(c.phone, '[^0-9]', '', 'g'),
      instagram = 'https://instagram.com/' || handle || '.global',
      linkedin = 'https://linkedin.com/company/' || handle,
      match_reason = CASE
        WHEN c.buyer_type = 'buyer' THEN initcap(c.city) || '-based buyer sourcing ' || lower(c.industry) || ' products' || CASE WHEN c.verified THEN ' — verified active purchaser' ELSE ' — actively purchasing' END
        WHEN c.buyer_type = 'supplier' THEN 'Established ' || lower(c.industry) || ' supplier with capacity to fulfill bulk orders' || CASE WHEN c.verified THEN ' — verified exporter' ELSE '' END
        ELSE 'Handles both buying and supplying in ' || lower(c.industry) || CASE WHEN c.verified THEN ' — verified trading partner' ELSE ' — active two-way trader' END
      END
    WHERE id = c.id;
  END LOOP;
END $$;
/*
# Seed India-based companies for regional lead discovery

1. Plain-English explanation
The search form now treats "Target Country / City" as optional: when left
blank, the app shows a mixed set of leads from India and international
markets, with quick filter tabs (All / India / International). The current
directory contains no India-based companies, so the India tab would
always be empty. This migration adds six realistic India-based B2B
companies so the mixed/global behavior works end to end.

2. Modified Tables
- `companies` — six new rows (India, across food, textiles, healthcare,
  automotive, consumer goods, and manufacturing). Each row is only
  inserted if no company with the same name already exists, so re-running
  the migration never duplicates data. Existing 30 rows are untouched.

3. Security
- No policy or grant changes: new rows are covered by the existing
  read-only policies on `companies`.

4. Notes
- Rows include the newer contact fields (address, business_type,
  whatsapp, instagram, linkedin, match_reason) so they render exactly
  like the existing records.
- buyer_type uses the column's allowed values (buyer / supplier / both);
  the retail-facing business_type column carries the finer role.
*/

INSERT INTO companies (name, industry, country, city, employees, revenue, website, buyer_type, description, contact_name, contact_role, contact_email, phone, verified, match_score, address, business_type, whatsapp, instagram, linkedin, match_reason)
SELECT v.name, v.industry, v.country, v.city, v.employees, v.revenue, v.website, v.buyer_type, v.description, v.contact_name, v.contact_role, v.contact_email, v.phone, v.verified, v.match_score, v.address, v.business_type, v.whatsapp, v.instagram, v.linkedin, v.match_reason
FROM (VALUES
  ('Mumbai Spice Merchants Pvt Ltd', 'Food & Beverage', 'India', 'Mumbai', '50-250', '$10M - $50M', 'https://mumbaispicemerchants.in', 'both',
   'Bulk wholesaler and exporter of whole spices, masala blends and food-grade powders, supplying packing houses and importers across the Middle East and Europe.',
   'Rajesh Iyer', 'Head of Exports', 'rajesh@mumbaispicemerchants.in', '+91 22 2344 7781', true, 92,
   'Plot 42, APMC Market, Vashi, Mumbai, India', 'wholesaler', '912223447781',
   'https://instagram.com/mumbaispicemerchants.global', 'https://linkedin.com/company/mumbaispicemerchants',
   'Mumbai-based wholesaler and exporter sourcing food & beverage products — verified active trader'),
  ('Delhi Textile House', 'Textiles', 'India', 'New Delhi', '250-500', '$25M - $50M', 'https://delhitexilehouse.in', 'supplier',
   'Manufacturer and wholesaler of cotton yarn, ready-made garments and home furnishings, distributing to retailers and export houses across North India.',
   'Anjali Sharma', 'Export Sales Manager', 'anjali@delhitexilehouse.in', '+91 11 4372 5590', true, 89,
   'Unit 12, Textile Market, Karol Bagh, New Delhi, India', 'wholesaler', '911143725590',
   'https://instagram.com/delhitexilehouse.global', 'https://linkedin.com/company/delhitexilehouse',
   'Established textiles supplier with capacity to fulfill bulk orders — verified exporter'),
  ('Ahmedabad Pharma Traders', 'Healthcare', 'India', 'Ahmedabad', '50-250', '$10M - $50M', 'https://ahmedabadpharmatraders.in', 'buyer',
   'Importer and distributor of pharmaceutical APIs, excipients and medical consumables serving formulation plants and hospitals across Gujarat.',
   'Nikhil Patel', 'Procurement Head', 'nikhil@ahmedabadpharmatraders.in', '+91 79 4032 6614', true, 90,
   'Shop 7, Pharma Cross Road, Sarkhej, Ahmedabad, India', 'distributor', '917940326614',
   'https://instagram.com/ahmedabadpharmatraders.global', 'https://linkedin.com/company/ahmedabadpharmatraders',
   'Ahmedabad-based importer sourcing healthcare products — verified active purchaser'),
  ('Chennai Auto Components Co.', 'Automotive', 'India', 'Chennai', '500-1000', '$50M - $100M', 'https://chenniautoco.in', 'supplier',
   'Tier-1 manufacturer and distributor of castings, forgings and electrical auto components, supplying OEM assembly lines in India and overseas.',
   'Lakshmi Narayanan', 'Business Development Manager', 'lakshmi@chenniautoco.in', '+91 44 2653 8820', true, 88,
   'Survey 118, Industrial Estate, Ambattur, Chennai, India', 'distributor', '914426538820',
   'https://instagram.com/chenniautoco.global', 'https://linkedin.com/company/chenniautoco',
   'Established automotive supplier with capacity to fulfill bulk orders — verified exporter'),
  ('Jaipur Handicrafts Exports', 'Consumer Goods', 'India', 'Jaipur', '50-250', '$5M - $10M', 'https://jaipurhandicraftsexports.in', 'supplier',
   'Exporter of brassware, blue pottery, textiles and handmade home décor, wholesaling to retail chains and import houses worldwide.',
   'Vikram Singh Rathore', 'Managing Partner', 'vikram@jaipurhandicraftsexports.in', '+91 141 233 7755', false, 84,
   'Plot 9, Handicraft Nagar, Sanganer, Jaipur, India', 'wholesaler', '911412337755',
   'https://instagram.com/jaipurhandicraftsexports.global', 'https://linkedin.com/company/jaipurhandicraftsexports',
   'Established consumer goods supplier with capacity to fulfill bulk orders'),
  ('Ludhiana Machinery Works', 'Manufacturing', 'India', 'Ludhiana', '250-500', '$10M - $50M', 'https://ludhianamachineryworks.in', 'both',
   'Trader and manufacturer of industrial machinery, CNC tooling and spare parts, importing equipment for Indian factories and exporting agricultural implements.',
   'Harpreet Singh', 'Trading Manager', 'harpreet@ludhianamachineryworks.in', '+91 161 253 4412', false, 83,
   'B-XXII 2201, Focal Point, Ludhiana, India', 'distributor', '911612534412',
   'https://instagram.com/ludhianamachineryworks.global', 'https://linkedin.com/company/ludhianamachineryworks',
   'Handles both buying and supplying in manufacturing — active two-way trader')
) AS v(name, industry, country, city, employees, revenue, website, buyer_type, description, contact_name, contact_role, contact_email, phone, verified, match_score, address, business_type, whatsapp, instagram, linkedin, match_reason)
WHERE NOT EXISTS (SELECT 1 FROM companies c WHERE c.name = v.name);
/*
# Allow "replied" status on saved leads

1. Plain-English explanation
The new "Saved Buyers" tab uses three quick status tags: New, Contacted,
and Replied. The database previously restricted saved-lead statuses to
New / Contacted / Qualified / Proposal / Won / Lost, so saving a lead
with "replied" would have been rejected. This migration widens the
allowed statuses to include "replied".

2. Modified Tables
- `saved_leads` — the status check constraint now also accepts 'replied'.
  Existing rows are unaffected (none of them use 'replied' yet).

3. Security
- No policy or grant changes.

4. Notes
- The constraint is dropped and re-added in one statement pair; safe to
  re-run because the DROP uses IF EXISTS.
*/

ALTER TABLE saved_leads DROP CONSTRAINT IF EXISTS saved_leads_status_check;
ALTER TABLE saved_leads ADD CONSTRAINT saved_leads_status_check
CHECK (status IN ('new', 'contacted', 'qualified', 'proposal', 'won', 'lost', 'replied'));
/*
# Reclassify business types to cover all advertised roles

1. Plain-English explanation
The app's search promises filtering across importers, exporters,
wholesalers, retailers, distributors, manufacturers, dealers and
corporate buyers. The `business_type` column only held four values
(distributor, wholesaler, importer, retailer), so the missing roles
could not be filtered for real. This migration reclassifies existing
rows into all eight advertised roles, choosing each company's type from
signals already stored in its own row (industry, description, revenue,
city, buyer_type) — no existing company data is changed beyond the type
label itself.

2. Modified Tables
- `companies` — `business_type` values updated:
  - manufacturer: industry is Manufacturing / Automotive / Electronics
    or the description says manufacturing/OEM/ODM/produces.
  - exporter: supplier-side companies whose description mentions export.
  - importer: buyer-side companies whose description mentions importing.
  - corporate buyer: high-revenue non-supplier companies with corporate
    procurement language.
  - dealer: building-materials / machinery traders.
  - retailer / wholesaler / distributor: unchanged where already
    accurate.

3. Security
- No policy or grant changes; the table remains read-only for the app
  under its existing SELECT policies.

4. Notes
- Pure data UPDATE — additive in effect, no schema change, no drops.
- The app's type filter reads this column, so all eight roles become
  genuinely filterable after this update.
*/

UPDATE companies SET business_type = 'manufacturer'
WHERE business_type NOT IN ('manufacturer')
  AND (
    industry IN ('Manufacturing', 'Automotive', 'Electronics')
    OR description ~* 'manufactur|oem|odm|produces|assembly lines|in-house tooling'
  );

UPDATE companies SET business_type = 'exporter'
WHERE business_type IN ('distributor', 'wholesaler')
  AND buyer_type IN ('supplier', 'both')
  AND description ~* 'export';

UPDATE companies SET business_type = 'importer'
WHERE business_type IN ('distributor', 'wholesaler')
  AND buyer_type IN ('buyer', 'both')
  AND description ~* 'import';

UPDATE companies SET business_type = 'corporate buyer'
WHERE business_type = 'distributor'
  AND buyer_type = 'buyer'
  AND revenue IN ('$100M - $250M', '$250M+')
  AND description ~* 'procurement|purchas|sourcing|category';

UPDATE companies SET business_type = 'dealer'
WHERE business_type = 'distributor'
  AND industry IN ('Construction', 'Manufacturing', 'Mining')
  AND description ~* 'depot|spare parts|consumables|trader';

UPDATE companies SET business_type = 'corporate buyer'
WHERE business_type = 'distributor'
  AND buyer_type = 'buyer'
  AND contact_role ~* 'procurement|purchasing|category|vp of procurement|head of purchasing';
/*
# Create app_settings and live_leads tables for Live search mode

1. Plain-English explanation
The app gains a [Demo | Live] toggle. Demo mode shows the seeded sample
directory; Live mode fetches real business listings from web-search
providers (Serper, Tavily, Firecrawl, Apify) or free keyless sources
(DuckDuckGo, SearXNG) plus OpenStreetMap for exact locations.
- `app_settings` stores the user's provider choice and mode in the
  database. API keys are NOT stored in the database; they go to the
  Supabase Edge Function secret store via the frontend (see below) so
  they never sit in a browsable table.
- `live_leads` stores real businesses fetched from the web (name, type,
  address, phone/email, website, and exact lat/lon for map pins), kept
  fully separate from the demo `companies` table so demo and live data
  are never mixed.

2. New Tables
- `app_settings`
  - `id` (text, primary key, always 'default')
  - `mode` (text: 'demo' or 'live')
  - `search_provider` (text: serper | tavily | firecrawl | apify | duckduckgo | searxng)
  - `maps_provider` (text: nominatim | overpass)
  - `updated_at` (timestamp)
- `live_leads`
  - `id` (uuid, primary key)
  - `source` (text: which provider returned it)
  - `query` (text: the search that found it)
  - `name`, `business_type`, `industry`, `address`, `city`, `country`
  - `contact_name`, `contact_role`, `contact_email`, `phone`, `whatsapp`
  - `website`, `lat`, `lon` (double precision, exact OSM location)
  - `description`, `match_reason`
  - `match_score` (integer)
  - `created_at`

3. Security
- RLS enabled on both tables.
- Single-tenant app with no sign-in: policies target `anon,
  authenticated`; app_settings is a single shared row (USING (true) is
  intentional and documented here); live_leads is user-authored data in
  a no-auth app, same model as saved_leads.
- Explicit grants for the Data API; `service_role` grant for the edge
  function that writes fetched leads.

4. Notes
- app_settings row is created on first read by the app (upsert), so no
  seed insert is needed here.
*/

CREATE TABLE IF NOT EXISTS app_settings (
  id text PRIMARY KEY DEFAULT 'default' CHECK (id = 'default'),
  mode text NOT NULL DEFAULT 'demo' CHECK (mode IN ('demo', 'live')),
  search_provider text NOT NULL DEFAULT 'duckduckgo'
    CHECK (search_provider IN ('serper', 'tavily', 'firecrawl', 'apify', 'duckduckgo', 'searxng')),
  maps_provider text NOT NULL DEFAULT 'nominatim' CHECK (maps_provider IN ('nominatim', 'overpass')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS live_leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL DEFAULT '',
  query text NOT NULL DEFAULT '',
  name text NOT NULL,
  business_type text NOT NULL DEFAULT '',
  industry text NOT NULL DEFAULT '',
  address text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  country text NOT NULL DEFAULT '',
  contact_name text NOT NULL DEFAULT '',
  contact_role text NOT NULL DEFAULT '',
  contact_email text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  whatsapp text NOT NULL DEFAULT '',
  website text NOT NULL DEFAULT '',
  lat double precision,
  lon double precision,
  description text NOT NULL DEFAULT '',
  match_reason text NOT NULL DEFAULT '',
  match_score integer NOT NULL DEFAULT 75,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_live_leads_query ON live_leads(query);

ALTER TABLE app_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE live_leads ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON app_settings TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON live_leads TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON live_leads TO service_role;

DROP POLICY IF EXISTS "Shared app settings" ON app_settings;
CREATE POLICY "Shared app settings" ON app_settings
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can update app settings" ON app_settings;
CREATE POLICY "Anyone can update app settings" ON app_settings
FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can insert app settings" ON app_settings;
CREATE POLICY "Anyone can insert app settings" ON app_settings
FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Live leads are readable" ON live_leads;
CREATE POLICY "Live leads are readable" ON live_leads
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can add live leads" ON live_leads;
CREATE POLICY "Anyone can add live leads" ON live_leads
FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can update live leads" ON live_leads;
CREATE POLICY "Anyone can update live leads" ON live_leads
FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can remove live leads" ON live_leads;
CREATE POLICY "Anyone can remove live leads" ON live_leads
FOR DELETE TO anon, authenticated USING (true);
/*
# Allow purging demo companies

1. Plain-English explanation
Settings includes a "Purge / Disable Demo Data" action for production
use, which permanently removes the seeded demo companies from the
`companies` table. The table was previously read-only (SELECT grant and
policy only), so the purge would always fail. This migration adds an
explicit DELETE grant and policy.

2. Modified Tables
- `companies` — DELETE now permitted for `anon` and `authenticated`.
  No schema or data changes; rows are only removed when the user
  explicitly confirms the purge in Settings. Saved leads that reference
  demo companies cascade-delete (documented in the confirm dialog).

3. Security
- Adds the only write privilege this table supports; the table remains
  intentionally shared/public in this single-tenant, no-auth app.

4. Notes
- Idempotent: drop-then-recreate policy pattern.
*/

GRANT DELETE ON companies TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone can purge demo companies" ON companies;
CREATE POLICY "Anyone can purge demo companies" ON companies
FOR DELETE TO anon, authenticated USING (true);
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
/*
# Create lead_signals and email_tracking tables for the Jasoos signals agent

1. Plain-English explanation
Agent 1 ("Jasoos") watches saved leads for public business signals:
funding news, hiring/job-change signals, website or address changes,
public social links, and general business activity alerts. It also
tracks whether outreach emails are opened and links clicked (via a
1x1 pixel and redirect links served by an edge function, compatible
with Resend webhooks on the free tier).

- `lead_signals` stores one row per detected signal for a saved lead:
  what kind of signal, a short headline/summary, where it came from,
  a severity (info/watch/alert) and whether the user has read it.
- `email_tracking` stores one row per tracked outreach email: the lead
  it was sent to, its subject, and — filled in automatically by the
  tracking endpoints — when the email was first opened and when links
  were first clicked. Works with any mail client since tracking uses
  plain HTTPS pixel/redirect URLs, and accepts Resend webhook POSTs.

2. New Tables
- `lead_signals`
  - `id` (uuid, primary key)
  - `lead_id` (text, not null) — the vault lead id this signal belongs to
  - `company_name` (text, not null, default '') — display fallback
  - `kind` (text: funding | hiring | website_change | address_change |
    social | activity | email_open | email_click)
  - `severity` (text: info | watch | alert, default 'info')
  - `title` (text, not null) — short headline of the signal
  - `detail` (text, not null, default '') — one-line summary
  - `source` (text, not null, default '') — provider/site name
  - `url` (text, not null, default '') — link to the source
  - `is_read` (boolean, default false)
  - `created_at` (timestamp)
- `email_tracking`
  - `id` (uuid, primary key)
  - `lead_id` (text, not null, default '')
  - `company_name` (text, not null, default '')
  - `recipient` (text, not null, default '')
  - `subject` (text, not null, default '')
  - `opened_at` (timestamp, nullable) — first open (pixel fetch)
  - `open_count` (integer, default 0)
  - `clicked_at` (timestamp, nullable) — first link click
  - `click_count` (integer, default 0)
  - `created_at`, `last_event_at` (timestamps)

3. Security
- RLS enabled on both tables.
- Single-tenant, no sign-in app: policies target `anon, authenticated`
  (documented intentional shared access, same model as live_leads).
- Explicit grants for the Data API; service_role grant for the edge
  functions that write tracking events (pixel/redirect/webhook run
  unauthenticated and upsert rows server-side).

4. Notes
- lead_id references the browser-vault lead id (not a FK) because
  saved leads live client-side in IndexedDB.
- Indexes on (lead_id) and (created_at) for fast listing.
*/

CREATE TABLE IF NOT EXISTS lead_signals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id text NOT NULL,
  company_name text NOT NULL DEFAULT '',
  kind text NOT NULL DEFAULT 'activity'
    CHECK (kind IN ('funding','hiring','website_change','address_change','social','activity','email_open','email_click')),
  severity text NOT NULL DEFAULT 'info' CHECK (severity IN ('info','watch','alert')),
  title text NOT NULL,
  detail text NOT NULL DEFAULT '',
  source text NOT NULL DEFAULT '',
  url text NOT NULL DEFAULT '',
  is_read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_lead_signals_lead ON lead_signals(lead_id);
CREATE INDEX IF NOT EXISTS idx_lead_signals_created ON lead_signals(created_at);

CREATE TABLE IF NOT EXISTS email_tracking (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id text NOT NULL DEFAULT '',
  company_name text NOT NULL DEFAULT '',
  recipient text NOT NULL DEFAULT '',
  subject text NOT NULL DEFAULT '',
  opened_at timestamptz,
  open_count integer NOT NULL DEFAULT 0,
  clicked_at timestamptz,
  click_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_event_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_email_tracking_created ON email_tracking(created_at);

ALTER TABLE lead_signals ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_tracking ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON lead_signals TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON email_tracking TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON lead_signals TO service_role;
GRANT SELECT, INSERT, UPDATE ON email_tracking TO service_role;

DROP POLICY IF EXISTS "Signals are readable" ON lead_signals;
CREATE POLICY "Signals are readable" ON lead_signals
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can add signals" ON lead_signals;
CREATE POLICY "Anyone can add signals" ON lead_signals
FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can update signals" ON lead_signals;
CREATE POLICY "Anyone can update signals" ON lead_signals
FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can remove signals" ON lead_signals;
CREATE POLICY "Anyone can remove signals" ON lead_signals
FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Tracking is readable" ON email_tracking;
CREATE POLICY "Tracking is readable" ON email_tracking
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can add tracking" ON email_tracking;
CREATE POLICY "Anyone can add tracking" ON email_tracking
FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can update tracking" ON email_tracking;
CREATE POLICY "Anyone can update tracking" ON email_tracking
FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
/*
# Create competitor_snapshots table for the Competitor Agent

1. Plain-English explanation
Agent 3 ("Competitor Agent") analyzes public competitor pages and
engagement signals for a saved lead's market: it discovers competitor
companies via web search, scrapes public homepages/social pages with
Firecrawl or Apify (when keys are provided) and reads public snippets
from keyless DuckDuckGo/SearXNG otherwise. Each scan is stored as one
snapshot row so the user can revisit past analyses.

- `competitor_snapshots` stores one row per scan: the saved lead it
  belongs to, the search query used, and the full competitor list
  (name, domain, description, engagement signals, recent posts) as a
  JSON document.

2. New Tables
- `competitor_snapshots`
  - `id` (uuid, primary key)
  - `lead_id` (text, not null) — browser-vault lead id (no FK; leads
    live client-side in IndexedDB)
  - `company_name` (text, not null, default '') — lead's company label
  - `query` (text, not null, default '') — the scan query
  - `results` (jsonb, not null) — array of competitor objects
  - `created_at` (timestamp)

3. Security
- RLS enabled; single-tenant no-sign-in app so policies target
  `anon, authenticated` (intentional shared access, documented).
- Explicit grants for the Data API; service_role grant for the edge
  function if it writes snapshots server-side.

4. Notes
- Public data only: the agent never logs into any platform.
*/

CREATE TABLE IF NOT EXISTS competitor_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id text NOT NULL,
  company_name text NOT NULL DEFAULT '',
  query text NOT NULL DEFAULT '',
  results jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_competitor_snapshots_lead ON competitor_snapshots(lead_id);

ALTER TABLE competitor_snapshots ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON competitor_snapshots TO anon, authenticated;
GRANT SELECT, INSERT ON competitor_snapshots TO service_role;

DROP POLICY IF EXISTS "Snapshots are readable" ON competitor_snapshots;
CREATE POLICY "Snapshots are readable" ON competitor_snapshots
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can add snapshots" ON competitor_snapshots;
CREATE POLICY "Anyone can add snapshots" ON competitor_snapshots
FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can remove snapshots" ON competitor_snapshots;
CREATE POLICY "Anyone can remove snapshots" ON competitor_snapshots
FOR DELETE TO anon, authenticated USING (true);
/*
# Create contact_enrichment table for the Contact Agent

1. Plain-English explanation
Agent 4 ("Contact Agent") runs a waterfall lookup to enrich saved leads
with contact details: it scrapes the company's public website with
Firecrawl (when a key is saved), falls back to web search (keyless
DuckDuckGo/SearXNG), pulls OSM metadata for mapped locations, and
verifies email domains with DNS/MX checks. Missing fields stay empty —
the app hides empty action buttons and never invents data. Each field
is labelled Verified (DNS/MX or multi-source confirmed), Unverified
(found once, unconfirmed), or Unavailable (not found anywhere).

- `contact_enrichment` stores one row per enriched lead: all contact
  fields, each with a verification status.

2. New Tables
- `contact_enrichment`
  - `id` (uuid, primary key)
  - `lead_id` (text, not null) — browser-vault lead id (no FK; leads
    live client-side in IndexedDB)
  - `company_name` (text, not null, default '')
  - `website`, `email`, `phone`, `whatsapp`, `linkedin`, `instagram`
    (text, default '') — enriched values, '' = not found
  - `website_status`, `email_status`, `phone_status`,
    `whatsapp_status`, `linkedin_status`, `instagram_status`
    (text: verified | unverified | unavailable)
  - `mx_ok` (boolean, nullable) — DNS/MX check on the email domain
  - `email_domain` (text, default '') — domain the MX check ran on
  - `sources` (jsonb, default '[]') — where each field came from
  - `created_at` (timestamp)

3. Security
- RLS enabled; single-tenant no-sign-in app, policies target
  `anon, authenticated` (intentional shared access, documented).
- Explicit grants for the Data API.

4. Notes
- Fields left '' render as "Unavailable" and hide action buttons;
  the app never fabricates contact data.
*/

CREATE TABLE IF NOT EXISTS contact_enrichment (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id text NOT NULL,
  company_name text NOT NULL DEFAULT '',
  website text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  whatsapp text NOT NULL DEFAULT '',
  linkedin text NOT NULL DEFAULT '',
  instagram text NOT NULL DEFAULT '',
  website_status text NOT NULL DEFAULT 'unavailable' CHECK (website_status IN ('verified','unverified','unavailable')),
  email_status text NOT NULL DEFAULT 'unavailable' CHECK (email_status IN ('verified','unverified','unavailable')),
  phone_status text NOT NULL DEFAULT 'unavailable' CHECK (phone_status IN ('verified','unverified','unavailable')),
  whatsapp_status text NOT NULL DEFAULT 'unavailable' CHECK (whatsapp_status IN ('verified','unverified','unavailable')),
  linkedin_status text NOT NULL DEFAULT 'unavailable' CHECK (linkedin_status IN ('verified','unverified','unavailable')),
  instagram_status text NOT NULL DEFAULT 'unavailable' CHECK (instagram_status IN ('verified','unverified','unavailable')),
  mx_ok boolean,
  email_domain text NOT NULL DEFAULT '',
  sources jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_contact_enrichment_lead ON contact_enrichment(lead_id);

ALTER TABLE contact_enrichment ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON contact_enrichment TO anon, authenticated;

DROP POLICY IF EXISTS "Enrichment is readable" ON contact_enrichment;
CREATE POLICY "Enrichment is readable" ON contact_enrichment
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can add enrichment" ON contact_enrichment;
CREATE POLICY "Anyone can add enrichment" ON contact_enrichment
FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can remove enrichment" ON contact_enrichment;
CREATE POLICY "Anyone can remove enrichment" ON contact_enrichment
FOR DELETE TO anon, authenticated USING (true);
/*
# Create outreach approval queue + unsubscribe registry for the Outreach Agent

1. Plain-English explanation
Agent 6 ("Outreach Agent") adds a human-approval queue between drafted
messages and the outside world. Drafts (email or WhatsApp) are added to
the queue from the pitch editor; nothing is ever sent until a human
clicks Approve. Actions per item: Approve (send via Resend API when a
key is saved, else direct mailto:/wa.me links), Edit, Skip, Schedule
(for later), Cancel. Duplicate outreach is prevented two ways: the app
refuses a second pending/scheduled item for the same lead + channel,
and a partial unique index enforces it in the database. Recipients who
opted out (unsubscribes table) are blocked from both queuing and
sending — server-side check in the send function and in the UI.

- `outreach_queue`: one row per queued message with status
  pending | scheduled | sent | skipped | cancelled, optional
  scheduled_for, sent_at, and the Resend message id after sending.
- `unsubscribes`: recipients who asked not to be contacted again.

2. New Tables
- `outreach_queue`
  - `id` (uuid, primary key), `created_at` (timestamp)
  - `lead_id` (text, not null) — browser-vault lead id (no FK)
  - `company_name` (text, not null, default '')
  - `channel` (text: email | whatsapp)
  - `recipient` (text, default '') — email address or WhatsApp number
  - `subject` (text, default ''), `body` (text, not null, default '')
  - `status` (text: pending | scheduled | sent | skipped | cancelled,
    default pending)
  - `scheduled_for` (timestamp, nullable), `sent_at` (timestamp, nullable)
  - `resend_message_id` (text, default '')
  - `updated_at` (timestamp)
  - partial unique index (lead_id, channel) WHERE status IN
    ('pending','scheduled') — duplicate protection
- `unsubscribes`
  - `email` (text, primary key, lowercased)
  - `company_name` (text, default ''), `created_at` (timestamp)

3. Security
- RLS enabled on both; single-tenant no-sign-in app, policies target
  `anon, authenticated` (intentional shared access, documented).
- Explicit grants for the Data API, plus service_role grants used by
  the send-outreach edge function (service_role bypasses RLS but not
  grants).

4. Notes
- Approval is human-only by design; no background auto-send exists.
  Scheduled items surface as "due" in the queue for one-click release.
*/

CREATE TABLE IF NOT EXISTS outreach_queue (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id text NOT NULL,
  company_name text NOT NULL DEFAULT '',
  channel text NOT NULL CHECK (channel IN ('email','whatsapp')),
  recipient text NOT NULL DEFAULT '',
  subject text NOT NULL DEFAULT '',
  body text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','scheduled','sent','skipped','cancelled')),
  scheduled_for timestamptz,
  sent_at timestamptz,
  resend_message_id text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_outreach_queue_unique_open
  ON outreach_queue(lead_id, channel)
  WHERE status IN ('pending','scheduled');

ALTER TABLE outreach_queue ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON outreach_queue TO anon, authenticated;
GRANT SELECT, INSERT ON outreach_queue TO service_role;

DROP POLICY IF EXISTS "Queue is readable" ON outreach_queue;
CREATE POLICY "Queue is readable" ON outreach_queue
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can add to queue" ON outreach_queue;
CREATE POLICY "Anyone can add to queue" ON outreach_queue
FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can update queue items" ON outreach_queue;
CREATE POLICY "Anyone can update queue items" ON outreach_queue
FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can remove queue items" ON outreach_queue;
CREATE POLICY "Anyone can remove queue items" ON outreach_queue
FOR DELETE TO anon, authenticated USING (true);

CREATE TABLE IF NOT EXISTS unsubscribes (
  email text PRIMARY KEY,
  company_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE unsubscribes ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON unsubscribes TO anon, authenticated;
GRANT SELECT ON unsubscribes TO service_role;

DROP POLICY IF EXISTS "Unsubscribes are readable" ON unsubscribes;
CREATE POLICY "Unsubscribes are readable" ON unsubscribes
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can record an unsubscribe" ON unsubscribes;
CREATE POLICY "Anyone can record an unsubscribe" ON unsubscribes
FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can undo an unsubscribe" ON unsubscribes;
CREATE POLICY "Anyone can undo an unsubscribe" ON unsubscribes
FOR DELETE TO anon, authenticated USING (true);
/*
# Create inbound_replies table for the Reply Agent (Agent 7)

1. Plain-English explanation
Agent 7 ("Reply Agent") processes inbound customer replies. A webhook
(forwarding reply emails, e.g. from Resend inbound or the user's mail
rule) POSTs the sender address and message text to the reply-webhook
edge function. A keyword classifier labels each reply as one of:
interested | catalog_request | pricing_inquiry | stop. The function
then acts automatically:
- interested  → the lead is marked "Hot" (hot flag on the reply row;
  the app shows a Hot badge and sorts these first)
- catalog_request → a catalog follow-up draft is queued for approval
- pricing_inquiry → a pricing draft is queued for approval (never
  invents prices — the draft asks/defers to the user's quotation)
- stop → the sender is added to the unsubscribes (do-not-contact) list
and any open queue items for that lead are cancelled.
Classification is deterministic keyword rules (zero cost). Unknown
text is labeled "other" and only logged.

- `inbound_replies` stores every webhook hit: sender, text, class,
  hot flag, and the action the agent took.

2. New Tables
- `inbound_replies`
  - `id` (uuid, primary key), `created_at` (timestamp)
  - `sender` (text, not null) — reply email address
  - `lead_id` (text, default '') — matched vault lead id, if known
  - `company_name` (text, default '')
  - `subject` (text, default ''), `body` (text, not null, default '')
  - `classification` (text: interested | catalog_request |
    pricing_inquiry | stop | other, default 'other')
  - `is_hot` (boolean, default false) — interested replies
  - `action_taken` (text, default '') — what the agent did

3. Security
- RLS enabled; single-tenant no-sign-in app, policies target
  `anon, authenticated` (intentional shared access, documented) so the
  Replies panel can read the inbox, and the webhook function can
  insert anonymously. Explicit grants for the Data API + service_role
  (the edge function writes with the service key; grants are still
  required because service_role bypasses RLS, not grants).

4. Notes
- Queued drafts created by the agent still require human approval in
  the Outreach tab — the agent never sends anything itself.
- Stop handling writes to `unsubscribes` (existing table) and cancels
  pending/scheduled queue items for the matched lead.
*/

CREATE TABLE IF NOT EXISTS inbound_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sender text NOT NULL,
  lead_id text NOT NULL DEFAULT '',
  company_name text NOT NULL DEFAULT '',
  subject text NOT NULL DEFAULT '',
  body text NOT NULL DEFAULT '',
  classification text NOT NULL DEFAULT 'other' CHECK (classification IN ('interested','catalog_request','pricing_inquiry','stop','other')),
  is_hot boolean NOT NULL DEFAULT false,
  action_taken text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inbound_replies_sender ON inbound_replies(sender);

ALTER TABLE inbound_replies ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON inbound_replies TO anon, authenticated;
GRANT SELECT, INSERT ON inbound_replies TO service_role;

DROP POLICY IF EXISTS "Replies are readable" ON inbound_replies;
CREATE POLICY "Replies are readable" ON inbound_replies
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Webhook can record replies" ON inbound_replies;
CREATE POLICY "Webhook can record replies" ON inbound_replies
FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can remove replies" ON inbound_replies;
CREATE POLICY "Anyone can remove replies" ON inbound_replies
FOR DELETE TO anon, authenticated USING (true);
/*
# Create ai_triage table for the AI Triage layer (NVIDIA Nemotron)

1. Plain-English explanation
An AI triage step classifies a lead in one call: buyer category
(wholesaler / retailer / distributor / other / spam), a match
probability from 0.0 to 1.0 (drives "High Potential" / "Good Match"
UI badges), a routing decision (writer = use the Writer Agent,
heavy = escalate to a bigger model, skip = not worth pursuing), and a
safety gate flag `safe_to_run` that must be true before any
auto-email / WhatsApp / CRM update is allowed to proceed without
extra scrutiny. Everything still requires human approval to actually
send — the gate adds an explicit warning + confirmation step in the
approval queue when safe_to_run is false.

- `ai_triage` stores one triage result per saved lead (latest wins).

2. New Tables
- `ai_triage`
  - `id` (uuid, primary key), `created_at` (timestamp)
  - `lead_id` (text, not null) — browser-vault lead id (no FK)
  - `company_name` (text, default '')
  - `classification` (text: wholesaler | retailer | distributor |
    other | spam, default 'other')
  - `match_probability` (double precision, 0.0–1.0, default 0.5)
  - `route` (text: writer | heavy | skip, default 'writer')
  - `safe_to_run` (boolean, default false)
  - `reason` (text, default '') — short model explanation
  - `model` (text, default '') — model id that produced the result

3. Security
- RLS enabled; single-tenant no-sign-in app, policies target
  `anon, authenticated` (intentional shared access, documented).
- Explicit grants for the Data API + service_role.

4. Notes
- The NVIDIA API key is user-supplied at runtime (browser vault) and
  forwarded per-request to the edge function; never stored in code.
*/

CREATE TABLE IF NOT EXISTS ai_triage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id text NOT NULL,
  company_name text NOT NULL DEFAULT '',
  classification text NOT NULL DEFAULT 'other' CHECK (classification IN ('wholesaler','retailer','distributor','other','spam')),
  match_probability double precision NOT NULL DEFAULT 0.5 CHECK (match_probability >= 0 AND match_probability <= 1),
  route text NOT NULL DEFAULT 'writer' CHECK (route IN ('writer','heavy','skip')),
  safe_to_run boolean NOT NULL DEFAULT false,
  reason text NOT NULL DEFAULT '',
  model text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_ai_triage_lead ON ai_triage(lead_id);

ALTER TABLE ai_triage ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, DELETE ON ai_triage TO anon, authenticated;
GRANT SELECT, INSERT ON ai_triage TO service_role;

DROP POLICY IF EXISTS "Triage is readable" ON ai_triage;
CREATE POLICY "Triage is readable" ON ai_triage
FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can save triage" ON ai_triage;
CREATE POLICY "Anyone can save triage" ON ai_triage
FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can remove triage" ON ai_triage;
CREATE POLICY "Anyone can remove triage" ON ai_triage
FOR DELETE TO anon, authenticated USING (true);
/*
# Create product catalog (single-tenant, no auth)

1. New Tables
- `product_categories` — the seller's own groupings for their catalog (e.g. "Chargers", "LED Lighting").
  - `id` (uuid, primary key)
  - `name` (text, not null, unique) — display name of the category
  - `keywords` (text) — optional comma-separated keywords used when matching a buyer to this category
  - `created_at` (timestamp)
- `products` — the seller's own sellable items, each tied to one category.
  - `id` (uuid, primary key)
  - `category_id` (uuid, references product_categories, on delete cascade)
  - `name` (text, not null) — product name
  - `description` (text) — free-text details shown in outreach drafts
  - `price` (numeric, nullable) — optional selling price
  - `currency` (text, default 'USD')
  - `created_at` (timestamp)

2. Security
- Enable RLS on both tables.
- Grant SELECT, INSERT, UPDATE, DELETE to anon + authenticated (no sign-in in this app; catalog is intentionally shared/single-owner).
- Four separate policies per table, all `TO anon, authenticated` with `USING/WITH CHECK (true)` because this is a single-tenant, no-auth catalog.

3. Notes
- No demo/seed rows: the catalog starts empty on purpose.
- Deleting a category cascades to its products (user asked for add/edit/remove of both).
*/

CREATE TABLE IF NOT EXISTS product_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  keywords text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES product_categories(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  price numeric,
  currency text NOT NULL DEFAULT 'USD',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON product_categories TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON products TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone can view categories" ON product_categories;
CREATE POLICY "Anyone can view categories" ON product_categories
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can add categories" ON product_categories;
CREATE POLICY "Anyone can add categories" ON product_categories
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can edit categories" ON product_categories;
CREATE POLICY "Anyone can edit categories" ON product_categories
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can remove categories" ON product_categories;
CREATE POLICY "Anyone can remove categories" ON product_categories
  FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can view products" ON products;
CREATE POLICY "Anyone can view products" ON products
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can add products" ON products;
CREATE POLICY "Anyone can add products" ON products
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can edit products" ON products;
CREATE POLICY "Anyone can edit products" ON products
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can remove products" ON products;
CREATE POLICY "Anyone can remove products" ON products
  FOR DELETE TO anon, authenticated USING (true);
/*
# Grant service_role read access to the product catalog

1. Purpose
- The `live-search` edge function reads `product_categories` and `products`
  with the service role key to score live buyer results against the user's
  saved catalog. service_role bypasses RLS but NOT table grants, so without
  this grant every catalog read fails with 42501.

2. Changes
- GRANT SELECT on `product_categories` and `products` to `service_role`.
- No changes to anon/authenticated grants; no RLS changes; no data changes.
*/

GRANT SELECT ON product_categories TO service_role;
GRANT SELECT ON products TO service_role;
/*
# Product photos, internal purchase price, and click-tracked product links

1. Modified Tables
- `products`
  - `photo_url` (text, default '') — product photo, either a public URL or a
    small uploaded image stored as a data URL.
  - `purchase_price` (numeric, nullable) — STRICTLY INTERNAL: the seller's own
    cost. It is never included in public product views or outreach emails.

2. New Tables
- `product_link_clicks` — one row per click on a tracked product link
  (/r/<leadId>/<productId>) sent in outreach.
  - `id` (uuid, primary key)
  - `lead_id` (text) — the outreach lead whose email contained the link
  - `product_id` (uuid, references products on delete cascade)
  - `clicked_at` (timestamp)

3. Security
- RLS enabled on `product_link_clicks` with anon/authenticated CRUD policies
  (single-tenant, no sign-in app).
- `service_role` gets INSERT/SELECT on `product_link_clicks` (the redirect
  edge function logs clicks server-side) and SELECT on `products` (already
  granted earlier).
- No changes to existing anon/authenticated grants.

4. Notes
- No destructive operations; columns are added, never dropped.
- The public product view renders name, photo, description, category and
  selling price only — purchase_price is excluded by the view layer itself.
*/

ALTER TABLE products ADD COLUMN IF NOT EXISTS photo_url text NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS purchase_price numeric;

CREATE TABLE IF NOT EXISTS product_link_clicks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lead_id text NOT NULL DEFAULT '',
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  clicked_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE product_link_clicks ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON product_link_clicks TO anon, authenticated;
GRANT SELECT, INSERT ON product_link_clicks TO service_role;

DROP POLICY IF EXISTS "Anyone can view product clicks" ON product_link_clicks;
CREATE POLICY "Anyone can view product clicks" ON product_link_clicks
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can log product clicks" ON product_link_clicks;
CREATE POLICY "Anyone can log product clicks" ON product_link_clicks
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can edit product clicks" ON product_link_clicks;
CREATE POLICY "Anyone can edit product clicks" ON product_link_clicks
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can remove product clicks" ON product_link_clicks;
CREATE POLICY "Anyone can remove product clicks" ON product_link_clicks
  FOR DELETE TO anon, authenticated USING (true);
/*
# Product SKU, pricing tiers, inventory, and publish status

1. Modified Tables
- `products`
  - `sku` (text, default '') — optional product SKU / ID shown only to the seller.
  - `mrp` (numeric, nullable) — optional maximum retail price in ₹.
  - `wholesale_price` (numeric, nullable) — price for B2B / bulk buyers in ₹.
  - `stock_quantity` (integer, default 0) — units in stock.
  - `moq` (integer, default 1) — minimum order quantity.
  - `status` (text, default 'published') — 'published' or 'draft'. Only
    published products are used in outreach email drafts.

2. Security
- No new tables, no policy changes. The new columns are covered by the
  existing table-level grants and RLS policies on `products`.

3. Notes
- Columns are only added (IF NOT EXISTS); nothing is dropped or renamed.
- `purchase_price` remains strictly internal and is never exposed publicly.
- Existing products default to status 'published', so drafts already in use
  keep appearing in outreach.
*/

ALTER TABLE products ADD COLUMN IF NOT EXISTS sku text NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS mrp numeric;
ALTER TABLE products ADD COLUMN IF NOT EXISTS wholesale_price numeric;
ALTER TABLE products ADD COLUMN IF NOT EXISTS stock_quantity integer NOT NULL DEFAULT 0;
ALTER TABLE products ADD COLUMN IF NOT EXISTS moq integer NOT NULL DEFAULT 1;
ALTER TABLE products ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'published'
  CHECK (status IN ('published', 'draft'));
/*
# Split MOQ into Retail MOQ (default 1) and Wholesale MOQ (optional)

1. Modified Tables
- `products`
  - `retail_moq` (integer, NOT NULL, default 1) — minimum order quantity for
    B2C / single-piece buyers. Editable, but always at least 1. It is a
    MINIMUM order quantity, never a maximum cap.
  - `wholesale_moq` (integer, nullable) — minimum order quantity for B2B /
    bulk buyers. Optional, manually set per product; NULL means "not set"
    (no hardcoded default). Also a minimum, never a maximum cap.
  - Backfill: `retail_moq` is initialized from the previous `moq` column for
    existing products that had a value above the default.

2. Security
- No new tables, no policy changes. New columns are covered by the existing
  table-level grants and RLS policies on `products`.

3. Notes
- Columns are only added (IF NOT EXISTS); nothing is dropped or renamed.
- The old `moq` column stays in place untouched (its values are preserved);
  the app stops reading and writing it from this change onward.
*/

ALTER TABLE products ADD COLUMN IF NOT EXISTS retail_moq integer NOT NULL DEFAULT 1
  CHECK (retail_moq >= 1);
ALTER TABLE products ADD COLUMN IF NOT EXISTS wholesale_moq integer
  CHECK (wholesale_moq IS NULL OR wholesale_moq >= 1);

UPDATE products SET retail_moq = moq WHERE moq > 1 AND retail_moq = 1;
/*
# Order Estimates: buyer-submitted orders with PDF records

1. New Tables
- `order_estimates` — one row per "Submit Order Estimate" from the buyer link.
  - `id` (uuid, primary key) — also used in the public PDF download URL.
  - `product_id` (uuid, references products, on delete cascade)
  - `lead_id` (text, default '') — optional pipeline lead link.
  - `buyer_name` (text, not null) — full name / company name.
  - `contact_person`, `phone`, `email` (text) — buyer contact details.
  - `address1`, `address2`, `city`, `state`, `postal_code` (text) — full address.
  - `gstin` (text, default '') — optional GSTIN / tax id.
  - `tier` (text, default 'single') — 'single' or 'bulk' pricing tier chosen.
  - `quantity` (integer, default 1) — pieces ordered.
  - `unit_price` (numeric, nullable) — ₹ unit price from the product record.
  - `line_total` (numeric, nullable) — ₹ unit price × quantity.
  - `reference` (text) — human-readable estimate reference number.
  - `status` (text, default 'submitted') — 'submitted' | 'received' | 'reviewed'.
  - `created_at` (timestamp)

2. Security
- RLS enabled with anon + authenticated SELECT/INSERT/UPDATE (single-tenant,
  no sign-in app). No DELETE exposed.
- `service_role` gets SELECT/INSERT/UPDATE (the order-estimate edge function
  writes buyer submissions server-side).

3. Notes
- No country field, no "set as default address", no payment fields —
  payment is manual (WhatsApp/email) and never automated.
- PDFs are generated on the fly from the row; no external services.
*/

CREATE TABLE IF NOT EXISTS order_estimates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  lead_id text NOT NULL DEFAULT '',
  buyer_name text NOT NULL,
  contact_person text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  email text NOT NULL DEFAULT '',
  address1 text NOT NULL DEFAULT '',
  address2 text NOT NULL DEFAULT '',
  city text NOT NULL DEFAULT '',
  state text NOT NULL DEFAULT '',
  postal_code text NOT NULL DEFAULT '',
  gstin text NOT NULL DEFAULT '',
  tier text NOT NULL DEFAULT 'single' CHECK (tier IN ('single', 'bulk')),
  quantity integer NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  unit_price numeric,
  line_total numeric,
  reference text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'received', 'reviewed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE order_estimates ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE ON order_estimates TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE ON order_estimates TO service_role;

DROP POLICY IF EXISTS "Anyone can view estimates" ON order_estimates;
CREATE POLICY "Anyone can view estimates" ON order_estimates
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can submit estimates" ON order_estimates;
CREATE POLICY "Anyone can submit estimates" ON order_estimates
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can update estimates" ON order_estimates;
CREATE POLICY "Anyone can update estimates" ON order_estimates
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);
