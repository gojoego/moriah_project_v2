import * as Sentry from "@sentry/nextjs";
import { sentryPrivacy } from "./sentry-privacy";

Sentry.init({
	dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,

	enabled: process.env.NODE_ENV === "production",
	environment: process.env.NODE_ENV,

	...sentryPrivacy,
	replaysSessionSampleRate: 0,
	replaysOnErrorSampleRate: 0,
	transportOptions: { fetchOptions: { credentials: "omit" } },
});

export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;
