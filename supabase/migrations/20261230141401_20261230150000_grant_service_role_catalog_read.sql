/*
# Grant service_role read access to the product catalog

1. Purpose
- The `live-search` edge function reads `product_categories` and `products`
  with the service role key to score live buyer results against the user's
  saved catalog. service_role bypasses RLS but NOT table grants, so without
  this grant every catalog read fails with 42501.

2. Changes
- GRANT SELECT on `product_categories` and `products` to `service_role`.
- No changes to anon/authenticated grants; no RLS changes; no data changes.
*/

GRANT SELECT ON product_categories TO service_role;
GRANT SELECT ON products TO service_role;
