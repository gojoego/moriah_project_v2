import { readFileSync } from "node:fs";
import { rootCertificates } from "node:tls";
import type { PoolConfig } from "pg";

jest.mock("pg", () => ({ Pool: jest.fn(() => ({ query: jest.fn().mockResolvedValue({ rows: [] }) })) }));

const initialEnv = process.env;
const syntheticUrl = "postgresql://synthetic:synthetic@localhost/postgres";

function loadPool(env: NodeJS.ProcessEnv): PoolConfig {
    process.env = env;
    let config: PoolConfig | undefined;
    jest.isolateModules(() => {
        jest.requireActual("../../db");
        const { Pool } = jest.requireMock("pg") as { Pool: jest.Mock };
        config = Pool.mock.lastCall?.[0] as PoolConfig | undefined;
    });
    if (!config) throw new Error("Database module did not construct a pool");
    return config;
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
