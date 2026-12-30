/*
# Allow purging demo companies

1. Plain-English explanation
Settings includes a "Purge / Disable Demo Data" action for production
use, which permanently removes the seeded demo companies from the
`companies` table. The table was previously read-only (SELECT grant and
policy only), so the purge would always fail. This migration adds an
explicit DELETE grant and policy.

2. Modified Tables
- `companies` — DELETE now permitted for `anon` and `authenticated`.
  No schema or data changes; rows are only removed when the user
  explicitly confirms the purge in Settings. Saved leads that reference
  demo companies cascade-delete (documented in the confirm dialog).

3. Security
- Adds the only write privilege this table supports; the table remains
  intentionally shared/public in this single-tenant, no-auth app.

4. Notes
- Idempotent: drop-then-recreate policy pattern.
*/

GRANT DELETE ON companies TO anon, authenticated;

DROP POLICY IF EXISTS "Anyone can purge demo companies" ON companies;
CREATE POLICY "Anyone can purge demo companies" ON companies
FOR DELETE TO anon, authenticated USING (true);
