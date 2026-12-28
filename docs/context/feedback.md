# Feedback

Covers: supabase/migrations/20261217052547_create_feedback_table.sql, supabase/tests/feedback.sql, backend/src/app.ts, backend/src/routes/feedback/index.ts, backend/src/controllers/feedbackController.ts, backend/src/services/feedbackService.ts, backend/src/db/queries/feedback.ts, backend/src/schemas/feedback.ts, backend/src/tests/feedback/feedback.test.ts, frontend/src/app/feedback/page.tsx, frontend/src/lib/api/feedback.ts, frontend/src/components/layout/SiteFooter.tsx, frontend/src/app/user_profile/page.tsx, frontend/src/content/legal/privacy.ts, frontend/tests/feedback.spec.ts

## Current view

The feedback IP budget remains independent of comment creation, even for requests rejected before authentication.

Signed-in members open /feedback from the footer or the profile’s “Share feedback” outline link. FeedbackForm checks the displayed session against storage before sending the original bearer. It preserves failed drafts in memory and resets on success.
POST /api/feedback uses its own feedbackRateLimiter (100 requests per IP per 15 minutes) before authMiddleware. feedbackSchema accepts the six migration categories, counts 10–2,000 trimmed Unicode code points and requires a valid email exactly when consent is true.
insertFeedback supplies only five allowed values without RETURNING. A 201 receipt contains no submitted data. There is no retrieval endpoint or urgent support monitoring.
The cream fieldset uses text-card-foreground and offset focus rings. The form exposes errors through its own alert and completion through a status region.
Run the feedback Jest and Playwright suites and supabase/tests/feedback.sql against a local synthetic environment. See docs/ARCHITECTURE.md for rollout.

## Lessons
