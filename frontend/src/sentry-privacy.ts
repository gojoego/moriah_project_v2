import type { Event, EventEnvelope, Options, StackFrame } from "@sentry/core";

const blockedIntegrations = new Set([
  "Breadcrumbs", "BrowserSession", "BrowserTracing", "Replay", "ConsoleLogs",
]);

const standardErrors = new Set([
  "Error", "TypeError", "RangeError", "ReferenceError", "SyntaxError",
  "URIError", "EvalError", "AggregateError",
]);

// Only compiled Next.js chunk locations are useful here. Never send full URLs,
// function names, source lines, local variables, or arbitrary stack paths.
function safeFilename(path?: string): string | undefined {
  const file = path?.match(
    /^(?:https?:\/\/[^/?#]+|app:\/\/)?(\/_next\/static\/chunks\/[\w/.-]+\.js)$|^(?:app:\/\/)?\/?(\.next\/server\/(?:chunks|app)\/[\w/.-]+\.js)$/,
  );
  // The Next.js server and edge integrations rewrite the build directory
  // to this exact prefix before the event reaches the transport.
  const serverFile = path?.match(/^app:\/\/\/_next\/server\/(?:chunks|app)\/[\w/.-]+\.js$/);
  const filename = file?.[1] ?? file?.[2] ?? serverFile?.[0];
  return filename?.split("/").includes("..") ? undefined : filename;
}

function safeFrame(frame: StackFrame): StackFrame[] {
  const filename = safeFilename(frame.filename);
  if (!filename) return [];

  return [{
    filename,
    lineno: Number.isSafeInteger(frame.lineno) ? frame.lineno : undefined,
    colno: Number.isSafeInteger(frame.colno) ? frame.colno : undefined,
  }];
}

function safeError(event: Event, options: Options): Event | undefined {
  const exceptions = event.exception?.values;
  if (!event.event_id || !/^[a-f0-9]{32}$/.test(event.event_id) || !exceptions?.length) return;

  const values = exceptions.map(({ type, stacktrace }) => ({
    type: type && standardErrors.has(type) ? type : "Error",
    value: "Frontend exception",
    stacktrace: { frames: stacktrace?.frames?.flatMap(safeFrame) ?? [] },
  }));
  const chunkFiles = new Set(values.flatMap(({ stacktrace }) =>
    stacktrace.frames.map(({ filename }) => filename),
  ));
  const images = event.debug_meta?.images?.flatMap((image) => {
    if (image.type !== "sourcemap" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(image.debug_id)) return [];
    const codeFile = safeFilename(image.code_file);
    if (!codeFile || !chunkFiles.has(codeFile)) return [];
    return [{ type: image.type, code_file: codeFile, debug_id: image.debug_id }];
  });

  return {
    event_id: event.event_id,
    timestamp: typeof event.timestamp === "number" ? event.timestamp : undefined,
    platform: "javascript",
    level: "error",
    environment: options.environment,
    release: options.release,
    exception: { values },
    debug_meta: images?.length ? { images } : undefined,
  };
}

export const sentryPrivacy = {
  dataCollection: {
    userInfo: false,
    cookies: false,
    httpHeaders: false,
    httpBodies: [],
    urlQueryParams: false,
    graphQL: { document: false, variables: false },
    genAI: { inputs: false, outputs: false },
    mcp: { inputs: false, outputs: false },
    databaseQueryData: false,
    queues: false,
    stackFrameVariables: false,
    frameContextLines: 0,
  },
  tracesSampler: () => 0,
  tracesSampleRate: 0,
  traceLifecycle: "static",
  tracePropagationTargets: [],
  sendClientReports: false,
  maxBreadcrumbs: 0,
  beforeBreadcrumb: () => null,
  beforeSendLog: () => null,
  beforeSendMetric: () => null,
  beforeSendTransaction: () => null,
  integrations: (defaults) => [
    ...defaults.filter(({ name }) => !blockedIntegrations.has(name)),
    {
      name: "MoriahErrorOnlyTransport",
      setup(client) {
        const transport = client.getTransport();
        if (!transport) return;
        const send = transport.send.bind(transport);

        // Sanitize at the transport, after integration hooks and SDK envelope
        // creation. Error hooks alone cannot filter attachments or other signals.
        transport.send = (envelope) => {
          const item = envelope[1].find(([header]) => header.type === "event");
          if (!item || typeof item[1] !== "object" || !item[1] || !("exception" in item[1])) {
            return Promise.resolve({});
          }

          const error = safeError(item[1], client.getOptions());
          if (!error?.event_id) return Promise.resolve({});

          const safeEnvelope: EventEnvelope = [
            { event_id: error.event_id, sent_at: new Date().toISOString() },
            [[{ type: "event" }, error]],
          ];
          return send(safeEnvelope);
        };
      },
    },
  ],
} satisfies Options;
