# Account retention

Covers: backend/src/db/queries/users.ts, backend/src/controllers/usersController.ts, backend/src/services/usersService.ts, backend/src/routes/users/index.ts, backend/src/schemas/users.ts, backend/src/tests/users/users.me.test.ts, frontend/src/components/profile/DeleteAccountForm.tsx, frontend/src/app/user_profile/page.tsx, frontend/src/lib/api/users.ts, frontend/tests/auth/delete-account.spec.ts, supabase/migrations/20261208002000_delete_own_account.sql, supabase/tests/account_deletion.sql, frontend/src/contexts/AuthContext.tsx, frontend/src/types/auth.ts, supabase/tests/comments.sql

## Current view

The comment foreign keys cascade on post and author deletion. Anonymous preservation keeps other people’s comments on preserved posts and removes the departing user’s comments everywhere.

Deleting a user cascades to private feedback submitted through “Share feedback” and optional contact details regardless of the public remembrance retention choice.

Account owners confirm their current password and explicitly choose to delete all remembrances or retain published posts without the account association. Hidden posts and drafts are always deleted. The backend derives identity from the current verified bearer and never accepts a caller-supplied account ID. Per-IP and per-account budgets constrain password confirmation. The deletion form submits the bearer tied to the displayed profile response and requires a profile reload if the current browser token differs.

The PostgreSQL transaction invalidates login sessions by deleting the account, keeps other accounts untouched, and clears author links on preserved posts through the existing foreign key. Preserved text remains public and may still identify people named or described in the content. A failed last-administrator guard rolls back the entire operation. Backups, archived copies, and copies already received by readers are outside immediate deletion. Hosted backup retention and operator procedure still require confirmation before beta.

## Lessons
