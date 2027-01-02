# Project memory

## Product intent & audience

- Web app (Vite + React + TypeScript) with photo-analysis (vision extraction) plus PR/outreach: live search, outreach sending, email tracking, reply handling, AI triage, contacts, signals, user-managed Product Catalog. Supabase backend, DB, edge functions.
- Solo creator ("Manjit Singh", YouTube Creator | Manjit Blogger) doing buyer outreach under "Manzo Global Enterprise"; no sign-in, identity fixed. User writes Hinglish; respond in user's language.
- Outreach emails generated from the user's own saved catalog, matched per buyer category; unmatched leads flagged, never invent products.

## Brand personality & voice

- Practical utility tool; drafts are honest — no product fit means the draft says so.
- "Manzo Global Enterprise" for buyer-facing copy; sign-off "Manjit Singh / YouTube Creator | Manjit Blogger" elsewhere. No invented stock/SKU/partner claims.
- Draft JSON: `{"status":"DRAFT_READY","buyer_mode":"","buyer_type":"","subject":"","body":"","tracked_link":""}` or `{"status":"NO_PRODUCT_MATCH"}`.
- Always "Order Estimate" (never "Kachha Bill"); non-tax estimate label.
- B2B: supply/restock framing, MOQ ₹2,500 bulk. B2C: single-piece COD, ₹100 adjustable advance, ask phone model/wattage.

## Visual design & UX direction

- **Canonical shell: left sidebar + top status bar** with Demo/Live toggle and "System Online" indicator; top nav tabs (Catalog, Estimates, CEO AI, CFO AI, AI HR, etc.).
- **Jasoos Agent panel: lives in the sidebar** as a compact dark card below nav (above Settings), yellow bot icon, Active/Standby badge, last-run time, "Run Now" + "Turn On/Off" buttons, visible on all views.
- Discover page has a **large yellow gradient hero**; filters use full width (no right-side panel).
- Auto AI Agents banner with Turn On/Off button across all views.
- Catalog: categories with optional match keywords; products with name, auto-generated editable SKU, description, selling price, optional photo + internal purchase price; inline CRUD; starts empty, no demo seeds. SKU auto-prefix + random code, duplicate-checked, "Regenerate" click.
- Photos: URL paste or ~400 KB upload; thumbnails in catalog, public pages, estimates. Purchase price lock icon (internal only).
- Public product page `/p/<productId>`: photo, name, description, category, selling price only.
- Estimate preview modal: "Order Estimate" + non-tax note, ref ID/date, items, buyer block (GSTIN if given), "Download PDF" + "Copy Estimate Summary". No auto-email, no UTR input.
- Unmatched leads: amber banner in pitch modal + "Re-draft from the latest catalog" link.
- Country-aware currency: resolved from company country everywhere; "converted" badge for legacy-currency leads; unknown-currency countries never fall back to ₹ and get no demo prices.
- CFO AI panel: up to 4 image links + details/question, "Run Risk Audit"; verdict CLEAR / HOLD / ESCALATE TO FOUNDER.
- AI HR tab: optional inputs, "Run HR Review"; SOP/policy drafts, prompt lint (drift, tone, internal-term leaks), agent coaching, clean templates with copy button.
- **Optimistic UI pattern:** actions update UI instantly, persistence in background; `saveLead` optimistic with rollback + error banner on failure. On rollback, no fake data remains visible.

## Decisions, constraints & rationale

- Layout: screens `src/components/`, helpers `src/lib/`, types `src/`, edge functions in Supabase folder, migrations for DB; aliases `@/...` → `src/`.
- All 14 migrations applied with RLS; `vision-extract` and catalog-driven `live-search` deployed (also powers signal scans); service-role grant added.
- Catalog in Supabase DB only; unique public link + SKU per product. No hardcoded demo data (currently one "Charger" product).
- Tracked redirect `/r/<leadId>/<productId>?trk=<trackingNo>` logs clicks, renders clean product page.
- Scope discipline: follow user's explicit sequencing; rebuild only what's asked. MOQ ₹2,500 / COD ₹100 advance reused verbatim.
- FX policy: central pricing helper; unknown FX rate → HOLD with clear message, no guessed margins.
- **API keys are server-environment-only (final decision):** all browser-key plumbing removed from contacts, competitors, signals, outreach, Settings, panels, and outreach queue. `live-search` server function ignores any browser-supplied key and reads env only (`SERPER_API_KEY`, `TAVILY_API_KEY`, `FIRECRAWL_API_KEY`, `APIFY_API_KEY`, fallback chain); keys never exposed to browser. Outreach queue runs without props; badge says sends use the server environment key.
- **Startup crash fix:** when environment values are missing, app runs and shows error banners instead of a blank screen. Typecheck + production build pass.
- **PENDING DEPLOY:** updated `live-search` edge function not deployed — platform permission error ("You do not have permission to configure a database for this project"), a connection-level Bolt/Supabase account issue, not a code issue. Live site still runs old deployed version (which accepts browser keys, but UI no longer sends any). User needs to refresh Supabase connection in Bolt / re-authorize, then redeploy. Do not retry from code side; `config.toml` verified fine.
- **AI agents (NVIDIA free endpoint, nemotron family), strictly advisory, on explicit user click only, default to clear-error/HOLD when unavailable — never fake success:**
  - CFO AI (risk gatekeeper): cross-checks catalog/MOQ/internal cost; FX mismatch or missing rate → at least HOLD.
  - CEO AI (strategy), AI Manager (orchestration), AI HR (primary: Nemotron 3.5 Bolt E4B, shipped).
  - **Model slots:** `nemotron-3.5-lightning-30b-a3b` = fast/agentic backup slot, deployed as automatic single-retry fallback in AI HR (configurable via `HR_FALLBACK_MODEL` env). Future: Agent 2 Lead Finder tagging, Agent 6 queue helpers (pipeline unbuilt).
- No payment/refund/DB mutations from any AI agent; guardrails built into prompts.

## Open questions & assumptions

- Missing/undeployed edge functions: `send-outreach`, `track-email`, `reply-webhook`, `ai-triage`; frontend knows endpoints. Click counts logged but no stats view.
- No 7-agent pipeline yet — agents' SOPs reference it aspirationally. Lightning 30B's Lead Finder/queue-helper roles pending until it exists.
- NVIDIA endpoint is early-access/free tier; model versioning ("3.5") unverified. If CFO audit says "gatekeeper unavailable", check NVIDIA server key. FX known-rate coverage limited → unknown countries HOLD by design.
- Cause of original file flattening unknown; watch for recurrence.
- Catalog minimal (one product); B2B/B2C variant coverage depends on future entries.
- Server-env-only search keys untested live until `live-search` redeploy succeeds; env vars must be set on the host.
- Jasoos Agent card sizing/placement in sidebar awaits user preview feedback; mobile-menu inclusion not yet done.