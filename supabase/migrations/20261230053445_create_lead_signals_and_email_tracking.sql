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
