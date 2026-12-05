# Post access

Covers: backend/src/routes/posts/index.ts, backend/src/controllers/postsController.ts, backend/src/services/postsService.ts, backend/src/db/queries/posts.ts, backend/src/tests/posts/posts.getById.test.ts, frontend/src/lib/api/posts.ts, frontend/src/app/posts/[id]/edit/page.tsx, frontend/src/components/posts/PostCard.tsx

## Current view

Public post lists and detail queries filter on published status, including published posts whose author is null. A valid ID for a draft, hidden or missing post returns the same public 404, regardless of the Authorization header. Public reads set no-store at Express and fetch without caching in Next.js. Post card detail links disable prefetch. This governs future application responses and cannot recall content already rendered, downloaded or held by another service.

Owners load a single post for editing through the authenticated /api/posts/me/:id route. Its SQL binds the actor and post ID. Owner updates and deletes bind both values in the mutation itself. If no row changes, a published matching ID gets the existing 403 and other cases get 404. Admin list and deletion remain independent under the admin role guard.

The backend Jest suite exercises routes and SQL contracts with synthetic records. Set MA001_TEST_DB_PORT only for a disposable PostgreSQL instance bound to loopback with synthetic credentials. The optional database mode executes the same tests with connection-local temporary tables. Existing databases are outside this verification.

## Lessons
