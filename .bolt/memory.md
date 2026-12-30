# Project memory

## Product intent & audience

- Web app (Vite + React + TypeScript) with photo-analysis (vision extraction) plus PR/outreach features: live search, outreach sending, email tracking, reply handling, AI triage, contacts, signals, and a user-managed Product Catalog. Supabase provides backend, DB, and edge functions.
- User is a solo creator ("Manjit Singh", YouTube Creator | Manjit Blogger) doing buyer outreach; no sign-in or user profile exists, so identity is fixed. User sometimes writes in Hinglish; respond in the user's language.
- Outreach emails are generated from the user's own saved catalog, matched against each buyer's category; unmatched leads must be flagged rather than inventing products.

## Brand personality & voice

- Practical utility tool; email drafts are honest — if no catalog fit, the draft says so instead of fabricating products.
- Fixed sign-off on all email drafts: "Manjit Singh / YouTube Creator | Manjit Blogger".

## Visual design & UX direction

- Tailwind CSS; top navigation with view buttons (app screens as separate views, e.g. "Catalog" tab).
- Catalog UX: categories with optional matching keywords; products with name, description, optional price; inline add/edit/delete; starts empty — never seed demo items.
- Unmatched leads get an amber "Unmatched lead" banner in the pitch modal; "Re-draft from the latest catalog" link re-generates after catalog edits.

## Decisions, constraints & rationale

- Canonical layout: app screens in `src/components/`, data helpers in `src/lib/`, types in `src/`, edge functions in the Supabase folder, DB setup in migrations. Aliases `@/components/...`, `@/lib/...` resolve to `src/`. Root `index.ts` is an edge function, not app entry. If files get flattened at root, restore `src/` layout.
- After structural changes: verify production build, run type check, redeploy affected edge functions. All 14 migrations applied with RLS enabled; `vision-extract` deployed.
- Catalog persisted in Supabase DB; categories support matching keywords for buyer-category matching. Pitch generator (`pitch.ts`) builds drafts from the live catalog; social drafts keep shorter formats with the same sign-off.
- No sign-in/profile exists by design — sign-off identity is fixed in code.
- User preference: no hardcoded industry or demo data anywhere; search must be driven entirely by the user's saved catalog.
- `live-search` rebuilt and deployed (catalog-driven): reads saved catalog from DB, scores real web results against category keywords, builds queries from filter keywords, extracts emails/phones/websites, geocodes via OpenStreetMap; search provider set in Settings (DuckDuckGo/SearXNG keyless; Serper/Tavily/Firecrawl/Apify use saved key). Also powers company signal scans. Service-role grant added for it.
- Scope discipline: user explicitly asked to rebuild only `live-search` and not touch other missing functions yet — follow such sequencing instructions.

## Open questions & assumptions

- Four edge functions still missing and undeployed: `send-outreach`, `track-email`, `reply-webhook`, `ai-triage`; those features remain unavailable until the user requests rebuilds. Frontend already knows their endpoints.
- Cause of the original file flattening is unknown; watch for recurrence.
- Exact design requirements beyond implemented patterns not yet stated by the user.