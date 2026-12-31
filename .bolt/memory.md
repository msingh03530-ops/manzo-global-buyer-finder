# Project memory

## Product intent & audience

- Web app (Vite + React + TypeScript) with photo-analysis (vision extraction) plus PR/outreach features: live search, outreach sending, email tracking, reply handling, AI triage, contacts, signals, and a user-managed Product Catalog. Supabase provides backend, DB, and edge functions.
- User is a solo creator ("Manjit Singh", YouTube Creator | Manjit Blogger) doing buyer outreach under "Manzo Global Enterprise"; no sign-in or user profile exists, so identity is fixed. User often writes in Hinglish; respond in the user's language.
- Outreach emails are generated from the user's own saved catalog, matched against each buyer's category; unmatched leads must be flagged rather than inventing products.

## Brand personality & voice

- Practical utility tool; email drafts are honest — if no catalog fit, the draft says so instead of fabricating products.
- Dual identity: "Manzo Global Enterprise" for buyer-facing copy; sign-off "Manjit Singh / YouTube Creator | Manjit Blogger" on other drafts. Plain tone, no invented claims about stock/SKUs/partners.
- Draft JSON contract: `{"status":"DRAFT_READY","buyer_mode":"","buyer_type":"","subject":"","body":"","tracked_link":""}` or `{"status":"NO_PRODUCT_MATCH"}`.
- Terminology: always "Order Estimate" (never "Kachha Bill"); hardcoded label, positioned as a non-tax estimate.
- Segmentation: B2B gets supply/restock framing, MOQ ₹2,500 bulk; B2C gets single-piece COD with ₹100 adjustable advance, asks phone model/wattage.

## Visual design & UX direction

- Tailwind CSS; top navigation with view buttons (app screens as tabs: Catalog, Estimates, CEO AI, CFO AI, etc.).
- Catalog UX: categories with optional matching keywords; products with name, auto-generated editable SKU, description, selling price, optional photo, optional internal purchase price; inline add/edit/delete; starts empty — never seed demo items.
- SKU auto-generates from product name (prefix + random code), duplicate-checked, editable, "Regenerate" click option.
- Photos: paste-URL or ~400 KB upload; thumbnails in catalog, public product pages, and estimate previews. Purchase price has lock icon ("internal — never shown to buyers").
- Each product has "Copy Link" for `/p/<productId>` — clean public page: photo, name, description, category, selling price only.
- Estimates Preview modal: "Order Estimate" label + "Non-tax estimate" note, reference ID/date, item table (SKU/name, qty, ₹ unit price, line total, bold total), buyer details block (GSTIN if given), "Download PDF" + "Copy Estimate Summary". No auto-email, no UTR input — payment confirmation manual.
- Unmatched leads: amber "Unmatched lead" banner in pitch modal with "Re-draft from the latest catalog" link.
- CFO AI panel: paste up to 4 image links (invoice/GST bill/payment screenshot/packing slip) + optional details/question, "Run Risk Audit" button; shows verdict CLEAR / HOLD / ESCALATE TO FOUNDER.

## Decisions, constraints & rationale

- Canonical layout: screens in `src/components/`, helpers in `src/lib/`, types in `src/`, edge functions in Supabase folder, migrations for DB. Aliases `@/...` resolve to `src/`. Root `index.ts` is an edge function. If files get flattened at root, restore `src/` layout.
- After structural changes: verify production build, type check, redeploy affected edge functions. All 14 migrations applied with RLS; `vision-extract` and catalog-driven `live-search` deployed (also powers signal scans); service-role grant added.
- Catalog persisted in Supabase DB only — no demo/local path; every product auto-gets unique public link and SKU.
- Tracked redirect `/r/<leadId>/<productId>?trk=<trackingNo>` logs clicks then renders clean product page; `/p/` links fine in plain drafts.
- No hardcoded industry/demo data; everything driven by saved catalog (currently one "Charger" product).
- Scope discipline: follow user's explicit sequencing; rebuild only what's asked. MOQ ₹2,500 and COD ₹100 advance are stated commercial terms — reuse verbatim.
- **AI CFO / Risk Gatekeeper shipped**: edge function on NVIDIA free endpoint `nemotron-3.5-super-vl-120b-a12b` (vision-capable) + "CFO AI" tab. Reads amounts, totals, dates, GST/tax lines from documents (only clearly printed values, no guessing); cross-checks against real catalog prices, MOQ, and internal purchase cost; flags hidden charges, currency/unit mismatches, negative margin, fraud-like patterns. Guardrails: advisory/gating only — no payment, refund, or DB mutations; runs only on user click, never in normal chat/retries; defaults to HOLD on model unavailability (never fake CLEAR).
- CEO AI Agent spec (proposed, not built): escalation-only executive agent — summaries/risks, multimodal audits, multi-agent brief synthesis, market/expansion framing; activates only when routing/pipeline stalls. Open choice: rule-based vs LLM-powered (new edge function + saved API key).

## Open questions & assumptions

- Still missing/undeployed edge functions: `send-outreach`, `track-email`, `reply-webhook`, `ai-triage`; frontend knows their endpoints. Per-lead click counts logged but not surfaced in a stats view.
- CEO agent decision pending: rule-based panel vs LLM edge function (model/API key choice); confirmed no existing 7-agent pipeline.
- CFO gatekeeper: if first audit returns "gatekeeper unavailable", NVIDIA server key needs checking. Origin of the model name's "3.5" versioning unverified — treat endpoint as early-access/free tier.
- Cause of original file flattening unknown; watch for recurrence.
- Catalog is minimal (one product); B2B/B2C variant coverage depends on future catalog entries.