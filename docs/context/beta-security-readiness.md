# Beta security readiness

Covers: docs/context/beta-security-readiness.md, .github/workflows/deploy-backend.yml, supabase/migrations/20261208002000_delete_own_account.sql

## Current view

This is the release handoff for the 17 existing findings. Local remediation uses synthetic data. Hosted prerequisites remain open until an authorized operator records evidence.

| Finding | Status | Evidence and remaining action |
| --- | --- | --- |
| MA-001 | Remediated | Public list and detail queries expose published posts only. Owner access, withdrawal and unpublished 404 behavior have route and disposable database coverage. |
| MA-002 | Requires hosted verification | Invite-only signup proves mailbox control before account creation using a hashed, expiring code consumed in one statement. Verify Resend delivery in an authorized environment. |
| MA-003 | Remediated | Protected requests recheck current account, role and session version. Role and password changes, account deletion and logout invalidate old credentials. |
| MA-004 | Requires hosted verification | Disposable SQL verified RLS and restricted grants. Confirm live Data API state, effective grants and runtime role cutover using the database-access runbook. |
| MA-005 | Requires hosted verification | Backend SDK recorder verifies minimal exception-only transport and absence of private fixtures. Confirm hosted ingestion and alert behavior. |
| MA-006 | Requires hosted verification | Node 24 and disposable PostgreSQL proved strict CA and hostname verification. Confirm the intended Supavisor endpoint under production-equivalent configuration. |
| MA-007 | Remediated | Public posts omit author account IDs, cap list pages and use a stable cursor. Owner actions read private endpoints. |
| MA-008 | Partially remediated | Resource and chat routes have independent per-client budgets and bounded queries. Static support remains available when lookup fails. Independent process stores do not enforce an aggregate budget. |
| MA-009 | Partially remediated | Production and E2E both enforce IP and account throttles. Cross-machine counters, trusted ingress and residual targeted lockout remain review items. |
| MA-010 | Deferred | Browser bearer storage remains readable to same-origin scripts. Cookie migration depends on same-site routing, credentialed-origin policy and CSRF safeguards. |
| MA-011 | Partially remediated | Login uses a dummy bcrypt comparison for unknown accounts. New passwords use UTF-8 byte limits; invalid reset tokens skip hashing. Slow email-provider timing can still differ. |
| MA-012 | Requires hosted verification | Reset links use fragments, the browser removes the credential, and reset/private responses have explicit cache/referrer controls. Verify effective Vercel headers and provider link rewriting. |
| MA-013 | Remediated | Fly setup is pinned to a verified upstream Node 24 commit. Review action updates, the floating CLI binary selection and app-scoped token evidence separately. |
| MA-014 | Requires hosted verification | Owner deletion verifies password and session, preserves only explicitly selected published posts anonymously, and rejects stale tokens. Confirm backup retention and privacy review. |
| MA-015 | Remediated | Role and post mutations write protected minimal audit metadata. Concurrent demotion, last-admin deletion and rollback are covered on disposable PostgreSQL. Agree on hosted access and retention. |
| MA-016 | Remediated | HTTP regressions verify stable 400, 413 and 404 responses and synthetic path and request IDs stay out of logs. |
| MA-017 | Requires hosted verification | The deployment owner checklist covers rules, credentials, smoke tests, backup/restore, monitoring and a synthetic incident rehearsal. |

### Rollout order

1. Confirm the database-access and account-session migrations are in hosted migration history, and independently confirm live TLS and disabled Data API. Leave the current production database role in place until its separately approved cutover.
2. Before deploying the updated application, apply pending migrations in order using the migration owner: `20261208000000_verify_signup_email.sql`, `20261208001000_guard_administrative_mutations.sql`, and `20261208002000_delete_own_account.sql`. Never replay the historical grant reset out of order.
3. Confirm current JWT and Resend configuration, including a valid frontend origin for reset links. Coordinate backend and frontend delivery. Run public readiness plus authenticated sign-in, logout and revoked-token smoke checks. Exercise the invite, reset, and account retention flows with synthetic accounts in an authorized staging environment.
4. Record hosted evidence using [Deployment](deployment.md#hosted-release-evidence) and [Database access](database-access.md#hosted-rollout-rotation-and-rollback). Use rollback releases that retain verified TLS, database access restrictions, invite proof, and session revocation.

The final signup check includes a deterministic hydration boundary: controls are disabled until React attaches handlers, then the existing mailbox and legal acceptance assertions run.

## Lessons
