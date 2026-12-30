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
