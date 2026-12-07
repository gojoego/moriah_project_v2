# CYC project context

| Component | Covers | Doc |
| --- | --- | --- |
| Database access | backend/src/db/index.ts, backend/src/app.ts, backend/fly.toml, backend/src/tests/health.test.ts, backend/src/tests/db/connection.test.ts, supabase/config.toml, supabase/migrations/20261205000000_restrict_application_database_access.sql, supabase/tests/database_access.sql, docs/ARCHITECTURE.md | [Database access](database-access.md) |
| Deployment | .github/workflows/deploy-backend.yml, backend/scripts/deployment-check.mjs, backend/scripts/deployment-check.test.mjs, package.json, docs/ROADMAP.md | [Deployment](deployment.md) |
| Post access | backend/src/routes/posts/index.ts, backend/src/controllers/postsController.ts, backend/src/services/postsService.ts, backend/src/db/queries/posts.ts, backend/src/tests/posts/posts.getById.test.ts, frontend/src/lib/api/posts.ts, frontend/src/app/posts/[id]/edit/page.tsx, frontend/src/components/posts/PostCard.tsx | [Post access](post-access.md) |
| Verification | .cyc/config.json, .cyc/build-check.mjs, .cyc/isolated-build.mjs, .codex/hooks.json, package.json, frontend/package.json, backend/package.json, frontend/playwright.config.ts, frontend/tests, backend/src/tests, .github/workflows, frontend/next.config.ts, frontend/sentry.edge.config.ts, frontend/sentry.server.config.ts, frontend/src/instrumentation-client.ts, frontend/src/sentry-privacy.ts, frontend/scripts/* | [Verification](verification.md) |
