# Project memory

## Product intent & audience

- Web app (Vite + React + TypeScript) with a photo-analysis feature backed by a Supabase edge function; Supabase used for backend services and database migrations.

## Brand personality & voice

- No explicit brand info yet; inferred as a practical utility app (photo analysis).

## Visual design & UX direction

- Uses Tailwind CSS; visual identity not yet characterized beyond that.

## Decisions, constraints & rationale

- Canonical layout: app screens in `src/components/`, data helpers in `src/lib/`, type declarations in `src/`, Supabase edge functions under the Supabase folder (with their config), DB setup in migrations folder.
- Import aliases `@/components/...` and `@/lib/...` must resolve to the `src/` structure; TypeScript and Tailwind configs expect `src/` paths (Tailwind content path included).
- Root `index.ts` is an edge function, not an app entry point; the app entry lives in `src/` with the HTML script tag pointing there.
- Precedent: when files are found flattened at the project root, restore the `src/` layout rather than rewriting imports.
- After structural changes: verify production build, run type check, and redeploy affected Supabase edge functions.

## Open questions & assumptions

- Cause of the original file flattening is unknown; watch for recurrence.
- Exact product scope, audience, and design requirements not yet stated by the user.