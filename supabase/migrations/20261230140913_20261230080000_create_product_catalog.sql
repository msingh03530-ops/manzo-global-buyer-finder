/*
# Create product catalog (single-tenant, no auth)

1. New Tables
- `product_categories` — the seller's own groupings for their catalog (e.g. "Chargers", "LED Lighting").
  - `id` (uuid, primary key)
  - `name` (text, not null, unique) — display name of the category
  - `keywords` (text) — optional comma-separated keywords used when matching a buyer to this category
  - `created_at` (timestamp)
- `products` — the seller's own sellable items, each tied to one category.
  - `id` (uuid, primary key)
  - `category_id` (uuid, references product_categories, on delete cascade)
  - `name` (text, not null) — product name
  - `description` (text) — free-text details shown in outreach drafts
  - `price` (numeric, nullable) — optional selling price
  - `currency` (text, default 'USD')
  - `created_at` (timestamp)

2. Security
- Enable RLS on both tables.
- Grant SELECT, INSERT, UPDATE, DELETE to anon + authenticated (no sign-in in this app; catalog is intentionally shared/single-owner).
- Four separate policies per table, all `TO anon, authenticated` with `USING/WITH CHECK (true)` because this is a single-tenant, no-auth catalog.

3. Notes
- No demo/seed rows: the catalog starts empty on purpose.
- Deleting a category cascades to its products (user asked for add/edit/remove of both).
*/

CREATE TABLE IF NOT EXISTS product_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  keywords text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id uuid NOT NULL REFERENCES product_categories(id) ON DELETE CASCADE,
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  price numeric,
  currency text NOT NULL DEFAULT 'USD',
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE product_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON product_categories TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON products TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone can view categories" ON product_categories;
CREATE POLICY "Anyone can view categories" ON product_categories
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can add categories" ON product_categories;
CREATE POLICY "Anyone can add categories" ON product_categories
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can edit categories" ON product_categories;
CREATE POLICY "Anyone can edit categories" ON product_categories
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can remove categories" ON product_categories;
CREATE POLICY "Anyone can remove categories" ON product_categories
  FOR DELETE TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can view products" ON products;
CREATE POLICY "Anyone can view products" ON products
  FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "Anyone can add products" ON products;
CREATE POLICY "Anyone can add products" ON products
  FOR INSERT TO anon, authenticated WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can edit products" ON products;
CREATE POLICY "Anyone can edit products" ON products
  FOR UPDATE TO anon, authenticated USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "Anyone can remove products" ON products;
CREATE POLICY "Anyone can remove products" ON products
  FOR DELETE TO anon, authenticated USING (true);
