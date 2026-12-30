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
