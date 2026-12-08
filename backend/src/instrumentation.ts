import * as Sentry from "@sentry/node";

export const errorOnlyTelemetry = {
    defaultIntegrations: false,
    sendDefaultPii: false,
    enableLogs: false,
    tracesSampleRate: 0,
    tracePropagationTargets: [],
    sendClientReports: false,
    maxBreadcrumbs: 0,
    integrations: [{
        name: "MoriahBackendErrorOnly",
        setup(client) {
            const transport = client.getTransport();
            if (!transport) return;
            const send = transport.send.bind(transport);

            transport.send = (envelope) => {
                const item = envelope[1].find(([header]) => header.type === "event");
                const payload = item?.[1];
                if (!payload || typeof payload !== "object" || !("exception" in payload)) {
                    return Promise.resolve({});
                }

                const event = payload as Sentry.Event;
                if (!event.event_id || !/^[a-f0-9]{32}$/.test(event.event_id) || !event.exception?.values?.length) {
                    return Promise.resolve({});
                }

                return send([
                    { event_id: event.event_id, sent_at: new Date().toISOString() },
                    [[{ type: "event" }, {
                        event_id: event.event_id,
                        timestamp: typeof event.timestamp === "number" ? event.timestamp : undefined,
                        platform: "javascript",
                        level: "error",
                        environment: "production",
                        exception: { values: [{ type: "Error", value: "Backend exception" }] },
                    }]],
                ]);
            };
        },
    }],
} satisfies Sentry.NodeOptions;

Sentry.init({
    ...errorOnlyTelemetry,
    dsn: process.env.NODE_ENV === "production" ? process.env.SENTRY_DSN : undefined,
    enabled: process.env.NODE_ENV === "production",
});
