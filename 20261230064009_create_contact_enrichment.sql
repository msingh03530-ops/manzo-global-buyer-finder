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
