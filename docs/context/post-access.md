
# Post access

Covers: backend/src/tests/posts/posts.getById.test.ts, backend/src/routes/posts/index.ts, backend/src/controllers/postsController.ts, backend/src/services/postsService.ts, backend/src/db/queries/posts.ts, backend/src/tests/posts/posts.getById.test.ts, frontend/src/lib/api/posts.ts, frontend/src/app/posts/[id]/edit/page.tsx, frontend/src/components/posts/PostCard.tsx, backend/src/schemas/pagination.ts, frontend/src/components/posts/PostList.tsx, frontend/src/components/posts/EditPostButton.tsx, frontend/src/types/post.ts, frontend/src/app/page.tsx, frontend/src/app/posts/page.tsx, frontend/src/app/posts/[id]/page.tsx, frontend/src/app/user_profile/page.tsx

## Current view

PostDetailPage renders CommentsSection below the cards only after the public post resolves. Comment controls use the comment ownership endpoint independently of post editing.

GET /api/posts/:postId/comments uses the existing posts budget and published-parent rules. Creation runs before that limiter with a separate budget and a parent lock. See [Comments](comments.md).

The profile’s “Share feedback” action is separate from the author post list. Feedback never enters public or author post queries.

Public post lists and detail queries filter on published status, including published posts whose author is null. A valid ID for a draft, hidden or missing post returns the same public 404, regardless of the Authorization header. Public reads set no-store at Express and fetch without caching in Next.js. Published post card detail links disable prefetch. Unpublished cards omit the public detail link and retain the owner edit action. Cancel in the editor returns to public detail for a published post and to the profile for a draft or hidden post. This governs future application responses and cannot recall content already rendered, downloaded or held by another service.

Owners load a single post for editing through the authenticated /api/posts/me/:id route. Its SQL binds the actor and post ID. Owner updates and deletes bind both values in the mutation itself. If no row changes, a published matching ID gets the existing 403 and other cases get 404. Admin list and deletion remain independent under the admin role guard.

The backend Jest suite exercises routes and SQL contracts with synthetic records. Set MA001_TEST_DB_PORT to the mapped port of a disposable PostgreSQL instance on 127.0.0.1. The fixture uses database postgres, username postgres, and synthetic password local-synthetic-only. Run `npm --prefix backend test -- --runInBand posts.getById.test.ts` with Node 24. It does not read DATABASE_URL. Never use the fixture with production or any database containing real user information. The optional database mode executes the same tests with connection-local temporary tables. Existing databases are outside this verification.

Protected owner and admin routes now also require an active account and a current session version. The post test isolates that account lookup so the route and SQL cases continue to exercise post-specific permissions. See [Authentication](authentication.md).

Public lists have a default page of 20 and accept up to 50 rows, an optional published-post cursor and an offset capped at 1000. Ordering uses creation time and ID. Public DTOs omit internal account IDs and bound list excerpts. Public pages derive edit affordances from private owner reads, and all owner mutations keep the existing server authorization.

Owners can choose to delete every remembrance with their account or retain only published posts with the account link cleared. Unpublished content is always removed during account deletion.

Public post list pages request ownership information through authenticated `POST /api/posts/me/ownership`. The endpoint accepts up to 50 displayed UUIDs and returns only matching published IDs for the current account. The client binds the read to its bearer and discards responses after a token change. It requests ownership separately for each newly displayed page.

On the public post detail page, `EditPostButton` checks ownership through authenticated `GET /api/posts/me/:id`. The backend restricts this read to the current account's own post.

The optional post SQL fixture includes a distinct administrator and session version. It creates the public audit relation in the administrative test transaction, verifies the real audit insert, and rolls back the fixture.

## Lessons
