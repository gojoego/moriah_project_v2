import * as Sentry from "@sentry/nextjs";
import { sentryPrivacy } from "./src/sentry-privacy";

Sentry.init({
	dsn: process.env.NEXT_PUBLIC_SENTRY_DSN,

	enabled: process.env.NODE_ENV === "production",
	environment: process.env.NODE_ENV,

	...sentryPrivacy,
});
