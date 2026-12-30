/*
# Allow "replied" status on saved leads

1. Plain-English explanation
The new "Saved Buyers" tab uses three quick status tags: New, Contacted,
and Replied. The database previously restricted saved-lead statuses to
New / Contacted / Qualified / Proposal / Won / Lost, so saving a lead
with "replied" would have been rejected. This migration widens the
allowed statuses to include "replied".

2. Modified Tables
- `saved_leads` — the status check constraint now also accepts 'replied'.
  Existing rows are unaffected (none of them use 'replied' yet).

3. Security
- No policy or grant changes.

4. Notes
- The constraint is dropped and re-added in one statement pair; safe to
  re-run because the DROP uses IF EXISTS.
*/

ALTER TABLE saved_leads DROP CONSTRAINT IF EXISTS saved_leads_status_check;
ALTER TABLE saved_leads ADD CONSTRAINT saved_leads_status_check
CHECK (status IN ('new', 'contacted', 'qualified', 'proposal', 'won', 'lost', 'replied'));
