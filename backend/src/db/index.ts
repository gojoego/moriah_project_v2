import { X509Certificate } from "node:crypto";
import { checkServerIdentity } from "node:tls";
import { Pool } from "pg";

const isTest = process.env.NODE_ENV === "test";
const isE2E = process.env.E2E === "true";
const isProd = process.env.NODE_ENV === "production";

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl && !isTest) {
    throw new Error("DATABASE_URL is not defined");
}

if (isE2E && !databaseUrl) {
    throw new Error("E2E environment requires DATABASE_URL");
}

if ((isTest || isE2E) && databaseUrl) {
    const hostname = new URL(databaseUrl).hostname;

    if (
        hostname !== "localhost" &&
        hostname !== "127.0.0.1"
    ) {
        throw new Error(
            "Test environment must use a local database"
        );
    }
}

function productionTls(connectionString: string, ca: string | undefined) {
    let endpoint: URL;
    try {
        endpoint = new URL(connectionString);
    } catch {
        throw new Error("Production DATABASE_URL must be a PostgreSQL URL");
    }
    if (!["postgresql:", "postgres:"].includes(endpoint.protocol) || !endpoint.hostname ||
        !endpoint.username || !endpoint.password || endpoint.pathname.length < 2 ||
        endpoint.search || endpoint.hash) {
        throw new Error("Production DATABASE_URL must specify the database and endpoint without query options or fragments");
    }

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

    // pg connection-string SSL options take precedence over this object, so
    // production URLs reject all query options before the Pool is constructed.
    const hostname = endpoint.hostname.replace(/^\[|\]$/g, "");
    return {
        ca: certificates,
        rejectUnauthorized: true,
        checkServerIdentity: (_hostname: string, cert: Parameters<typeof checkServerIdentity>[1]) =>
            checkServerIdentity(hostname, cert),
    };
}

export const pool = new Pool({
    connectionString: databaseUrl,
    ssl: isProd ? productionTls(databaseUrl ?? "", process.env.DATABASE_CA_CERT) : false,
});

if (!isTest) {
    pool.query("SELECT NOW()")
        .then(() => {
            console.log("Database connected");
        })
        .catch((err: unknown) => {
            if (err instanceof Error) {
                console.error("DB connection error:", {
                    message: err.message,
                });
            } else {
                console.error("DB connection error: unknown");
            }
        });
}