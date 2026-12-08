import console from "node:console";
import process from "node:process";
import { setTimeout as sleep } from "node:timers/promises";
import { URL, pathToFileURL } from "node:url";

const requiredSecrets = ["DATABASE_URL", "DATABASE_CA_CERT", "JWT_SECRET"];
const endpoints = [
    ["/health", 200],
    ["/ready", 200],
    ["/api/posts?limit=1", 200],
    ["/api/users/me", 401],
];

export function checkSecretInventory(input) {
    let records;
    try {
        records = JSON.parse(input);
    } catch {
        throw new Error("Fly secret inventory is unavailable or invalid");
    }
    if (!Array.isArray(records) || records.some(record => typeof record?.name !== "string")) {
        throw new Error("Fly secret inventory is unavailable or invalid");
    }
    const names = new Set(records.map(record => record.name));
    const missing = requiredSecrets.filter(name => !names.has(name));
    if (missing.length) throw new Error(`Required Fly secret names missing: ${missing.join(", ")}`);
}

export async function checkSmoke(origin, {
    request = globalThis.fetch,
    wait = sleep,
    attempts = 6,
    timeoutMs = 5000,
    delayMs = 5000,
} = {}) {
    let target;
    try {
        target = new URL(origin);
    } catch {
        throw new Error("Smoke target must be an HTTPS origin");
    }
    if (target.protocol !== "https:" || target.origin !== origin) {
        throw new Error("Smoke target must be an HTTPS origin");
    }

    let pending = endpoints;
    let failures = [];
    for (let attempt = 1; attempt <= attempts; attempt++) {
        const results = await Promise.all(pending.map(async ([path, expected]) => {
            try {
                const response = await request(new URL(path, target), {
                    method: "GET",
                    redirect: "manual",
                    cache: "no-store",
                    signal: globalThis.AbortSignal.timeout(timeoutMs),
                });
                // Status is sufficient. Never read or log user data returned by the API.
                void response.body?.cancel().catch(() => {});
                return [path, expected, response.status];
            } catch {
                return [path, expected, "request failed or timed out"];
            }
        }));
        failures = results.filter(([, expected, observed]) => expected !== observed);
        if (!failures.length) return;
        pending = failures.map(([path, expected]) => [path, expected]);
        if (attempt < attempts) await wait(delayMs);
    }

    throw new Error(`Deployment smoke failed: ${failures.map(([path, expected, observed]) =>
        `${path} expected ${expected}, got ${observed}`).join("; ")}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    try {
        switch (process.argv[2]) {
            case "secrets": {
                process.stdin.setEncoding("utf8");
                let input = "";
                for await (const chunk of process.stdin) input += chunk;
                checkSecretInventory(input);
                console.log("Required Fly secret names are present");
                break;
            }
            case "smoke":
                await checkSmoke(process.argv[3]);
                console.log("Deployment smoke checks passed");
                break;
            default:
                throw new Error("Expected a deployment check: secrets or smoke");
        }
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
}
