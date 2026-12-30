# Project memory

## Product intent & audience

- Web app (Vite + React + TypeScript) with photo-analysis (vision extraction) plus PR/outreach-style features: live search, outreach sending, email tracking, reply handling, AI triage, contacts, signals. Supabase provides backend, DB, and edge functions.

## Brand personality & voice

- No explicit brand info yet; inferred as a practical utility tool.

## Visual design & UX direction

- Tailwind CSS; visual identity not yet characterized beyond that.

## Decisions, constraints & rationale

- Canonical layout: app screens in `src/components/`, data helpers in `src/lib/`, type declarations in `src/`, Supabase edge functions under the Supabase folder, DB setup in migrations folder.
- Import aliases `@/components/...` and `@/lib/...` must resolve to `src/`; TypeScript, Tailwind, and Vite configs expect `src/` paths.
- Root `index.ts` is an edge function, not the app entry; the app entry lives in `src/` and the HTML script tag points there.
- Precedent: when files are found flattened at project root, restore the `src/` layout rather than rewriting imports.
- After structural changes: verify production build, run type check, and redeploy affected edge functions.
- Read-only audit after the restore confirmed: all imports resolve, no stray root files, type check passes, all 14 migrations applied with RLS enabled, `vision-extract` deployed and configured.

## Open questions & assumptions

- Five edge functions (`live-search`, `send-outreach`, `track-email`, `reply-webhook`, `ai-triage`) have settings entries but no source code and are not deployed; Live mode and outreach features fail until they are rebuilt. Frontend already knows their endpoints, so recreating them should restore those features end-to-end. Awaiting user go-ahead.
- Cause of the original file flattening is unknown; watch for recurrence.
- Exact product scope, audience, and design requirements not yet stated by the user.