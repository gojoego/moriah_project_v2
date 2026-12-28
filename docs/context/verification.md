# Verification

Covers: docs/context/verification.md, .cyc/config.json, .cyc/build-check.mjs, .cyc/isolated-build.mjs, .codex/hooks.json, package.json, frontend/package.json, backend/package.json, frontend/playwright.config.ts, frontend/tests, backend/src/tests, .github/workflows, frontend/next.config.ts, frontend/sentry.edge.config.ts, frontend/sentry.server.config.ts, frontend/src/instrumentation-client.ts, frontend/src/sentry-privacy.ts, frontend/scripts/*, supabase/tests/admin_safeguards.sql, supabase/tests/account_sessions.sql, supabase/tests/account_deletion.sql, supabase/tests/feedback.sql, backend/src/tests/comments/comments.test.ts, backend/src/tests/comments/comments.integration.test.ts, supabase/tests/comments.sql

## Current view

Run `cd frontend && npx playwright test comments.spec.ts --workers=1` with the local seeded E2E service and comments table. Each worker signs in once. Each test creates and removes its own synthetic remembrance. Keyboard confirmation checks focus after deletion. Member creation and deletion use real endpoints after simulated failures. Browser fixtures verify page-only ownership IDs, full 50/10 batches after hiding, session refresh on ownership and posting 401s, and protection against delayed responses after bearer replacement.

Root Jest checks comment cursor validity before SQL. Its IP isolation check uses one loopback listener for the entire burst. For real SQL, use a fresh disposable PostgreSQL 17 container on a random loopback port with database comments_test, user postgres and fixture password synthetic. Create NOLOGIN roles anon, authenticated and service_role and apply all migrations in order.
Run supabase/tests/comments.sql and supabase/tests/admin_safeguards.sql with psql as the fixture owner. Run `COMMENTS_TEST_PORT=<port> npm --prefix backend test -- --runInBand comments.integration.test.ts` and discard the container afterwards. The opt-in suite seeds synthetic accounts, uses moriah_app for API calls, deliberately blocks audit writes and observes concurrent post changes.

Locate the profile link by its accessible name “Share feedback”. Scope feedback validation assertions to the form because the Next.js route announcer also uses an alert.
Run supabase/tests/feedback.sql with psql as a local administrator able to SET ROLE moriah_app. It rolls back a synthetic insert and account deletion after checking effective grants and RLS. The feedback Jest suite checks the API contract. frontend/tests/feedback.spec.ts uses a seeded local login and retries a simulated failure against the real API.

The feedback Jest suite exhausts the feedback IP budget and checks that logout and admin stats still reach authentication with 99 and 98 general requests remaining.

The Playwright logout case checks server revocation by replaying a retired bearer against the disposable E2E backend.

The [CI workflow](../../.github/workflows/ci.yml) runs Full Stack CI on pull requests to `main` and the Playwright matrix on pull requests and pushes to `main` and `master`. Both jobs read Node.js 24 LTS from [`.nvmrc`](../../.nvmrc). Use the same Node major for CYC and local development. The Fly.io Dockerfile uses Node 24 on Debian Bookworm Slim, and the frontend's `engines.node` selects Node 24.x on Vercel. From the repository root, `npm run check` is the quick local type and lint pass. The separate CYC commands give each check its own result.

| CYC check | Existing command | Coverage and prerequisites |
| --- | --- | --- |
| Typecheck | `node .cyc/isolated-build.mjs typecheck` | Runs the existing `npm run typecheck` in a temporary source snapshot without local dotenv files or stale Next.js validators. Requires npm registry access. |
| Lint | `npm run lint` | Frontend and backend ESLint rules. |
| Backend and Sentry tests | `npm run test` | Full backend Jest and Supertest suite. Supertest needs loopback socket binding. Existing fixtures and mocks cover database and email boundaries without service credentials. Use a shell without production environment variables. |
| Build | `node .cyc/isolated-build.mjs` | Installs locked frontend and backend dependencies in a temporary source snapshot and runs the existing guarded Next.js and backend build. Requires npm registry and Google Fonts access. |

### Fresh-clone CYC setup

From the repository root, restore the ignored CYC engine and skills before opening the first Codex session for the clone or running onboarding.

```sh
npx cyc-stack@0.11.0 init --hosts codex --dry-run
npx cyc-stack@0.11.0 init --hosts codex
```

Review the dry run before installing. The installer uses the committed ownership manifest to preserve project configuration and recognize the existing hooks. After installation, open Codex and review the hooks through its normal trust controls. The hooks need the restored engine, and the application dependency installs below do not restore it.

### Credential-free local verification

Run `node .cyc/isolated-build.mjs` for the build or add `typecheck` for the typecheck. Both read the current root package files, frontend and backend, and build guard using Git's tracked and non-ignored file list. The launcher copies working-tree contents, including staged and unstaged edits and new non-ignored files, and skips deleted files. The snapshot excludes dotenv files, common credential and tool configuration files, dependencies, and generated output. Selected inputs must be regular files without symlink components. Keep credentials out of regular source files.

Each invocation uses a minimal environment, temporary home, and npm's standard cache shared between its two installs. The launcher removes these temporary files on completion. On interruption, it attempts to terminate the process tree first. If termination fails, it reports the retained directory for cleanup after the child processes have stopped. The existing guard checks the snapshot before building and sets the localhost API URL. Sentry uploads belong to a separate credentialed environment.

For the full onboarding suite, use a credential-free Git checkout containing the changes under verification and complete the [CYC setup above](#fresh-clone-cyc-setup). Lint and repository tests run in that checkout and use its installed dependencies. Install from the checked-in lockfiles when preparing that checkout.

```sh
npm ci
npm --prefix frontend ci
npm --prefix backend ci
node .cyc/engine/bin/cyc.mjs onboard --verify
```

`npm run ci:local` uses `npm install` and invokes the raw build. Use the CYC commands above for credential-free verification.

### Service-dependent verification

- `npm run test:e2e` resets the local Supabase database at `127.0.0.1:54322` and loads `supabase/seed.e2e.sql` before starting Playwright. Use a disposable local Supabase stack, its container runtime, the Supabase CLI, `psql`, Playwright browser binaries, and isolated frontend and backend `.env.e2e` files with synthetic credentials. The [CI workflow](../../.github/workflows/ci.yml) defines the Playwright environment and covers Chromium, Firefox and WebKit. Playwright can reuse servers on ports 3000 and 4000 outside CI. Keep both ports free before the run, or use CI mode to prevent server reuse.
- In local `backend/.env.e2e`, include `e2e-signup-chromium@moriahproject.org`, `e2e-signup-firefox@moriahproject.org`, and `e2e-signup-webkit@moriahproject.org` in the comma-separated `BETA_ALLOWED_EMAILS` value, as CI does. The signup spec uses a fixed address for each browser, and the API enforces the invite list during E2E runs. Restart any reused backend after changing the file.
- [CodeQL](../../.github/workflows/codeql.yml) runs in GitHub Actions and publishes security results with `security-events: write`. [Backend deployment](../../.github/workflows/deploy-backend.yml) uses Fly.io credentials and is outside CYC verification.
- Keep production database URLs, real accounts, deployment credentials and populated dotenv files out of verification. Follow [SECURITY.md](../../SECURITY.md) for test data and credential handling.

### Codex hooks

`.codex/hooks.json` declares `UserPromptSubmit` and `Stop`. Run `node .cyc/engine/bin/cyc.mjs onboard` for read-only installation and live host observations. After reviewing and trusting the project hooks in Codex, start a fresh session and verify prompt and completion observations separately. Run `node .cyc/engine/bin/cyc.mjs onboard --verify` from a credential-free checkout to execute the configured checks and record diagnostics.

**Known upstream limitation in CYC 0.11.0.** Project delivery mode injects the session ID but omits the per-request token required by native onboarding. The project observed live `UserPromptSubmit` through the injected project-formatting context and matching prompt timestamp in the session state. The maintainer independently confirmed successful `Stop` execution through the matching runtime state. These observations establish that both hooks ran. Native onboarding additionally requires the injected token and the accepted Stop decision for the same request and configuration.

A passing verification receipt attests to the configured commands on the covered source and configuration. Native onboarding can still exit 1 with `request-token-required` in a trusted project-mode session or `host-required` in a standalone verification checkout. The documented post-turn check uses the same request's injected token after Stop accepts the reply and before another prompt replaces its state. Default CYC delivery mode injects the token and applies its own reply and review-packet rules. The native check and verification receipt are bound to configuration, so observations collected in default mode cannot certify project mode after switching back.

Revisit this limitation when an upstream CYC release exposes a supported request identity in project delivery mode, or when native readiness becomes an integration requirement. Qualify the candidate in a trusted Codex session with project delivery enabled. Confirm the prompt identity, the accepted Stop for the same request, the current verification receipt, and the CLI exit code.

### Frontend Sentry privacy

The browser, Next.js Node server, and edge Sentry 11 initializers share an error-only policy. Automatic sensitive collection is disabled. The transport reconstructs exception envelopes with a generic message, standard error type, release metadata when available, and recognized compiled chunk locations (including Next.js SDK-normalized server and edge paths) and their matching source-map debug IDs. It drops attachments and all other envelope types. Performance traces, distributed trace propagation, breadcrumbs, structured logs, and replay are intentionally disabled. Rich exception messages and full stack frames are unavailable. The backend has a separate [error-only policy](backend-telemetry.md) verified through its Jest synthetic transport recorder.

From the repository root on Node 24, run `npm run test:sentry-privacy` after installing locked frontend dependencies. The root `npm test` runs it after backend Jest, so the existing CYC `backend-test` command also runs it. The Node test uses an ephemeral loopback receiver. Edge and browser SDK entrypoints use synthetic fetch receivers under Node. Each fixture runs in a separate child with a minimal environment, and an assertion failure yields a nonzero exit.

The test verifies that outgoing Sentry envelopes contain a sanitized exception, a compiled chunk location and matching debug ID, without synthetic sensitive values or non-error telemetry. It does not verify hosted ingestion, alerting, or source-map symbolication. Full Stack CI already invokes root `npm test` after installing both dependency trees, so it picks up this check once without a workflow change. Keep it in that job. If Jest is split into a separate CI command later, add `npm run test:sentry-privacy` as its own step there.

The MA-001 post access regression runs with root npm test. See [Post access](post-access.md) for the optional disposable PostgreSQL mode and its fixture boundary.


For database permission and verified TLS regressions, see the disposable PostgreSQL procedure in [Database access](database-access.md#local-verification). Root npm test also checks readiness routing, pool timeouts, and production and fixture DSN validation without external services. Run the focused suites with `npm --prefix backend test -- --runInBand health.test.ts connection.test.ts`. Both suites existed at the implementation run start and are used as the baseline proof selectors.


Deployment checks run as part of root npm test. Use `npm run test:deployment` for the synthetic inventory, delayed subprocess input, Fly failure handling, full Fly setup action commit SHA, workflow order and smoke retry tests. See [Deployment](deployment.md) for the trusted main workflow and manual configuration boundaries.


Use the [production verification checklist](deployment.md#production-verification) for an authorized release. The public workflow smoke cannot verify authenticated logout or revoked-token rejection. For a restricted-role cutover, run both database regressions after applying migrations in order and follow the [cutover runbook](database-access.md#hosted-rollout-rotation-and-rollback).

Account session and JWT route tests run inside root npm test. Apply migrations and run `supabase/tests/account_sessions.sql` against disposable PostgreSQL to verify the security-change trigger and logout comparison using the runtime role.

The Playwright signup scenario uses a loopback synthetic Resend endpoint, including in the browser matrix. It starts a fresh backend and checks delivery of a synthetic code before signup. Use an isolated checkout and disposable database. Run `supabase/tests/signup_verification.sql` after all migrations for restricted-role challenge expiry, mailbox binding, consumption and client-role access checks.

Run the post visibility, resource repository and authentication runtime suites on Node 24 for public field filtering, pagination caps, resource request budgets and auth account limits. The optional disposable post database mode exercises SQL and visibility without accessing hosted data.

The reset browser case checks no-referrer, no-store, and removal of a synthetic fragment credential from the active URL. Hosted response headers and email-link rewriting remain operator checks.

The current browser session transport is documented in [Authentication](authentication.md#browser-session-transport). Session tests verify database-backed authorization and replay rejection. A future cookie cutover also needs credentialed-origin, CSRF, and browser lifecycle tests.

Run the administrative authorization suite and `supabase/tests/admin_safeguards.sql` against a disposable database. The session SQL fixture seeds a second administrative account before testing demotion.

Use the profile Jest suite, account deletion browser case, and `supabase/tests/account_deletion.sql` on a disposable database to verify ownership, the explicit preservation choice and revoked access.

Final beta verification combines the four configured CYC checks, disposable PostgreSQL regression files and the full browser matrix. Status and hosted limits are tracked in [Beta security readiness](beta-security-readiness.md).

Set `MA001_TEST_DB_PORT` only for the synthetic loopback PostgreSQL instance when running the post access and password-reset Jest suites. The post fixture rolls back its audit table and the reset suite uses a uniquely named schema that it removes on completion.

The account deletion browser case also checks that changing the stored token while the old profile is displayed requires reload and sends no deletion request.

The signup case holds local Next.js scripts until server-rendered email and display name inputs are verified disabled. It then releases scripts and completes the existing mailbox signup flow.

## Lessons

- 2026-12-01 · CYC setup: A stale Next.js route validator can make type checking fail after a route rename. Use a clean verification checkout to distinguish generated output from a source error.
