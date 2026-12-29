# Deployment

Covers: docs/context/deployment.md, .github/workflows/deploy-backend.yml, backend/scripts/deployment-check.mjs, backend/scripts/deployment-check.test.mjs, package.json, docs/ROADMAP.md

## Current view

A push to main affecting backend files or the Fly deployment workflow triggers the existing production deployment. The deploy job checks the Fly inventory for required secret names before deployment, then checks public responses after deployment. This leaves the existing CI check names in place. The workflow keeps the Fly token limited to the secret inventory and deployment steps of the main-branch job.

### Production configuration inventory

| System | Configuration |
| --- | --- |
| Fly backend startup | DATABASE_URL with no URI options or fragments, DATABASE_CA_CERT with the verified Supavisor endpoint's literal PEM CA, and JWT_SECRET. Fly sets NODE_ENV=production and PORT=4000. E2E must be off. |
| Backend feature configuration | FRONTEND_URL is the primary web origin and required for recovery links. RESEND_API_KEY and RESEND_FROM_EMAIL are needed for password recovery. Registration uses database settings. Follow the [staged transfer and rollback](signup-access.md#production-rollout) before retiring the legacy secret. SENTRY_DSN is optional monitoring. |
| Vercel frontend build/runtime | NEXT_PUBLIC_API_BASE_URL is the required HTTPS backend origin. NEXT_PUBLIC_SENTRY_DSN is optional public browser monitoring configuration. SENTRY_AUTH_TOKEN is a build-only secret used for source-map uploads when configured. Next.js supplies NODE_ENV and NEXT_RUNTIME. |
| Deployment job | FLY_API_TOKEN is a GitHub Actions secret scoped to the intended Fly app. The Fly token belongs only in trusted deployment steps. |

The preflight uses `flyctl secrets list --json`. A nonzero Fly CLI exit stops deployment with a generic diagnostic before the validator runs. The Node validator reads the completed inventory asynchronously and reports only the results of the names check. It checks names, including staged names, and cannot attest to contents, certificate trust, successful staging propagation, or Vercel configuration. Use [Database access](database-access.md#hosted-rollout-rotation-and-rollback) to verify the actual CA and DSN in an approved environment. Review feature configuration on the hosting dashboards before releasing changes that rely on it. Never inspect configuration by printing a DSN or environment dump.

### Production verification

The workflow expects 200 from /health, /ready and /api/posts?limit=1, and 401 from /api/users/me without a credential. It retries only unsuccessful checks, up to six attempts with five-second request deadlines and five seconds between attempts. It never reads response bodies, follows redirects or writes application data. A persistent mismatch fails the workflow after deployment, so an operator must check current traffic and decide whether to roll back. Public HTTP checks do not establish the version or health of every Machine.

1. Before deployment, confirm the hosted migration history includes the database-access and account-session migrations. Verify migration history before the role cutover. See [Database access](database-access.md#hosted-rollout-rotation-and-rollback) for sequencing and rollback. Confirm that the configured runtime role can read and update `users.session_version`, that the Fly DSN and CA still support verified TLS, and that production uses the existing JWT secret with E2E disabled. Record the approved rollback image digest and matching frontend release. Coordinate backend and frontend rollout. Tokens issued before session versioning require a fresh sign-in.
2. After deployment, check Fly Machine health and review the smoke step. To repeat it from the repository root, run `node backend/scripts/deployment-check.mjs smoke "$BACKEND_ORIGIN"` with the approved backend HTTPS origin.
3. With an approved, dedicated non-admin test account in a private browser session, sign in through the frontend. Confirm login responds with HTTP 200, the browser reaches `/user_profile`, and `GET /api/users/me` with the new bearer returns HTTP 200 for that account. Keep the bearer transiently in the browser or an approved private client.
4. Log out through the frontend. Confirm `POST /api/auth/logout` returns HTTP 204, the browser returns to `/auth/login`, and the browser token is removed. Immediately replay the **same** bearer against `GET /api/users/me` and require HTTP 401. Record statuses and the release identifier only. Clear the test session and discard the bearer. Avoid exporting network traces, response bodies or credentials. Logout revokes all sessions for the test account.

### Rollback

If readiness, login, or revocation fails, stop the rollout and inspect Machine health and sanitized logs. Use only an approved backend image that still verifies PostgreSQL TLS, checks the current account and role, and enforces session versioning and server-side logout. Use a compatible frontend that calls server logout. Keep the applied migrations, current database role and restricted grants, RLS, and Data API settings in place. Keep the verified DSN and CA configuration and the current signing secret.

Once authorized, deploy the approved backend image from `backend` with `flyctl deploy --remote-only --app "$FLY_APP" --image "$VERIFIED_TLS_IMAGE"` and restore the compatible frontend release if needed. Repeat the production verification checklist. If no compatible verified image is available, escalate and roll forward. The workflow has no automatic rollback.

### Pre-merge boundary

The existing Full Stack CI job exercises the new local checks through root npm test with synthetic inputs. It can be required in the main ruleset under its existing name, with the rest of the existing required checks kept intact. An actual Fly inventory check needs authorized Fly access and therefore stays on trusted main. A required pre-merge inventory check would need a separately protected, trusted workflow or an authorized deployment reviewer. Do not use pull_request_target to run or load PR code with production credentials. A post-merge Deploy Backend status cannot serve as a required PR check. For a protected pre-merge check, manually configure and test the ruleset and eligible deployment environment in GitHub. Manual deployment approval and staging remain roadmap work.

### Hosted release evidence

The Fly setup action is pinned to its upstream Node 24 commit. The setup action's Fly CLI version still follows its upstream default. Review future action updates and verify the installer in GitHub Actions before promoting a release.

Record the verifier and actual date for each check in the release handoff. These checks are pending until executed in an authorized environment.

| Owner | Before beta |
| --- | --- |
| Repository maintainer | Confirm branch rules and required status checks, review protection for workflow changes, and ensure fork PRs have no deployment credentials. |
| Fly operator | Confirm the app-scoped deploy token, Node 24 runtime, verified database TLS, restricted role cutover, and health and authentication smoke results. |
| Supabase operator | Confirm migrations and effective role grants, RLS, Data API disablement, and backup retention and restore procedure. |
| Frontend and email operators | Confirm Vercel response headers, invite and reset email delivery, and provider link rewriting with synthetic accounts. |
| Monitoring and incident owners | Confirm hosted Sentry accepts only expected safe telemetry, restrict audit record access, agree on retention, and rehearse rollback and credential rotation with synthetic data. |

The consolidated [beta security handoff](beta-security-readiness.md) identifies remaining hosted evidence and the order for applying new migrations before deployment.

## Lessons

- 2026-12-06 · Production incident: The database security merge triggered Fly deployment before DATABASE_CA_CERT was provisioned. Startup rejected the missing PEM and Fly timed out waiting for health. The operator installed the verified Supabase CA and redeployed, then reported HTTP 200 on /ready and /api/posts and passing Fly health checks.
