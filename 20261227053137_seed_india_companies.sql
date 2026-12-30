/*
# Seed India-based companies for regional lead discovery

1. Plain-English explanation
The search form now treats "Target Country / City" as optional: when left
blank, the app shows a mixed set of leads from India and international
markets, with quick filter tabs (All / India / International). The current
directory contains no India-based companies, so the India tab would
always be empty. This migration adds six realistic India-based B2B
companies so the mixed/global behavior works end to end.

2. Modified Tables
- `companies` — six new rows (India, across food, textiles, healthcare,
  automotive, consumer goods, and manufacturing). Each row is only
  inserted if no company with the same name already exists, so re-running
  the migration never duplicates data. Existing 30 rows are untouched.

3. Security
- No policy or grant changes: new rows are covered by the existing
  read-only policies on `companies`.

4. Notes
- Rows include the newer contact fields (address, business_type,
  whatsapp, instagram, linkedin, match_reason) so they render exactly
  like the existing records.
- buyer_type uses the column's allowed values (buyer / supplier / both);
  the retail-facing business_type column carries the finer role.
*/

INSERT INTO companies (name, industry, country, city, employees, revenue, website, buyer_type, description, contact_name, contact_role, contact_email, phone, verified, match_score, address, business_type, whatsapp, instagram, linkedin, match_reason)
SELECT v.name, v.industry, v.country, v.city, v.employees, v.revenue, v.website, v.buyer_type, v.description, v.contact_name, v.contact_role, v.contact_email, v.phone, v.verified, v.match_score, v.address, v.business_type, v.whatsapp, v.instagram, v.linkedin, v.match_reason
FROM (VALUES
  ('Mumbai Spice Merchants Pvt Ltd', 'Food & Beverage', 'India', 'Mumbai', '50-250', '$10M - $50M', 'https://mumbaispicemerchants.in', 'both',
   'Bulk wholesaler and exporter of whole spices, masala blends and food-grade powders, supplying packing houses and importers across the Middle East and Europe.',
   'Rajesh Iyer', 'Head of Exports', 'rajesh@mumbaispicemerchants.in', '+91 22 2344 7781', true, 92,
   'Plot 42, APMC Market, Vashi, Mumbai, India', 'wholesaler', '912223447781',
   'https://instagram.com/mumbaispicemerchants.global', 'https://linkedin.com/company/mumbaispicemerchants',
   'Mumbai-based wholesaler and exporter sourcing food & beverage products — verified active trader'),
  ('Delhi Textile House', 'Textiles', 'India', 'New Delhi', '250-500', '$25M - $50M', 'https://delhitexilehouse.in', 'supplier',
   'Manufacturer and wholesaler of cotton yarn, ready-made garments and home furnishings, distributing to retailers and export houses across North India.',
   'Anjali Sharma', 'Export Sales Manager', 'anjali@delhitexilehouse.in', '+91 11 4372 5590', true, 89,
   'Unit 12, Textile Market, Karol Bagh, New Delhi, India', 'wholesaler', '911143725590',
   'https://instagram.com/delhitexilehouse.global', 'https://linkedin.com/company/delhitexilehouse',
   'Established textiles supplier with capacity to fulfill bulk orders — verified exporter'),
  ('Ahmedabad Pharma Traders', 'Healthcare', 'India', 'Ahmedabad', '50-250', '$10M - $50M', 'https://ahmedabadpharmatraders.in', 'buyer',
   'Importer and distributor of pharmaceutical APIs, excipients and medical consumables serving formulation plants and hospitals across Gujarat.',
   'Nikhil Patel', 'Procurement Head', 'nikhil@ahmedabadpharmatraders.in', '+91 79 4032 6614', true, 90,
   'Shop 7, Pharma Cross Road, Sarkhej, Ahmedabad, India', 'distributor', '917940326614',
   'https://instagram.com/ahmedabadpharmatraders.global', 'https://linkedin.com/company/ahmedabadpharmatraders',
   'Ahmedabad-based importer sourcing healthcare products — verified active purchaser'),
  ('Chennai Auto Components Co.', 'Automotive', 'India', 'Chennai', '500-1000', '$50M - $100M', 'https://chenniautoco.in', 'supplier',
   'Tier-1 manufacturer and distributor of castings, forgings and electrical auto components, supplying OEM assembly lines in India and overseas.',
   'Lakshmi Narayanan', 'Business Development Manager', 'lakshmi@chenniautoco.in', '+91 44 2653 8820', true, 88,
   'Survey 118, Industrial Estate, Ambattur, Chennai, India', 'distributor', '914426538820',
   'https://instagram.com/chenniautoco.global', 'https://linkedin.com/company/chenniautoco',
   'Established automotive supplier with capacity to fulfill bulk orders — verified exporter'),
  ('Jaipur Handicrafts Exports', 'Consumer Goods', 'India', 'Jaipur', '50-250', '$5M - $10M', 'https://jaipurhandicraftsexports.in', 'supplier',
   'Exporter of brassware, blue pottery, textiles and handmade home décor, wholesaling to retail chains and import houses worldwide.',
   'Vikram Singh Rathore', 'Managing Partner', 'vikram@jaipurhandicraftsexports.in', '+91 141 233 7755', false, 84,
   'Plot 9, Handicraft Nagar, Sanganer, Jaipur, India', 'wholesaler', '911412337755',
   'https://instagram.com/jaipurhandicraftsexports.global', 'https://linkedin.com/company/jaipurhandicraftsexports',
   'Established consumer goods supplier with capacity to fulfill bulk orders'),
  ('Ludhiana Machinery Works', 'Manufacturing', 'India', 'Ludhiana', '250-500', '$10M - $50M', 'https://ludhianamachineryworks.in', 'both',
   'Trader and manufacturer of industrial machinery, CNC tooling and spare parts, importing equipment for Indian factories and exporting agricultural implements.',
   'Harpreet Singh', 'Trading Manager', 'harpreet@ludhianamachineryworks.in', '+91 161 253 4412', false, 83,
   'B-XXII 2201, Focal Point, Ludhiana, India', 'distributor', '911612534412',
   'https://instagram.com/ludhianamachineryworks.global', 'https://linkedin.com/company/ludhianamachineryworks',
   'Handles both buying and supplying in manufacturing — active two-way trader')
) AS v(name, industry, country, city, employees, revenue, website, buyer_type, description, contact_name, contact_role, contact_email, phone, verified, match_score, address, business_type, whatsapp, instagram, linkedin, match_reason)
WHERE NOT EXISTS (SELECT 1 FROM companies c WHERE c.name = v.name);
