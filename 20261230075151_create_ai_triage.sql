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
