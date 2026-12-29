# Authentication

Covers: docs/context/authentication.md, backend/src/utils/jwt.ts, backend/src/middleware/auth.ts, backend/src/types/auth.ts, backend/src/db/queries/users.ts, backend/src/services/authService.ts, backend/src/tests/auth/auth.signup.test.ts, backend/src/schemas/auth.ts, backend/src/services/email.ts, backend/src/types/user.ts, backend/src/controllers/authController.ts, backend/src/routes/auth/index.ts, backend/src/tests/admin/admin.auth.test.ts, backend/src/tests/posts/posts.getById.test.ts, backend/src/tests/users/users.me.test.ts, frontend/src/contexts/AuthContext.tsx, frontend/src/components/auth/LogoutForm.tsx, frontend/src/lib/api/auth.ts, frontend/src/types/auth.ts, frontend/tests/auth/logout.spec.ts, frontend/src/app/auth/signup/page.tsx, frontend/tests/auth/signup.spec.ts, supabase/migrations/20261207000000_revoke_account_sessions.sql, supabase/tests/account_sessions.sql, backend/src/middleware/rateLimit.ts, backend/src/schemas/passwordReset.ts, backend/src/tests/auth/auth.pwreset.test.ts, frontend/next.config.ts, frontend/src/components/auth/ResetPasswordForm.tsx, backend/src/routes/users/index.ts, frontend/src/lib/api/users.ts, frontend/src/components/profile/DeleteAccountForm.tsx, frontend/src/app/user_profile/page.tsx, frontend/tests/auth/delete-account.spec.ts, frontend/src/lib/api/comments.ts, frontend/src/components/comments/CommentsSection.tsx

## Current view

CommentsSection compares the context bearer with storage, subscribes to storage and focus changes, and isolates thread state by session and post. Comment API requests use the initiating bearer and reject mismatches before sending. Ownership and mutation 401s show the sign-in invitation and call refreshUser only if the initiating token is still stored. AuthContext guards late refreshes by request version and token.

Comment creation, ownership and deletion take identity from authMiddleware. Moderation uses the admin router and verifies the role and session again in the audit statement.

The “Share feedback” link beside Log Out opens /feedback. The form checks the stored bearer against the displayed session before sending, and the API resolves the active account through authMiddleware.

Authentication and administration share the general IP limiter. Feedback uses the same settings with an independent counter.

Login and verified signup issue 24-hour HS256 bearer tokens containing the account UUID, session version and registered JWT claims. Verification requires the fixed issuer moriah-api and audience moriah-web. Protected routes load the active account and its current role from PostgreSQL and reject a missing account or stale session version. Tokens from before this release require sign-in again. The browser still stores its bearer token locally. Moving authentication to HttpOnly cookies is deferred.

The migration adds an account session version and rotates it in the same database update as a password or role change. POST /api/auth/logout rotates the matching account version and signs out every device. Its conditional update prevents a delayed logout from revoking a newer version. On a server or network error the UI reports that sign-out failed so the user can retry. Account deletion invalidates all sessions by removing the account row. Requests already authorized and in flight can finish. Each authenticated request needs a database account lookup and bearer credentials remain exposed to scripts running in the browser before expiration or revocation.

The Playwright logout case waits for server revocation, checks browser sign-out, and verifies the retired bearer returns HTTP 401.

All signup requires a mailbox challenge before account creation. The [database policy](signup-access.md) applies only to new registrations. `POST /api/auth/signup/code` sends an opaque code through the existing Resend sender only for an eligible address without an account. The database stores its SHA-256 digest with a 30-minute deadline and allows at most one new challenge per mailbox per minute. Signup rechecks the current mode and approval before consuming proof and requires current legal acceptance. Denied final attempts use the same HTTP 400 as invalid or expired proof. PostgreSQL consumes the email-bound code in the same statement that creates the account, so concurrent requests cannot reuse it. Successful signup and existing login continue to issue session-aware tokens. The signup-code endpoint returns the same HTTP 202 on provider failure and for ineligible addresses, with a 300 ms minimum response time and fixed internal diagnostics. Delivery is awaited, so provider delays above the floor remain observable. Fully decoupling timing while retaining delivery across process restarts requires a durable queue or outbox. A failed delivery can still require waiting for the one-minute cooldown.

### Browser session transport

The app currently sends explicit Authorization headers from browser storage. Script running on the frontend origin can read and replay that bearer until expiry or server revocation. The current validation and logout controls limit stale-token use, but cannot stop a live token from being stolen through XSS or unsafe third-party scripts. Retain server revocation and keep credentials out of diagnostics.

HttpOnly cookies are deferred. Current frontend origins include custom domains and Vercel, while the API can be served from the separate Fly origin. A direct switch would depend on cross-site cookie handling, change CORS credentials and make ambient credentials available to browser requests. Before switching, agree on same-site routing, enforce CSRF and explicit origin checks for state changes, and verify cookie attributes, preview environments and logout/replay behavior across the browser matrix. Make that change as a separate rollout.

### Deployment

Apply the session migration after the database access migration and before releasing the backend. It adds a UUID default and backfills existing rows, so allow for an exclusive table lock. Run it with the migration role. It grants the existing moriah_app role only the added column access needed for token issuance, validation and revocation. Keep the configured JWT_SECRET and verified database TLS configuration. No new secrets or dependencies are required.

Apply the signup challenge migration after the session migration, before deploying the matching backend and frontend. Verify the existing Resend key and sender are configured for the backend.

Coordinate backend and frontend rollout and avoid serving the old backend after cutover. Old backend code does not enforce session versions. A rollback must preserve revocation semantics, so use an approved compatible release or roll forward. Validate in staging with synthetic login, logout, password reset and role changes before rollout. Run the SQL regression only against a disposable database after applying all migrations.

Password-reset and signup email delivery failures use fixed provider diagnostics so recipient and verification details stay out of application logs.

Account rate limits now apply to browser test traffic as well. Existing IP and account caps still apply to login and password recovery. See [API abuse prevention](api-abuse.md) for residual lockout and topology limits.

New passwords are capped at 72 UTF-8 bytes. Login performs a bcrypt comparison for unknown accounts and rejects overlong legacy credentials, which can be recovered through password reset. Password recovery uses a generic response even when mail delivery fails. Its timing floor reduces simple differences, but slow provider responses may still be observable. Reset links carry the credential in a URL fragment, and the browser clears it after reading. Old query links remain supported during their validity period. Authentication routes and protected API responses send no-store.

Administrator mutations retain current-role and current-session checks. The database protects the last administrator from demotion or deletion.

Account deletion requires a valid bearer and the account password, then removes the account to invalidate every session.

The profile retains the bearer used for its authenticated profile read and submits account deletion with that bearer. A storage mismatch requires reloading the profile.

The post regression fixture uses a matching synthetic administrator session for the database-authorized mutation. Claims alone do not authorize that operation.

The reset regression can use disposable PostgreSQL to hold both successful prechecks before either request attempts redemption. The conditional update clears the token and exactly one request succeeds.

The server-rendered signup fieldset stays disabled until React attaches its controls. This prevents people using fast input or a slow connection from losing entries during hydration.

## Lessons
