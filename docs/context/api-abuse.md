# API abuse prevention

Covers: backend/src/schemas/pagination.ts, backend/src/schemas/resource.ts, backend/src/db/queries/resource.ts, backend/src/routes/chat/index.ts, backend/src/routes/resource/index.ts, backend/src/middleware/rateLimit.ts, backend/src/tests/resource/resource.repository.test.ts, frontend/src/components/chat/ChatWindow.tsx

## Current view

Comment creation has its own 100-attempt IP window per 15 minutes before authentication. Comment ownership and deletion share a second instance. Public thread reads use the posts limiter.

Resource and chat search use independent per-client in-memory rate limits of 60 and 30 requests per 15 minutes. Resource queries default to 50 results, cap caller-selected limits at 100, and bound search and offset. Chat messages retain the existing length limit, and the interface provides immediate support information if the lookup fails or is throttled.

Feedback has an independent in-memory IP budget of 100 requests per 15 minutes. The general limiter still shares its counter between authentication and administration.

Authentication retains the existing general IP and account budgets without the E2E-only skip. Account keys can still be targeted to temporarily deny access, and in-memory counters are specific to each process. Confirm the trusted proxy boundary and effective limiter behavior across deployed Machines before beta. Password recovery has its own budget.

## Lessons
