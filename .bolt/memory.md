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
- Buyer segmentation shapes copy: B2B buyers get supply/restock framing, MOQ ₹2,500 for bulk/wholesale; B2C Normal Customers get single-piece direct order, COD with ₹100 adjustable advance, and an ask for phone model/wattage.

## Visual design & UX direction

- Tailwind CSS; top navigation with view buttons (app screens as separate views, e.g. "Catalog" tab).
- Catalog UX: categories with optional matching keywords; products with name, auto-generated editable SKU, description, selling price, optional photo, optional internal purchase price; inline add/edit/delete; starts empty — never seed demo items.
- SKU auto-generates as the user types the product name (name prefix + random code), with duplicate check; user can edit manually or click "Regenerate".
- Photo field supports paste-a-URL or small device upload (~400 KB limit); photos show as thumbnails in catalog, on public product pages, and in Order Estimate previews.
- Purchase Price field marked with a lock icon ("internal — never shown to buyers"); visible only in the user's catalog list.
- Each product row has a "Copy Link" button for its public link `/p/<productId>` — clean/standalone page: photo, name, description, category, selling price only.
- Estimates tab: **Preview** modal — hardcoded "Order Estimate" label with "Non-tax estimate" note, reference ID/date; item photo, SKU, name, tier, quantity; items table (SKU/name, qty, applied unit price ₹, line total, bold total); buyer details block (name/company, contact, phone, email, address, GSTIN if given); "Download PDF" and "Copy Estimate Summary" buttons.
- Excluded from estimate flow: no auto-email sending, no UTR input — payment confirmation is manual.
- Unmatched leads get an amber "Unmatched lead" banner in the pitch modal; "Re-draft from the latest catalog" link re-generates after catalog edits.

## Decisions, constraints & rationale

- Canonical layout: app screens in `src/components/`, data helpers in `src/lib/`, types in `src/`, edge functions in the Supabase folder, DB setup in migrations. Aliases `@/components/...`, `@/lib/...` resolve to `src/`. Root `index.ts` is an edge function, not app entry. If files get flattened at root, restore `src/` layout.
- After structural changes: verify production build, run type check, redeploy affected edge functions. All 14 migrations applied with RLS enabled; `vision-extract` and rebuilt catalog-driven `live-search` deployed (also powers signal scans; search provider/key set in Settings). Service-role grant added.
- Catalog persisted in Supabase DB; Add/Edit Product form saves directly to DB — no demo/local path. Every product auto-gets unique public link and SKU.
- Outreach emails use tracked redirect `/r/<leadId>/<productId>?trk=<trackingNo>`: logs click (lead + product) then renders the clean product page. `/p/` links acceptable in plain drafts; app swaps tracked links for saved leads.
- No sign-in/profile by design — identity fixed in code.
- User preference: no hardcoded industry or demo data anywhere; search and drafts driven entirely by saved catalog (currently a single "Charger" product).
- Scope discipline: follow user's explicit sequencing; rebuild only what's asked.
- MOQ (₹2,500 bulk) and COD terms (₹100 adjustable advance) are the user's stated commercial terms — reuse verbatim.
- CEO AI Agent spec proposed (not yet built): escalation-only executive agent — long-context executive summaries/risks from catalog, supplier specs, logs, threads; multimodal audits (invoices, photos, charts → comparison/anomalies); multi-agent brief synthesis (HR SOPs/quality, CFO margins/risk from purchase vs selling price, Manager queue/blockers → 2–3 options with trade-offs); market/expansion framing (new countries, buyer tiers, MOQ exposure); activates only when normal routing/pipeline stalls on a conflict. Recommended as minimal CEO panel tab reading real DB data; open choice between rule-based (free, instant) vs LLM-powered (needs new edge function + saved API key, e.g. StepFun).

## Open questions & assumptions

- Four edge functions still missing/undeployed: `send-outreach`, `track-email`, `reply-webhook`, `ai-triage`; features unavailable until user requests rebuilds. Frontend knows their endpoints. Per-lead click counts logged in DB but not yet surfaced in tracking stats view.
- CEO agent: awaiting user's decision — rule-based panel vs LLM-powered edge function (which model/API key); confirmed no existing 7-agent pipeline to integrate with.
- Cause of the original file flattening unknown; watch for recurrence.
- Catalog is minimal (one product); B2B/B2C variant coverage depends on future catalog entries.