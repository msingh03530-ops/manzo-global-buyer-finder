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
