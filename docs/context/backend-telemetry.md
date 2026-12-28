# Backend telemetry

Covers: backend/src/app.ts, backend/src/instrumentation.ts, backend/src/middleware/requestId.ts, backend/src/middleware/requestLogger.ts, backend/src/services/email.ts, backend/src/tests/telemetry/privacy.test.ts

## Current view

Comments routes use the request metadata logger and generic Express error handler. Keep comment content and SQL diagnostics out of telemetry.

Feedback submission replaces database exceptions with a static error before forwarding to the global handler, so row diagnostics never reach logs or Sentry.

Production Sentry uses the existing backend SDK in error-only mode. Automatic integrations, breadcrumbs, logs, traces, and trace propagation are off. The transport reconstructs an exception envelope from an SDK event ID and timestamp with a fixed exception label. It discards stack contents, request data, attachments, user data, and every other signal. Error details, individual request correlation in Sentry, and source locations are unavailable. Routine failures remain visible through local service diagnostics and response statuses.

HTTP responses use generic errors for unknown routes and malformed or oversized JSON. Request logs contain a generated correlation ID, HTTP method, status, and duration. They omit URL paths, queries, and account identities. Mail-provider errors use a fixed diagnostic. If response headers have already been sent, Express receives a generic error.

Run `npm --prefix backend test -- --runInBand auth.runtime.test.ts privacy.test.ts` on Node 24 to exercise synthetic request markers and the backend SDK transport. The privacy test uses an in-process recorder. Hosted ingestion and alert behavior still require operator verification.

## Lessons
