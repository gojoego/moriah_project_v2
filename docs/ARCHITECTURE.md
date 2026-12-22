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

Resend provides transactional email delivery, including mailbox challenges for invite-only registration and password recovery.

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

Invite-only signup requires mailbox verification and legal acceptance. Login and verified signup issue database-backed bearer sessions. Protected requests check the current account, role and session version. Logout revokes the account session version before clearing browser state and returning to login. See [Authentication](context/authentication.md) for the browser storage trade-off and rollback requirements.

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
