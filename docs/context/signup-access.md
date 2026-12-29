# Signup access

Covers: backend/src/db/queries/registration.ts, backend/src/controllers/registrationController.ts, backend/src/schemas/registration.ts, backend/src/routes/admin/index.ts, backend/src/db/queries/users.ts, frontend/src/app/admin/signup-access/page.tsx, frontend/src/lib/api/registration.ts, frontend/tests/admin/signup-access.spec.ts, backend/src/tests/admin/registration.test.ts, backend/src/tests/auth/registration.integration.test.ts, supabase/migrations/20261229000000_registration_access.sql, supabase/tests/registration_access.sql

## Current behavior

The singleton setting defaults to `invite_only`. An empty allowlist therefore admits nobody. `open` still requires mailbox proof and legal acceptance. `closed` blocks all registrations. Login, account access and password recovery never consult signup policy.

Request and redemption transactions lock the settings row for share at READ COMMITTED. Membership is read in the next statement, after any wait. Mode and approval writes take the exclusive row lock first and recheck the current administrator and session under a user row lock. A signup committed first remains valid. A restriction committed first governs the waiting request. The transaction ends before email delivery. A message already in transit can arrive with a revoked code.

Moving to closed deletes outstanding codes. Switching to invite only deletes codes for unapproved addresses. Removing an approval during invite only deletes that mailbox's code. Restoring access cannot revive those codes. In open mode, removing a list entry does not revoke eligibility. Existing approvals persist independently of accounts until removed. Review them periodically and remove obsolete entries.

The database grants the application role read and mode-only update on settings, plus read, email-only insert and delete on approvals. Both tables use RLS. The API enforces per-user access. Audit targets are settings or approval UUIDs, never addresses. No-op changes, duplicate additions and missing removals create no audit event.

## Production rollout

1. Obtain release approval and rehearse on an isolated staging database. Record the current verified backend image and frontend revision. The existing main-branch deployment can start automatically. Coordinate the release before merging. Freeze changes to the legacy list. Keep the old secret available for rollback.
2. As migration owner over verified TLS, confirm the target and migration history through `20261228020000`. Review pending SQL with `supabase db push --linked --dry-run`. If the only pending change is `20261229000000_registration_access.sql`, apply it with `supabase db push --linked`. The audit constraint replacement needs a table lock. Verify one invite-only row and zero approvals. Never run seeds, resets or the regression suites on hosted data.
3. Pause both POST signup routes at ingress and drain in-flight signups. Leave login, recovery and existing sessions available. Keep signup administration unavailable until the cutover is verified. If the deployment cannot isolate these paths, arrange a controlled cutover before proceeding. Do not serve mixed signup implementations.
4. Transfer the exact frozen list using the procedure below. A verified empty legacy list needs an empty file and an expected count of zero. An unavailable or uncertain source is a stop condition. Never switch to open to compensate. The transfer expires pre-cutover codes, so users must request a new code.
5. Deploy the new backend to every instance. The backend uses only the database, even while the legacy secret remains installed. Verify health and readiness, anonymous 401 and member 403 on the management endpoint, and the mode and approval count with an authorized admin. Then release the matching frontend. Check the dashboard link and private list. Restore signup traffic only after all instances agree. With approved test mailboxes, check an invitation, a denied request, login and recovery. Both code requests return 202. Check actual mailbox delivery and redemption. Exercise open and closed in staging.
6. After the rollback window and approval, confirm no old Machines or jobs consume the secret. Remove it with `flyctl secrets unset BETA_ALLOWED_EMAILS --app moriah-project-api`. Monitor the resulting restart, repeat health and signup checks and remove any obsolete local or hosting copies in accordance with the secret retention policy.

### Private transfer

Use an approved operator workstation with a private encrypted temporary directory outside Git. Disable shell tracing, session recording and query parameter logging. Obtain the original comma-separated value from the secret owner through the approved secret channel. The Fly secret inventory supplies names only. Do not paste addresses into SQL, command arguments, tickets or logs.

From the backend directory with locked dependencies installed, have the secret manager inject `BETA_ALLOWED_EMAILS` into this one process. Set `TRANSFER_DIR` to the private directory. Compare the resulting count with an independently reviewed normalized list. Resolve any rejected entry before continuing.

```js
// Run with node on stdin from backend/.
const { z } = require("zod");
const { writeFileSync } = require("node:fs");
const { join } = require("node:path");
const raw = process.env.BETA_ALLOWED_EMAILS;
if (raw === undefined) throw new Error("Missing source");
const emails = [...new Set(raw.split(",").map(s => s.trim().toLowerCase()).filter(Boolean))];
if (emails.some(s => s.length > 254 || !z.email().safeParse(s).success)) throw new Error("Invalid source");
writeFileSync(join(process.env.TRANSFER_DIR, "approvals.csv"), emails.map(s => s + "\n").join(""),
    { flag: "wx", mode: 0o600 });
console.log(emails.length);
```

Save the following as `transfer.sql` in that directory. Run from there with a private, verified-TLS libpq service for the migration owner. Set `ADMIN_ID` to the authorizing administrator's UUID and `EXPECTED_COUNT` to the reviewed count. Use `psql -X -q "service=moriah-owner" -v actor="$ADMIN_ID" -v expected="$EXPECTED_COUNT" -f transfer.sql`. Keep diagnostics private. A failed transaction must be investigated before retrying.

```sql
\set ON_ERROR_STOP on
BEGIN;
CREATE TEMP TABLE incoming (email text PRIMARY KEY) ON COMMIT DROP;
\copy incoming(email) FROM 'approvals.csv' WITH (FORMAT csv)
CREATE TEMP TABLE transfer AS SELECT :'actor'::uuid AS actor, :'expected'::integer AS expected;
DO $$
DECLARE
    operator_id uuid := (SELECT actor FROM transfer);
BEGIN
    IF (SELECT mode FROM public.registration_settings FOR UPDATE) IS DISTINCT FROM 'invite_only'
       OR EXISTS (SELECT FROM public.signup_allowlist)
       OR (SELECT count(*) FROM incoming) IS DISTINCT FROM (SELECT expected FROM transfer) THEN
        RAISE EXCEPTION 'Unexpected initial state or count';
    END IF;
    PERFORM 1 FROM public.users WHERE id=operator_id AND role='admin' FOR SHARE;
    IF NOT FOUND THEN RAISE EXCEPTION 'Administrator required'; END IF;
    WITH added AS (
        INSERT INTO public.signup_allowlist(email) SELECT email FROM incoming RETURNING id
    )
    INSERT INTO public.admin_audit_events(actor_id, target_id, action)
        SELECT operator_id, id, 'signup_email_added' FROM added;
    IF EXISTS (SELECT email FROM incoming EXCEPT SELECT email FROM public.signup_allowlist)
       OR EXISTS (SELECT email FROM public.signup_allowlist EXCEPT SELECT email FROM incoming) THEN
        RAISE EXCEPTION 'Transfer mismatch';
    END IF;
    DELETE FROM public.signup_email_challenges;
END
$$;
SELECT mode, (SELECT count(*) FROM public.signup_allowlist) AS approvals FROM public.registration_settings;
COMMIT;
```

Confirm the mode and count, then securely dispose of the private export. Do not rerun the import over live approvals.

### Rollback

Pause signup and policy writes again and drain requests. Revert the frontend first. Prefer a database-aware backend rollback. Before restoring an environment-only image, reconcile the **current** approved set into the legacy secret through the secure secret channel. For closed access configure an empty legacy list. For open access the legacy version can only provide a restricted fallback, so obtain approval for that restriction or keep signup paused. Never reuse a stale secret that might restore revoked invitations. Expire outstanding challenges in an owner transaction with `DELETE FROM public.signup_email_challenges`. Restore the approved image following [deployment rollback](deployment.md#rollback), check every instance, verify permitted and denied cases, then resume. Keep the tables and audit history. Do not restore the old audit constraint over new event types.
