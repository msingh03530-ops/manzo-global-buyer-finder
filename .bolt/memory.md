# Project memory

## Product intent & audience

- Web app (Vite + React + TypeScript) with photo-analysis (vision extraction) plus PR/outreach features: live search, outreach sending, email tracking, reply handling, AI triage, contacts, signals, and a user-managed Product Catalog. Supabase provides backend, DB, and edge functions.
- User is a solo creator ("Manjit Singh", YouTube Creator | Manjit Blogger) doing buyer outreach under "Manzo Global Enterprise"; no sign-in or user profile exists, so identity is fixed. User sometimes writes in Hinglish; respond in the user's language.
- Outreach emails are generated from the user's own saved catalog, matched against each buyer's category; unmatched leads must be flagged rather than inventing products.

## Brand personality & voice

- Practical utility tool; email drafts are honest — if no catalog fit, the draft says so instead of fabricating products.
- Emails run a dual identity: business name "Manzo Global Enterprise" for buyer-facing copy; sign-off "Manjit Singh / YouTube Creator | Manjit Blogger" on other drafts. Keep tone plain, no invented claims about stock/SKUs/partners.
- Email drafts are returned as structured JSON for the app: `{"status":"DRAFT_READY","buyer_mode":"","buyer_type":"","subject":"","body":"","tracked_link":""}` or `{"status":"NO_PRODUCT_MATCH"}` when no DB catalog fit exists.
- Terminology: always "Order Estimate" (never "Kachha Bill"); label is hardcoded, positioned as a non-tax estimate.
- Buyer segmentation shapes copy: B2B buyers (Importer/Exporter/Distributor/Wholesaler/Dealer/Retailer/Manufacturer/Corporate) get supply/restock framing, MOQ ₹2,500 for bulk/wholesale, no personal tone; B2C Normal Customers get single-piece direct order, COD with ₹100 adjustable advance, and an ask for phone model/wattage.

## Visual design & UX direction

- Tailwind CSS; top navigation with view buttons (app screens as separate views, e.g. "Catalog" tab).
- Catalog UX: categories with optional matching keywords; products with name, auto-generated editable SKU, description, selling price, optional photo, optional internal purchase price; inline add/edit/delete; starts empty — never seed demo items.
- SKU auto-generates as the user types the product name (name prefix + random code, e.g. `65WUSB-X7K2P1`), with duplicate check; user can edit manually or click "Regenerate".
- Photo field supports paste-a-URL or small device upload (~400 KB limit); photos show as thumbnails in catalog, on public product pages, and in Order Estimate previews.
- Purchase Price field marked with a lock icon ("internal — never shown to buyers"); visible only in the user's catalog list, never on public views, buyer pages, or Order Estimate PDFs/previews.
- Each product row has a "Copy Link" button for its public link.
- Public product page (/p/<productId>) is clean/standalone: photo, name, description, category, selling price only.
- Estimates tab: each order has a **Preview** button opening an on-screen preview modal — hardcoded "Order Estimate" label with "Non-tax estimate" note, reference ID and date; item shows product photo, SKU, name, tier (Single/Bulk), quantity; items table lists SKU/name, qty, applied unit price ₹ (retail or bulk per buyer choice), line total, bold estimate total (payable); buyer details block (name/company, contact person, phone, email, full address, GSTIN if given); "Download PDF" button (same clean PDF the buyer receives) and "Copy Estimate Summary".
- Explicitly excluded from the estimate flow: no auto-email sending and no UTR input field — payment confirmation is manual.
- Unmatched leads get an amber "Unmatched lead" banner in the pitch modal; "Re-draft from the latest catalog" link re-generates after catalog edits.

## Decisions, constraints & rationale

- Canonical layout: app screens in `src/components/`, data helpers in `src/lib/`, types in `src/`, edge functions in the Supabase folder, DB setup in migrations. Aliases `@/components/...`, `@/lib/...` resolve to `src/`. Root `index.ts` is an edge function, not app entry. If files get flattened at root, restore `src/` layout.
- After structural changes: verify production build, run type check, redeploy affected edge functions. All 14 migrations applied with RLS enabled; `vision-extract` deployed.
- Catalog persisted in Supabase DB; the Add/Edit Product form saves directly to the database — no demo/local save path. Every product auto-gets a unique public link `/p/<productId>` and a unique SKU.
- Purchase price is strictly internal (margin reference only); never render on public views or Order Estimate PDFs/previews.
- Outreach email product lines use tracked redirect `/r/<leadId>/<productId>?trk=<trackingNo>`: logs the click (lead + product) in DB, then renders the clean standalone product page. `/p/` links are acceptable in plain drafts; the app swaps in tracked links for saved leads.
- No sign-in/profile exists by design — identity is fixed in code.
- User preference: no hardcoded industry or demo data anywhere; search and email drafts driven entirely by the user's saved catalog (currently a single "Charger" product).
- `live-search` rebuilt and deployed (catalog-driven): reads saved catalog from DB, scores real web results against category keywords, extracts emails/phones/websites, geocodes via OpenStreetMap; search provider set in Settings (DuckDuckGo/SearXNG keyless; Serper/Tavily/Firecrawl/Apify use saved key). Also powers company signal scans. Service-role grant added.
- Scope discipline: follow user's explicit sequencing (e.g. rebuild only `live-search` when told not to touch other functions).
- Order Estimate workflow is seller-driven: seller previews and downloads the PDF to send manually (WhatsApp/email); no automated sending, no UTR/payment-input field in the estimate flow.
- MOQ (₹2,500 bulk) and COD terms (₹100 advance, adjustable on delivery) are the user's stated commercial terms — reuse verbatim in matching drafts, not invented.

## Open questions & assumptions

- Four edge functions still missing and undeployed: `send-outreach`, `track-email`, `reply-webhook`, `ai-triage`; those features remain unavailable until the user requests rebuilds. Frontend already knows their endpoints. Per-lead click counts from `/r/` redirects are logged in DB but not yet surfaced in the tracking stats view.
- Cause of the original file flattening is unknown; watch for recurrence.
- Exact design requirements beyond implemented patterns not yet stated by the user.
- Catalog is minimal (one product); B2B/B2C variant coverage and further product lines depend on user's future catalog entries.