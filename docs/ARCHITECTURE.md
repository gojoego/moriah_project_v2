# The Moriah Project — Architecture

## 1. Overview

The Moriah Project uses a decoupled full-stack architecture consisting of a Next.js frontend, an Express REST API, and a PostgreSQL database hosted through Supabase.

The architecture prioritizes maintainability, security, separation of concerns, accessibility, and affordable infrastructure.

## 2. System Components

### Frontend

- Next.js App Router
- React
- TypeScript
- Tailwind CSS
- shadcn/ui
- Hosted on Vercel

Responsibilities:

- User interface and navigation
- Authentication flows
- Memorial post presentation
- Form handling
- User profile management
- Administrative interfaces
- Communication with the backend API

### Backend

- Node.js 24 LTS
- Express
- TypeScript
- Zod
- PostgreSQL client

Hosted on Fly.io.

Responsibilities:

- REST API endpoints
- Authentication and authorization
- Input validation
- Application business logic
- Database operations
- Password recovery
- Administrative operations

### Database

PostgreSQL hosted through Supabase.

Responsibilities:

- Persistent application data
- Referential integrity
- User and memorial post records
- Database constraints and indexes
- Schema management through migrations

Database access is managed by the backend. Privileged database credentials must not be exposed to the frontend. Express connects with pg and owns end-user authorization. See [Database access](context/database-access.md) for the shared runtime role, SQL grants, TLS requirements and hosted rollout.

### Transactional Email

Resend provides transactional email delivery, including mailbox challenges for registration and password recovery.

## 3. System Diagram

```mermaid
flowchart TD
    User[Web Browser]
    FE[Next.js - Vercel]
    BE[Express API - Fly.io]
    DB[(Supabase PostgreSQL)]
    Email[Resend]

    User -->|HTTPS| FE
    FE -->|REST API| BE
    BE -->|SQL| DB
    BE -->|Email API| Email
```

## 4. Authentication and Authorization

The application uses JWT-based authentication.

Signup requires mailbox verification and legal acceptance. Login and verified signup issue database-backed bearer sessions. Protected requests check the current account, role and session version. Logout revokes the account session version before clearing browser state and returning to login. See [Authentication](context/authentication.md) for the browser storage trade-off and rollback requirements.

Registration is database-backed and defaults to invite only. The public code endpoint always returns 202 for valid email syntax, subject to rate limits. Ineligible final submissions return the same error as invalid proof. [Signup access](context/signup-access.md) describes concurrency, deployment and rollback.

| Admin API | Behavior |
| --- | --- |
| GET `/api/admin/signup-access?offset=0` | Current mode, up to 25 approved entries with ID and email ordered by email, and `hasMore`. |
| PATCH `/api/admin/signup-access` | Set `mode` to `open`, `invite_only` or `closed`. Returns 204. |
| POST `/api/admin/signup-access/emails` | Approve a normalized `email`. Returns 201 or 409 for an existing approval. |
| DELETE `/api/admin/signup-access/emails/:id` | Remove by approval UUID. Returns 204 or 404. |

The routes require a current administrator and return no-store responses. The admin page is at `/admin/signup-access`. Approved addresses stay out of public endpoints, URLs and audit records.

Authentication responsibilities include:

- User registration
- Credential verification
- Token issuance
- Token validation
- Protected API routes
- Password recovery

Authorization is enforced by the backend using user roles and resource ownership. Administrative mutations produce protected audit rows, and PostgreSQL protects the last administrator. Account owners can delete their account and choose whether published posts remain publicly visible without the account association. See [Beta security readiness](context/beta-security-readiness.md) for verification and rollout.

User roles include:

- User
- Moderator
- Administrator

Frontend authorization checks improve user experience but are not a substitute for backend authorization.

## 5. Password Recovery

The password recovery workflow uses securely generated, expiring reset tokens.

Only token hashes are stored in the database.

Reset links are delivered through Resend.

Password reset tokens must be invalidated after successful use.

## 6. Data Model

### Users

Stores account information, authentication credentials, display names, roles, and password recovery metadata.

### Posts

Stores memorial reflections, author relationships, background information, publication status, and timestamps.

Each post belongs to a user.

```mermaid
erDiagram
    USERS ||--o{ POSTS : authors
```

Database migrations are the authoritative source for table definitions, constraints, and indexes.

## 7. API Design

The backend exposes RESTful endpoints organized around application resources.

Primary API domains:

- Authentication
- Users
- Posts
- Administration

API handlers are responsible for input validation, authentication, authorization, and appropriate HTTP responses.

## 8. Security Architecture

Security controls include:

- Password hashing
- JWT authentication
- Role-based access control
- Resource ownership verification
- Input validation
- Parameterized SQL queries
- CORS configuration
- Security headers
- Rate limiting
- Environment-based secret management

See SECURITY.md for security policies.

## 9. Deployment Architecture

### Production

- Frontend: https://moriahproject.org
- Backend: https://moriah-project-api.fly.dev
- Database: Supabase PostgreSQL
- Email delivery: Resend

### Local Development

Local frontend and backend services communicate using environment-specific configuration.

Development and test environments should be isolated from production data.

## 10. Continuous Integration

GitHub Actions provides automated validation, including:

- TypeScript validation
- Automated testing
- Build verification
- Security analysis through CodeQL

## 11. Testing Strategy

Backend tests use Jest and Supertest. [Playwright](../frontend/playwright.config.ts) runs browser tests in Chromium, Firefox, and WebKit.

The testing strategy covers:

- API endpoint behavior
- Authentication
- Authorization
- Input validation
- Application error handling

The browser suite covers sign-up, login, logout, and support chat interactions, including resource requests and crisis messaging. Each Playwright job in the [CI workflow](../.github/workflows/ci.yml) uses its own local Supabase instance with seeded test data. The chat specs mock API responses. See the [verification guide](context/verification.md#service-dependent-verification) for local prerequisites and the database reset behavior.

Future improvements include broader integration and browser coverage.

## 12. Architectural Constraints

- Minimize recurring infrastructure costs.
- Maintain separation between frontend and backend responsibilities.
- Protect sensitive user information.
- Prefer existing infrastructure before introducing new services.
- Avoid unnecessary architectural complexity.
- Maintain accessibility and community safety.

## 13. Future Architecture Improvements

- Infrastructure as code using Terraform
- Application monitoring and alerting
- Expanded end-to-end testing
- Improved authentication state management
- Progressive Web App capabilities
- Improved backup and recovery procedures

## 14. Source of Truth

This document describes the intended system architecture.

Application source code, database migrations, deployment configuration, and CI workflows are authoritative for implementation details.

Update this document when significant architectural changes are introduced.

### Private feedback

The authenticated Next.js page at `/feedback` submits to `POST /api/feedback`.
Express verifies the current session, applies the existing rate limit and validates the payload with Zod.
Only the account ID from that session and the validated category, message and contact preferences reach the insert.
The application has no feedback read path. Account deletion removes feedback even when public remembrances are retained.

Apply `20261217052547_create_feedback_table.sql` before deploying the API, then deploy the frontend.
Verify the restricted grants and RLS before enabling submissions.
To roll back, revert the frontend and API in that order and retain the table to preserve submissions.

### Remembrance comments

| Endpoint | Contract |
| --- | --- |
| POST `/api/comments/previews` | Public, no-store. Send `{ "postIds": [...] }` with 1–20 story UUIDs. Returns a map keyed by story ID with `{ comments, hasMore }`. Stories without visible comments and unavailable stories are omitted. |
| GET `/api/posts/:postId/comments` | Public, no-store. Returns an array of published comments on a published post, oldest first. An empty page returns `[]`. |
| POST `/api/posts/:postId/comments` | Bearer required. Send only `{ "content": "..." }` with 1–2,000 Unicode characters after trimming. Returns 201 with the published comment. |
| POST `/api/comments/me/ownership` | Bearer required. Send `{ "ids": [...] }` with 1–50 comment UUIDs. Returns an array of visible IDs belonging to the current account. |
| DELETE `/api/comments/:commentId` | Author only, including hidden comments on a published parent. Returns 204. |
| PATCH `/api/admin/comments/:commentId/status` | Admin only. Send `{ "status": "hidden" }` or `{ "status": "published" }`. Returns 204 even if unchanged. |

Each public comment contains only `id`, `author_name`, `content` and `created_at`. Render content as plain text.
Pages default to 20 rows. Use `limit` from 1 to 50 and either `offset` from 0 to 1,000 or the last row's `after` (ID) and `afterCreatedAt` (unchanged UTC timestamp, including microseconds). Do not round the timestamp through a JavaScript Date.
Clear ownership on session changes and refresh it after mutations. Public rows contain no account IDs.
Expect 400 for invalid input, 401 for missing or expired credentials on protected routes, 403 for non-admin moderation, 404 for unavailable targets or another author's deletion, and 429 for throttling.
Creation has a separate per-IP budget of 100 attempts per 15 minutes per process.

Apply `20261228013427_create_comments_table.sql` then `20261228020000_allow_comment_audit_actions.sql` before deploying the API.
The second migration permits two new audit actions without changing grants. Schedule for the table lock needed to validate the check.
Roll back the API first. Keep the additive schema and audit history in place, since the previous constraint rejects recorded comment events.

#### Inline comments on Stories

Each feed page requests one public preview batch. A lateral query selects up to three published rows per published story in chronological order. The API returns the first two and uses the third to set `hasMore`. The count shows a lower bound while more pages may exist. Expanding a thread uses the existing cursor endpoint for that story.

Signed-in readers make one ownership lookup for up to 40 preview IDs per batch. The thread shares creation, confirmation, deletion, moderation and session handling with the detail page. Loading more stories preserves open drafts. The home and profile lists keep their original cards.

Deploy the preview endpoint before the Stories client. Roll back the client first. This change requires no new migration or configuration.

#### Comments on the detail page

The server-rendered remembrance mounts a client comments section below its cards. Visitors can read the public thread and follow the sign-in link. Members post plain text and can permanently delete their own displayed comments after confirmation. Administrators can hide visible comments. There is no hidden-comment list or restoration UI.

The client requests 20 rows at a time and uses the last server row as its cursor, even when a newly posted comment is already visible. It merges subsequent pages by ID. Ownership checks use batches of at most 50 IDs and run again after successful changes. Session changes discard the old thread state, including drafts and ownership. A failed submission in the same session preserves the draft.
