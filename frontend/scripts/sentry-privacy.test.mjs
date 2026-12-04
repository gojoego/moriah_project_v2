import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { createServer } from "node:http";
import { registerHooks } from "node:module";
import { gunzipSync } from "node:zlib";

const runtime = process.argv[2];

if (runtime) {
  await runFixture(runtime);
} else {
  for (const [runtime, condition] of [
    ["node", "node"],
    ["edge", "edge-light"],
    ["browser", "browser"],
  ]) {
    test(`Sentry ${runtime} emits only sanitized exceptions`, () => {
      // Do not inherit DSNs, proxies, preload flags, or credentials from the caller.
      const result = spawnSync(process.execPath, [`--conditions=${condition}`, import.meta.filename, runtime], {
        env: {
          NODE_ENV: "production",
          ...(process.platform === "win32" ? { SystemRoot: process.env.SystemRoot } : {}),
        },
        stdio: "inherit",
        timeout: 15000,
      });
      if (result.error) throw result.error;
      assert.equal(result.status, 0, `Privacy fixture failed (signal: ${result.signal ?? "none"})`);
    });
  }
}

async function runFixture(runtime) {
  const configs = {
    node: "../sentry.server.config.ts",
    edge: "../sentry.edge.config.ts",
    browser: "../src/instrumentation-client.ts",
  };
  assert.ok(Object.hasOwn(configs, runtime));
  assert.equal(process.env.NODE_ENV, "production");

  registerHooks({
    resolve(specifier, context, next) {
      if (specifier === "next/router") return next("next/router.js", context);
      if (specifier.endsWith("/sentry-privacy")) return next(specifier + ".ts", context);
      return next(specifier, context);
    },
  });

  const received = [];
  const server = createServer(async (request, response) => {
    const chunks = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    received.push({
      headers: request.headers,
      body: (request.headers["content-encoding"] === "gzip" ? gunzipSync(body) : body).toString(),
    });
    response.end("{}");
  });

  try {
    if (runtime === "node") {
      await new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(0, "127.0.0.1", resolve);
      });
    }
    process.env.NEXT_PUBLIC_SENTRY_DSN = `http://synthetic@127.0.0.1:${server.address()?.port ?? 1}/1`;
    if (runtime !== "node") {
      globalThis.fetch = async (_url, init) => {
        const body = typeof init.body === "string" ? init.body : Buffer.from(init.body).toString();
        received.push({ headers: Object.fromEntries(new Headers(init.headers)), body, credentials: init.credentials });
        return new Response("{}", { status: 200 });
      };
    }
    const Sentry = await import("@sentry/nextjs");
    await import(configs[runtime]);

    const client = Sentry.getClient();
    assert.ok(client);
    const sensitive = Object.fromEntries([
      "user", "cookie", "auth", "request", "response", "post", "conversation", "reset", "aiInput", "aiOutput",
    ].map((key) => [key, `PRIVATE_CANARY_${key}`]));
    const chunkUrl = "https://example.invalid/_next/static/chunks/abc123.js";
    const serverChunk = "app:///_next/server/chunks/server-build.js";
    const serverDebugId = "00000000-0000-4000-8000-000000000002";
    const debugId = "00000000-0000-4000-8000-000000000001";
    const privateUrl = `https://example.invalid/${sensitive.post}?reset=${sensitive.reset}`;
    const attributes = {
      ...sensitive,
      "gen_ai.request.messages": sensitive.aiInput,
      "gen_ai.response.text": sensitive.aiOutput,
    };

    Sentry.withScope((scope) => {
      scope.setUser({ id: sensitive.user });
      scope.setContext("private", sensitive);
      scope.setTag("conversation", sensitive.conversation);
      scope.addAttachment({ filename: sensitive.post, data: sensitive.response });
      Sentry.addBreadcrumb({ message: sensitive.post, data: { url: privateUrl } });
      Sentry.logger.error(sensitive.conversation, attributes);
      Sentry.startSpan({ name: sensitive.reset, attributes }, () => {
        Sentry.captureEvent({
          request: {
            url: privateUrl,
            cookies: { session: sensitive.cookie },
            headers: { Authorization: sensitive.auth },
            data: sensitive.request,
          },
          extra: { response: sensitive.response },
          debug_meta: { images: [
            { type: "sourcemap", code_file: chunkUrl, debug_id: debugId },
            { type: "sourcemap", code_file: serverChunk, debug_id: serverDebugId },
            { type: "sourcemap", code_file: privateUrl, debug_id: debugId },
            { type: "sourcemap", code_file: chunkUrl, debug_id: sensitive.reset },
          ] },
          exception: {
            values: [{
              type: "TypeError",
              value: sensitive.post,
              stacktrace: { frames: [
                { filename: privateUrl, function: sensitive.conversation },
                {
                  filename: chunkUrl,
                  lineno: 42,
                  colno: 7,
                  vars: { prompt: sensitive.aiInput },
                },
                { filename: serverChunk, lineno: 17, colno: 3 },
              ] },
            }],
          },
        });
      });
    });
    Sentry.captureException(new Error(sensitive.response));
    // Exercise envelope classes that bypass error hooks, even when their
    // integrations are absent or their sampling rate is zero.
    for (const type of ["log", "transaction", "span", "replay_event", "replay_recording", "attachment"]) {
      await client.sendEnvelope([{ trace: { transaction: sensitive.reset } }, [[{ type }, sensitive.post]]]);
    }
    assert.equal(await Sentry.flush(5000), true);
    assert.equal(received.length, 2);

    const events = received.map(({ body, headers, credentials }) => {
      assert.equal(headers.cookie, undefined);
      assert.equal(headers.authorization, undefined);
      assert.doesNotMatch(body, /PRIVATE_CANARY_/);
      const [envelope, item, event, ...rest] = body.trimEnd().split("\n").map(JSON.parse);
      assert.deepEqual(Object.keys(envelope), ["event_id", "sent_at"]);
      assert.equal(item.type, "event");
      if (runtime === "browser") assert.equal(credentials, "omit");
      assert.deepEqual(rest, []);
      assert.equal(event.exception.values[0].value, "Frontend exception");
      return event;
    });
    const typed = events.find((event) => event.exception.values[0].type === "TypeError");
    assert.deepEqual(typed?.exception.values[0].stacktrace.frames, [
      { filename: "/_next/static/chunks/abc123.js", lineno: 42, colno: 7 },
      { filename: serverChunk, lineno: 17, colno: 3 },
    ]);
    assert.deepEqual(typed?.debug_meta?.images, [
      { type: "sourcemap", code_file: "/_next/static/chunks/abc123.js", debug_id: debugId },
      { type: "sourcemap", code_file: serverChunk, debug_id: serverDebugId },
    ]);
    console.log(`${runtime}: two sanitized errors delivered and all other synthetic signals dropped`);
  } finally {
    server.closeAllConnections();
    server.close();
  }
}
