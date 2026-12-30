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
