import { X509Certificate } from "node:crypto";
import { checkServerIdentity } from "node:tls";
import { Pool } from "pg";

const isTest = process.env.NODE_ENV === "test";
const isE2E = process.env.E2E === "true";
const isProd = process.env.NODE_ENV === "production";

const databaseUrl = process.env.DATABASE_URL;
const loopbackOnly = isTest || isE2E;
const readinessTimeoutMs = 1500;

if (process.env.FLY_APP_NAME && !isProd) {
    throw new Error("Fly database connections require production mode");
}
if (isProd && isE2E) {
    throw new Error("E2E mode is unavailable in production");
}
if (!databaseUrl && (!isTest || isE2E)) {
    throw new Error("DATABASE_URL is not defined");
}

function parseDatabaseUrl(value: string) {
    try {
        const endpoint = new URL(value);
        if (!["postgresql:", "postgres:"].includes(endpoint.protocol) || !endpoint.hostname) {
            throw new Error();
        }
        // Decode before handing anything to pg so parsing failures cannot log the input.
        return {
            endpoint,
            host: decodeURIComponent(endpoint.hostname.replace(/^\[|\]$/g, "")),
            user: decodeURIComponent(endpoint.username),
            password: decodeURIComponent(endpoint.password),
            database: decodeURIComponent(endpoint.pathname.slice(1)),
        };
    } catch {
        throw new Error("DATABASE_URL must be a valid PostgreSQL URL");
    }
}

const parsed = databaseUrl ? parseDatabaseUrl(databaseUrl) : undefined;
if (parsed && (isProd || loopbackOnly) && (parsed.endpoint.search || parsed.endpoint.hash)) {
    throw new Error("DATABASE_URL must be specified without query options or fragments");
}
if (loopbackOnly && parsed && !["localhost", "127.0.0.1", "::1"].includes(parsed.host)) {
    throw new Error("Test environment must use a local database");
}
if (isProd && (!parsed?.user || !parsed.password || !parsed.database)) {
    throw new Error("Production DATABASE_URL must specify the database, user and password");
}

function productionTls(hostname: string, ca: string | undefined) {
    const pem = /-----BEGIN CERTIFICATE-----[\s\S]*?-----END CERTIFICATE-----/g;
    const certificates = ca?.match(pem);
    if (!certificates?.length || ca?.replace(pem, "").trim()) {
        throw new Error("Production DATABASE_CA_CERT must contain the endpoint's trusted PEM CA certificate chain");
    }
    try {
        for (const certificate of certificates) new X509Certificate(certificate);
    } catch {
        throw new Error("Production DATABASE_CA_CERT contains an invalid PEM certificate");
    }

    return {
        ca: certificates,
        rejectUnauthorized: true,
        checkServerIdentity: (_hostname: string, cert: Parameters<typeof checkServerIdentity>[1]) =>
            checkServerIdentity(hostname, cert),
    };
}

// Constrained environments pass structured options so pg never reparses a URL
// that could change the verified endpoint or the SSL object.
const connection = isProd || loopbackOnly ? {
    host: !parsed || (loopbackOnly && parsed.host === "localhost") ? "127.0.0.1" : parsed.host,
    port: parsed?.endpoint.port ? Number(parsed.endpoint.port) : 5432,
    user: parsed?.user || undefined,
    password: parsed?.password || undefined,
    database: parsed?.database || undefined,
} : { connectionString: databaseUrl };

export const pool = new Pool({
    ...connection,
    ssl: isProd ? productionTls(parsed?.host ?? "", process.env.DATABASE_CA_CERT) : false,
    connectionTimeoutMillis: readinessTimeoutMs,
});

pool.on("error", () => console.error("Database pool connection failed"));

async function probeDatabase(): Promise<boolean> {
    let client;
    try {
        client = await pool.connect();
    } catch {
        console.error("Database readiness connection failed");
        return false;
    }

    let timeout: ReturnType<typeof setTimeout> | undefined;
    let healthy = false;
    try {
        await Promise.race([
            client.query("SELECT 1"),
            new Promise<never>((_, reject) => {
                timeout = setTimeout(() => reject(new Error("Database readiness query timed out")), readinessTimeoutMs);
            }),
        ]);
        healthy = true;
        return true;
    } catch {
        console.error("Database readiness query failed");
        return false;
    } finally {
        clearTimeout(timeout);
        // Discard a timed-out connection so no unfinished query returns to the pool.
        client.release(!healthy);
    }
}

let inFlightProbe: Promise<boolean> | undefined;

export function isDatabaseReady(): Promise<boolean> {
    inFlightProbe ??= probeDatabase().finally(() => {
        inFlightProbe = undefined;
    });
    return inFlightProbe;
}
