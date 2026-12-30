# Project memory

## Product intent & audience

- Web app (Vite + React + TypeScript) with photo-analysis (vision extraction) plus PR/outreach features: live search, outreach sending, email tracking, reply handling, AI triage, contacts, signals, and a user-managed Product Catalog. Supabase provides backend, DB, and edge functions.
- User is a solo creator ("Manjit Singh", YouTube Creator | Manjit Blogger) doing buyer outreach; no sign-in or user profile exists, so identity is fixed.
- Outreach emails are generated from the user's own saved catalog, matched against each buyer's category; unmatched leads must be flagged rather than inventing products.

## Brand personality & voice

- Practical utility tool; email drafts are honest — if no catalog fit, the draft says so instead of fabricating products.
- Fixed sign-off on all email drafts: "Manjit Singh / YouTube Creator | Manjit Blogger".

## Visual design & UX direction

- Tailwind CSS; top navigation with view buttons (app screens as separate views, e.g. new "Catalog" tab).
- Catalog UX: categories with optional matching keywords; products under categories with name, description, optional price; inline add/edit/delete; starts empty — never seed demo items.
- Pattern: unmatched leads get an amber "Unmatched lead" banner in the pitch modal; "Re-draft from the latest catalog" link re-generates after catalog edits.

## Decisions, constraints & rationale

- Canonical layout: app screens in `src/components/`, data helpers in `src/lib/`, type declarations in `src/`, edge functions in the Supabase folder, DB setup in migrations. Import aliases `@/components/...`, `@/lib/...` must resolve to `src/`.
- Root `index.ts` is an edge function, not app entry; entry lives in `src/` and the HTML script tag points there. Precedent: if files are flattened at root, restore `src/` layout rather than rewriting imports.
- After structural changes: verify production build, run type check, redeploy affected edge functions. Read-only audit confirmed all imports resolve, type check passes, all 14 migrations applied with RLS enabled, `vision-extract` deployed.
- Catalog persisted in Supabase DB (migrations + data helper) with no hardcoded items; categories support matching keywords for buyer-category matching.
- Pitch generator (`pitch.ts`) builds drafts from the live catalog; WhatsApp/LinkedIn/X drafts keep shorter formats but use the same sign-off where a signature fits.
- No sign-in/profile exists by design — sign-off identity is fixed in code.

## Open questions & assumptions

- Five edge functions (`live-search`, `send-outreach`, `track-email`, `reply-webhook`, `ai-triage`) have settings entries but no source code and are not deployed; Live mode and outreach features fail until rebuilt. Frontend already knows their endpoints. Awaiting user go-ahead.
- Cause of the original file flattening is unknown; watch for recurrence.
- Exact design requirements beyond implemented patterns not yet stated by the user.