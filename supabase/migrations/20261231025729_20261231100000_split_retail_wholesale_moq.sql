/*
# Split MOQ into Retail MOQ (default 1) and Wholesale MOQ (optional)

1. Modified Tables
- `products`
  - `retail_moq` (integer, NOT NULL, default 1) — minimum order quantity for
    B2C / single-piece buyers. Editable, but always at least 1. It is a
    MINIMUM order quantity, never a maximum cap.
  - `wholesale_moq` (integer, nullable) — minimum order quantity for B2B /
    bulk buyers. Optional, manually set per product; NULL means "not set"
    (no hardcoded default). Also a minimum, never a maximum cap.
  - Backfill: `retail_moq` is initialized from the previous `moq` column for
    existing products that had a value above the default.

2. Security
- No new tables, no policy changes. New columns are covered by the existing
  table-level grants and RLS policies on `products`.

3. Notes
- Columns are only added (IF NOT EXISTS); nothing is dropped or renamed.
- The old `moq` column stays in place untouched (its values are preserved);
  the app stops reading and writing it from this change onward.
*/

ALTER TABLE products ADD COLUMN IF NOT EXISTS retail_moq integer NOT NULL DEFAULT 1
  CHECK (retail_moq >= 1);
ALTER TABLE products ADD COLUMN IF NOT EXISTS wholesale_moq integer
  CHECK (wholesale_moq IS NULL OR wholesale_moq >= 1);

UPDATE products SET retail_moq = moq WHERE moq > 1 AND retail_moq = 1;
