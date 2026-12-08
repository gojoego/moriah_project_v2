# Deployment

Covers: .github/workflows/deploy-backend.yml, backend/scripts/deployment-check.mjs, backend/scripts/deployment-check.test.mjs, package.json, docs/ROADMAP.md

## Current view

A push to main affecting backend files or the Fly deployment workflow triggers the existing production deployment. The deploy job checks the Fly inventory for required secret names before deployment, then checks public responses after deployment. This leaves the existing CI check names in place. The workflow keeps the Fly token limited to the secret inventory and deployment steps of the main-branch job.

### Production configuration inventory

| System | Configuration |
| --- | --- |
| Fly backend startup | DATABASE_URL with no URI options or fragments, DATABASE_CA_CERT with the verified Supavisor endpoint's literal PEM CA, and JWT_SECRET. Fly sets NODE_ENV=production and PORT=4000. E2E must be off. |
| Backend feature configuration | FRONTEND_URL is the primary web origin and required for recovery links. RESEND_API_KEY and RESEND_FROM_EMAIL are needed for password recovery. BETA_ALLOWED_EMAILS enables invited signups and an empty list keeps new signups closed. SENTRY_DSN is optional monitoring. |
| Vercel frontend build/runtime | NEXT_PUBLIC_API_BASE_URL is the required HTTPS backend origin. NEXT_PUBLIC_SENTRY_DSN is optional public browser monitoring configuration. SENTRY_AUTH_TOKEN is a build-only secret used for source-map uploads when configured. Next.js supplies NODE_ENV and NEXT_RUNTIME. |
| Deployment job | FLY_API_TOKEN is a GitHub Actions secret scoped to the intended Fly app. The Fly token belongs only in trusted deployment steps. |

The preflight uses `flyctl secrets list --json`. A nonzero Fly CLI exit stops deployment with a generic diagnostic before the validator runs. The Node validator reads the completed inventory asynchronously and reports only the results of the names check. It checks names, including staged names, and cannot attest to contents, certificate trust, successful staging propagation, or Vercel configuration. Use [Database access](database-access.md#hosted-rollout-rotation-and-rollback) to verify the actual CA and DSN in an approved environment. Review feature configuration on the hosting dashboards before releasing changes that rely on it. Never inspect configuration by printing a DSN or environment dump.

### After deploy and rollback

The workflow expects 200 from /health, /ready and /api/posts?limit=1, and 401 from /api/users/me without a credential. It retries only unsuccessful checks, up to six attempts with five-second request deadlines and five seconds between attempts. It never reads response bodies, follows redirects or writes application data. A persistent mismatch fails the workflow after deployment, so an operator must check current traffic and decide whether to roll back. Public HTTP checks do not establish the version or health of every Machine.

Before release, record an approved, known-good verified-TLS image digest and matching secret configuration. If the new release fails and cannot be safely corrected, stage the compatible values through the secret store, then from backend run `flyctl deploy --remote-only --app "$FLY_APP" --image "$VERIFIED_TLS_IMAGE"`. Check Fly health, replay the deployment smoke command and confirm the database role in use. Role-only rollback can restore the last approved verified-TLS credentials on the current image. Keep RLS, revoked grants and Data API disablement in place. If no verified-TLS image and configuration are available, stop and escalate. The workflow has no automatic rollback.

### Pre-merge boundary

The existing Full Stack CI job exercises the new local checks through root npm test with synthetic inputs. It can be required in the main ruleset under its existing name, with the rest of the existing required checks kept intact. An actual Fly inventory check needs authorized Fly access and therefore stays on trusted main. A required pre-merge inventory check would need a separately protected, trusted workflow or an authorized deployment reviewer. Do not use pull_request_target to run or load PR code with production credentials. A post-merge Deploy Backend status cannot serve as a required PR check. For a protected pre-merge check, manually configure and test the ruleset and eligible deployment environment in GitHub. Manual deployment approval and staging remain roadmap work.

## Lessons

- 2026-12-06 · Production incident: The database security merge triggered Fly deployment before DATABASE_CA_CERT was provisioned. Startup rejected the missing PEM and Fly timed out waiting for health. The operator installed the verified Supabase CA and redeployed, then reported HTTP 200 on /ready and /api/posts and passing Fly health checks.
