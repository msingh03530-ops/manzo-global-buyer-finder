/*
# Product SKU, pricing tiers, inventory, and publish status

1. Modified Tables
- `products`
  - `sku` (text, default '') — optional product SKU / ID shown only to the seller.
  - `mrp` (numeric, nullable) — optional maximum retail price in ₹.
  - `wholesale_price` (numeric, nullable) — price for B2B / bulk buyers in ₹.
  - `stock_quantity` (integer, default 0) — units in stock.
  - `moq` (integer, default 1) — minimum order quantity.
  - `status` (text, default 'published') — 'published' or 'draft'. Only
    published products are used in outreach email drafts.

2. Security
- No new tables, no policy changes. The new columns are covered by the
  existing table-level grants and RLS policies on `products`.

3. Notes
- Columns are only added (IF NOT EXISTS); nothing is dropped or renamed.
- `purchase_price` remains strictly internal and is never exposed publicly.
- Existing products default to status 'published', so drafts already in use
  keep appearing in outreach.
*/

ALTER TABLE products ADD COLUMN IF NOT EXISTS sku text NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN IF NOT EXISTS mrp numeric;
ALTER TABLE products ADD COLUMN IF NOT EXISTS wholesale_price numeric;
ALTER TABLE products ADD COLUMN IF NOT EXISTS stock_quantity integer NOT NULL DEFAULT 0;
ALTER TABLE products ADD COLUMN IF NOT EXISTS moq integer NOT NULL DEFAULT 1;
ALTER TABLE products ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'published'
  CHECK (status IN ('published', 'draft'));
