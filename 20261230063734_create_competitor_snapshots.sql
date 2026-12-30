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
