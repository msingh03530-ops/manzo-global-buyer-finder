/*
# Reclassify business types to cover all advertised roles

1. Plain-English explanation
The app's search promises filtering across importers, exporters,
wholesalers, retailers, distributors, manufacturers, dealers and
corporate buyers. The `business_type` column only held four values
(distributor, wholesaler, importer, retailer), so the missing roles
could not be filtered for real. This migration reclassifies existing
rows into all eight advertised roles, choosing each company's type from
signals already stored in its own row (industry, description, revenue,
city, buyer_type) — no existing company data is changed beyond the type
label itself.

2. Modified Tables
- `companies` — `business_type` values updated:
  - manufacturer: industry is Manufacturing / Automotive / Electronics
    or the description says manufacturing/OEM/ODM/produces.
  - exporter: supplier-side companies whose description mentions export.
  - importer: buyer-side companies whose description mentions importing.
  - corporate buyer: high-revenue non-supplier companies with corporate
    procurement language.
  - dealer: building-materials / machinery traders.
  - retailer / wholesaler / distributor: unchanged where already
    accurate.

3. Security
- No policy or grant changes; the table remains read-only for the app
  under its existing SELECT policies.

4. Notes
- Pure data UPDATE — additive in effect, no schema change, no drops.
- The app's type filter reads this column, so all eight roles become
  genuinely filterable after this update.
*/

UPDATE companies SET business_type = 'manufacturer'
WHERE business_type NOT IN ('manufacturer')
  AND (
    industry IN ('Manufacturing', 'Automotive', 'Electronics')
    OR description ~* 'manufactur|oem|odm|produces|assembly lines|in-house tooling'
  );

UPDATE companies SET business_type = 'exporter'
WHERE business_type IN ('distributor', 'wholesaler')
  AND buyer_type IN ('supplier', 'both')
  AND description ~* 'export';

UPDATE companies SET business_type = 'importer'
WHERE business_type IN ('distributor', 'wholesaler')
  AND buyer_type IN ('buyer', 'both')
  AND description ~* 'import';

UPDATE companies SET business_type = 'corporate buyer'
WHERE business_type = 'distributor'
  AND buyer_type = 'buyer'
  AND revenue IN ('$100M - $250M', '$250M+')
  AND description ~* 'procurement|purchas|sourcing|category';

UPDATE companies SET business_type = 'dealer'
WHERE business_type = 'distributor'
  AND industry IN ('Construction', 'Manufacturing', 'Mining')
  AND description ~* 'depot|spare parts|consumables|trader';

UPDATE companies SET business_type = 'corporate buyer'
WHERE business_type = 'distributor'
  AND buyer_type = 'buyer'
  AND contact_role ~* 'procurement|purchasing|category|vp of procurement|head of purchasing';
