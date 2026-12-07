# Authentication

Covers: backend/src/utils/jwt.ts, backend/src/middleware/auth.ts, backend/src/types/auth.ts, backend/src/db/queries/users.ts, backend/src/services/authService.ts, backend/src/controllers/authController.ts, backend/src/routes/auth/index.ts, backend/src/tests/admin/admin.auth.test.ts, backend/src/tests/posts/posts.getById.test.ts, backend/src/tests/users/users.me.test.ts, frontend/src/contexts/AuthContext.tsx, frontend/src/components/auth/LogoutForm.tsx, frontend/src/lib/api/auth.ts, frontend/src/types/auth.ts, frontend/tests/auth/logout.spec.ts, supabase/migrations/20261207000000_revoke_account_sessions.sql, supabase/tests/account_sessions.sql

## Current view

Login and invite-gated signup issue 24-hour HS256 bearer tokens containing the account UUID, session version and registered JWT claims. Verification requires the fixed issuer moriah-api and audience moriah-web. Protected routes load the active account and its current role from PostgreSQL and reject a missing account or stale session version. Tokens from before this release require sign-in again. The browser still stores its bearer token locally. Moving authentication to HttpOnly cookies is deferred.

The migration adds an account session version and rotates it in the same database update as a password or role change. POST /api/auth/logout rotates the matching account version and signs out every device. Its conditional update prevents a delayed logout from revoking a newer version. On a server or network error the UI reports that sign-out failed so the user can retry. Account deletion invalidates all sessions by removing the account row. Requests already authorized and in flight can finish. Each authenticated request needs a database account lookup and bearer credentials remain exposed to scripts running in the browser before expiration or revocation.

The Playwright logout case waits for server revocation, checks browser sign-out, and verifies the retired bearer returns HTTP 401.

### Deployment

Apply the session migration after the database access migration and before releasing the backend. It adds a UUID default and backfills existing rows, so allow for an exclusive table lock. Run it with the migration role. It grants the existing moriah_app role only the added column access needed for token issuance, validation and revocation. Keep the configured JWT_SECRET and verified database TLS configuration. No new secrets or dependencies are required.

Coordinate backend and frontend rollout and avoid serving the old backend after cutover. Old backend code does not enforce session versions. A rollback must preserve revocation semantics, so use an approved compatible release or roll forward. Validate in staging with synthetic login, logout, password reset and role changes before rollout. Run the SQL regression only against a disposable database after applying all migrations.

## Lessons
