import { readFileSync } from "node:fs";
import { rootCertificates } from "node:tls";
import type { PoolConfig } from "pg";

jest.mock("pg", () => ({
    Pool: jest.fn(() => ({
        query: jest.fn().mockResolvedValue({ rows: [] }),
        connect: jest.fn(),
        on: jest.fn(),
    })),
}));

const initialEnv = process.env;
const syntheticUrl = "postgresql://synthetic:synthetic@localhost/postgres";

function loadDatabase(env: NodeJS.ProcessEnv) {
    process.env = env;
    let loaded: {
        config: PoolConfig;
        ready: typeof import("../../db").isDatabaseReady;
        connect: jest.Mock;
        on: jest.Mock;
    } | undefined;
    jest.isolateModules(() => {
        const db = jest.requireActual<typeof import("../../db")>("../../db");
        const { Pool } = jest.requireMock("pg") as { Pool: jest.Mock };
        loaded = {
            config: Pool.mock.lastCall?.[0] as PoolConfig,
            ready: db.isDatabaseReady,
            connect: jest.mocked(db.pool).connect as jest.Mock,
            on: jest.mocked(db.pool).on as jest.Mock,
        };
    });
    if (!loaded) throw new Error("Database module did not construct a pool");
    return loaded;
}

function loadPool(env: NodeJS.ProcessEnv): PoolConfig {
    return loadDatabase(env).config;
}

beforeEach(() => jest.clearAllMocks());
afterEach(() => { process.env = initialEnv; });

describe("PostgreSQL transport settings", () => {
    it("requires a valid CA bundle in production", () => {
        const env = { NODE_ENV: "production", DATABASE_URL: syntheticUrl };
        expect(() => loadPool(env)).toThrow(/DATABASE_CA_CERT/);
        expect(() => loadPool({ ...env, DATABASE_CA_CERT: "not a certificate" })).toThrow(/DATABASE_CA_CERT/);
        expect(() => loadPool({
            ...env,
            DATABASE_CA_CERT: "-----BEGIN CERTIFICATE-----\ninvalid\n-----END CERTIFICATE-----",
        })).toThrow(/invalid PEM/);
    });

    it.each(["sslmode=disable", "ssl=no-verify", "sslrootcert=alternate.pem", "host=elsewhere"])(
        "rejects production URI options that can change TLS or the endpoint (%s)", (option) => {
            expect(() => loadPool({
                NODE_ENV: "production",
                DATABASE_URL: `${syntheticUrl}?${option}`,
                DATABASE_CA_CERT: rootCertificates[0],
            })).toThrow(/without query options/);
        },
    );

    it("passes explicit verified TLS settings to pg", () => {
        const config = loadPool({
            NODE_ENV: "production", DATABASE_URL: syntheticUrl, DATABASE_CA_CERT: rootCertificates[0],
        });
        expect(config.ssl).toMatchObject({
            ca: [rootCertificates[0]], rejectUnauthorized: true, checkServerIdentity: expect.any(Function),
        });
    });

    it("preserves local test connectivity and rejects non-loopback fixtures", () => {
        expect(loadPool({ NODE_ENV: "test", DATABASE_URL: syntheticUrl }).ssl).toBe(false);
        expect(() => loadPool({ NODE_ENV: "test", DATABASE_URL: syntheticUrl.replace("localhost", "example.invalid") }))
            .toThrow(/local database/);
    });

    it.each(["test", "development"])("rejects alternate endpoints for %s fixtures", (mode) => {
        const fixture = mode === "test" ? {} : { E2E: "true" };
        expect(() => loadPool({
            ...fixture, NODE_ENV: mode, DATABASE_URL: `${syntheticUrl}?host=example.invalid`,
        })).toThrow(/without query options/);
    });

    it("pins the test default and local URL to an explicit loopback address", () => {
        expect(loadPool({ NODE_ENV: "test", PGHOST: "example.invalid" }))
            .toMatchObject({ host: "127.0.0.1", ssl: false });
        expect(loadPool({ NODE_ENV: "test", DATABASE_URL: syntheticUrl }))
            .toMatchObject({ host: "127.0.0.1", ssl: false });
    });

    it("rejects nonproduction mode on Fly", () => {
        expect(() => loadPool({ NODE_ENV: "development", FLY_APP_NAME: "synthetic", DATABASE_URL: syntheticUrl }))
            .toThrow("Fly database connections require production mode");
    });

    it("rejects production E2E mode before parsing the connection URL", () => {
        expect(() => loadPool({ NODE_ENV: "production", E2E: "true", DATABASE_URL: syntheticUrl }))
            .toThrow("E2E mode is unavailable in production");
    });

    it.each(["synthetic-invalid-url", "postgresql://synthetic:%zz@localhost/postgres"])(
        "returns only a fixed error for an invalid test URL", (value) => {
            let failure: unknown;
            try {
                loadPool({ NODE_ENV: "test", DATABASE_URL: value });
            } catch (error) {
                failure = error;
            }
            expect(failure).toEqual(new Error("DATABASE_URL must be a valid PostgreSQL URL"));
            expect(failure).not.toHaveProperty("input");
            expect(failure).not.toHaveProperty("cause");
        },
    );

    it("bounds pool acquisition and discards connections with timed-out queries", async () => {
        const config = loadDatabase({ NODE_ENV: "test" });
        expect(config.config.connectionTimeoutMillis).toBe(1500);
        const client = { query: jest.fn(() => new Promise(() => {})), release: jest.fn() };
        config.connect.mockResolvedValue(client);
        const log = jest.spyOn(console, "error").mockImplementation(() => {});
        jest.useFakeTimers();
        try {
            const first = config.ready();
            expect(config.ready()).toBe(first);
            await jest.advanceTimersByTimeAsync(1500);
            await expect(first).resolves.toBe(false);
            expect(config.connect).toHaveBeenCalledTimes(1);
            expect(client.release).toHaveBeenCalledWith(true);
        } finally {
            jest.useRealTimers();
            log.mockRestore();
        }
    });

    it("releases successful probes and logs only fixed connection messages", async () => {
        const config = loadDatabase({ NODE_ENV: "test" });
        const client = { query: jest.fn().mockResolvedValue({ rows: [] }), release: jest.fn() };
        const failure = new Error("synthetic-sensitive-diagnostic");
        config.connect.mockResolvedValueOnce(client).mockRejectedValueOnce(failure);
        const log = jest.spyOn(console, "error").mockImplementation(() => {});
        try {
            await expect(config.ready()).resolves.toBe(true);
            expect(client.release).toHaveBeenCalledWith(false);
            await expect(config.ready()).resolves.toBe(false);
            const [, idleErrorHandler] = config.on.mock.calls[0];
            idleErrorHandler(failure);
            expect(log.mock.calls).toEqual([
                ["Database readiness connection failed"],
                ["Database pool connection failed"],
            ]);
        } finally {
            log.mockRestore();
        }
    });

    const port = initialEnv.DB_TLS_TEST_PORT;
    const caFile = initialEnv.DB_TLS_TEST_CA_FILE;
    (port && caFile ? it : it.skip)("uses TLS against a disposable pg endpoint and rejects untrusted and mismatched peers", async () => {
        const { Client } = jest.requireActual<typeof import("pg")>("pg");
        const ca = readFileSync(caFile!, "utf8");

        async function connect(host: "localhost" | "127.0.0.1", certificate: string) {
            const config = loadPool({
                NODE_ENV: "production",
                DATABASE_URL: `postgresql://postgres:local-synthetic-only@${host}:${port}/postgres`,
                DATABASE_CA_CERT: certificate,
            });
            const client = new Client({ ...config, connectionTimeoutMillis: 4000 });
            try {
                await client.connect();
                return (await client.query("SELECT ssl FROM pg_stat_ssl WHERE pid = pg_backend_pid()")).rows;
            } finally {
                await client.end();
            }
        }

        await expect(connect("localhost", ca)).resolves.toEqual([{ ssl: true }]);
        await expect(connect("localhost", rootCertificates[0])).rejects.toHaveProperty("code", "DEPTH_ZERO_SELF_SIGNED_CERT");
        await expect(connect("127.0.0.1", ca)).rejects.toHaveProperty("code", "ERR_TLS_CERT_ALTNAME_INVALID");
    });
});
