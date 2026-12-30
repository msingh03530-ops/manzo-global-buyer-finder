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
