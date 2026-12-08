import process from "node:process";
import { setTimeout, clearTimeout } from "node:timers";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { setTimeout as delay } from "node:timers/promises";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { URL, fileURLToPath } from "node:url";

const script = fileURLToPath(new URL("./deployment-check.mjs", import.meta.url));
const origin = "https://synthetic.example.invalid";
const noDelay = () => Promise.resolve();
const inventory = ["DATABASE_URL", "DATABASE_CA_CERT", "JWT_SECRET"]
    .map(name => ({ name, digest: "synthetic-digest" }));

test("production deploy checks metadata before deploying and smoke after deploying", () => {
    const workflow = readFileSync(new URL("../../.github/workflows/deploy-backend.yml", import.meta.url), "utf8");
    assert.match(workflow, /secrets list[^\n]+[\s\S]+?exit 1[\s\S]+?\| node[^\n]+ secrets[\s\S]+flyctl deploy[^\n]+[\s\S]+deployment-check\.mjs smoke/);
    assert.match(workflow, /uses: superfly\/flyctl-actions\/setup-flyctl@[a-f0-9]{40}\b/);
    assert.doesNotMatch(workflow, /^\s*pull_request(?:_target)?:/m);
});

test("failed Fly inventory lookup blocks validation and hides CLI output", () => {
    const workflow = readFileSync(new URL("../../.github/workflows/deploy-backend.yml", import.meta.url), "utf8");
    const preflight = workflow.match(/name: Check required Fly secret names\n[\s\S]*?run: \|\n([\s\S]*?)\n[ ]{8}env:/)[1];
    const output = spawnSync("bash", ["-e", "-o", "pipefail", "-c", `
        flyctl() {
            printf '%s' '${JSON.stringify(inventory)}'
            echo synthetic-fly-error >&2
            return 42
        }
        ${preflight}
    `], { encoding: "utf8" });
    assert.equal(output.status, 1);
    assert.equal(output.stdout, "");
    assert.equal(output.stderr.trim(), "Fly secret inventory command failed");
});

test("requires the startup secret names and refuses invalid Fly metadata", async () => {
    const { checkSecretInventory } = await import("./deployment-check.mjs");
    assert.doesNotThrow(() => checkSecretInventory(JSON.stringify(inventory)));
    assert.throws(() => checkSecretInventory(JSON.stringify(inventory.filter(record => record.name !== "DATABASE_CA_CERT"))),
        { message: "Required Fly secret names missing: DATABASE_CA_CERT" });
    assert.throws(() => checkSecretInventory(JSON.stringify([{ value: "synthetic-private-data" }])),
        { message: "Fly secret inventory is unavailable or invalid" });
    assert.throws(() => checkSecretInventory("synthetic-private-data"),
        { message: "Fly secret inventory is unavailable or invalid" });
});

test("CLI rejects missing CA metadata with nonzero status and no raw input", () => {
    const output = spawnSync(process.execPath, [script, "secrets"], {
        input: JSON.stringify(inventory.filter(record => record.name !== "DATABASE_CA_CERT")),
        encoding: "utf8",
    });
    assert.equal(output.status, 1);
    assert.match(output.stderr, /Required Fly secret names missing: DATABASE_CA_CERT/);
    assert.doesNotMatch(output.stdout + output.stderr, /synthetic-digest/);
});

test("CLI waits for delayed inventory input from a subprocess pipe", async () => {
    const child = spawn(process.execPath, [script, "secrets"], { timeout: 5000 });
    const closed = once(child, "close");
    let stdout = "";
    let stderr = "";
    child.stdout.setEncoding("utf8").on("data", chunk => { stdout += chunk; });
    child.stderr.setEncoding("utf8").on("data", chunk => { stderr += chunk; });
    child.stdin.on("error", () => {}); // A broken validator may exit before the writer finishes.
    child.stdin.write("[");
    await delay(200);
    child.stdin.end(JSON.stringify(inventory).slice(1));
    const [code, signal] = await closed;
    assert.equal(signal, null);
    assert.equal(code, 0, stderr);
    assert.match(stdout, /Required Fly secret names are present/);
    assert.equal(stderr, "");
});

test("checks all four endpoints and retries only a cold readiness probe", async () => {
    const { checkSmoke } = await import("./deployment-check.mjs");
    const paths = [];
    await checkSmoke(origin, {
        wait: noDelay,
        request: async (url, options) => {
            assert.equal(url.origin, origin);
            assert.equal(options.method, "GET");
            assert.equal(options.redirect, "manual");
            assert.equal(options.headers, undefined);
            assert.ok(options.signal instanceof globalThis.AbortSignal);
            const path = url.pathname + url.search;
            const status = path === "/api/users/me" ? 401 : path === "/ready" && !paths.includes(path) ? 503 : 200;
            paths.push(path);
            return new globalThis.Response("synthetic response", { status });
        },
    });
    assert.deepEqual(paths, ["/health", "/ready", "/api/posts?limit=1", "/api/users/me", "/ready"]);
});

test("fails after bounded timeouts, redirects and an unexpected anonymous profile success", async () => {
    const { checkSmoke } = await import("./deployment-check.mjs");
    let count = 0;
    await assert.rejects(checkSmoke(origin, {
        attempts: 2,
        timeoutMs: 10,
        wait: noDelay,
        request: async (url, { signal }) => {
            count++;
            if (url.pathname === "/ready") {
                await new Promise(resolve => {
                    const keepAlive = setTimeout(resolve, 1000);
                    signal.addEventListener("abort", () => { clearTimeout(keepAlive); resolve(); }, { once: true });
                });
                signal.throwIfAborted();
            }
            return new globalThis.Response(null, { status: url.pathname === "/api/posts" ? 302 : 200 });
        },
    }), { message: "Deployment smoke failed: /ready expected 200, got request failed or timed out; /api/posts?limit=1 expected 200, got 302; /api/users/me expected 401, got 200" });
    assert.equal(count, 7);
});
