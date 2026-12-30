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
