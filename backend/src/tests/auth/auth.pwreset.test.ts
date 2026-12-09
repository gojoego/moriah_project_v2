import request from "supertest";
import bcrypt from "bcrypt";
import { randomBytes } from "node:crypto";
import { Pool } from "pg";
import { pool } from "../../db";

import app from "../../app";

import {
    getUserByEmail,
    hasValidPasswordResetToken,
    resetUserPassword,
    setPasswordResetToken,
} from "../../db/queries/users";

import { sendPasswordResetEmail } from "../../services/email";

jest.mock("../../db", () => ({ pool: { query: jest.fn() } }));

jest.mock("../../db/queries/users", () => ({
    getUserByEmail: jest.fn(),
    hasValidPasswordResetToken: jest.fn(),
    resetUserPassword: jest.fn(),
    setPasswordResetToken: jest.fn(),
}));

jest.mock("../../services/email", () => ({
    sendPasswordResetEmail: jest.fn(),
}));

const mockGetUserByEmail = jest.mocked(getUserByEmail);
const mockHasValidPasswordResetToken = jest.mocked(hasValidPasswordResetToken);
const mockResetUserPassword = jest.mocked(resetUserPassword);
const mockSetPasswordResetToken = jest.mocked(setPasswordResetToken);
const mockSendPasswordResetEmail = jest.mocked(sendPasswordResetEmail);

const GENERIC_RESET_MESSAGE =
    "If an account exists, a password reset email has been sent.";

describe("Password reset routes", () => {
    beforeAll(() => {
        process.env.FRONTEND_URL = "https://www.moriahproject.org";
    });

    beforeEach(() => {
        jest.clearAllMocks();
        mockHasValidPasswordResetToken.mockReset().mockResolvedValue(true);

        mockSetPasswordResetToken.mockResolvedValue({
            id: "user-123",
            email: "joe@example.com",
        });

        mockSendPasswordResetEmail.mockResolvedValue(undefined);

        mockResetUserPassword.mockResolvedValue({
            id: "user-123",
        });
    });

    afterAll(() => {
        delete process.env.FRONTEND_URL;
    });

    it("uses bcrypt for unknown accounts and returns the same invalid-login result", async () => {
        const compare = jest.spyOn(bcrypt, "compare");
        try {
            const credentials = { email: "synthetic-login@example.invalid", password: "synthetic-password" };
            mockGetUserByEmail.mockResolvedValueOnce(null).mockResolvedValueOnce({
                id: "user-123",
                password: await bcrypt.hash("different-password", 10),
            });
            const unknown = await request(app).post("/api/auth/login").send(credentials);
            const existing = await request(app).post("/api/auth/login").send(credentials);
            expect(unknown.status).toBe(401);
            expect(existing.status).toBe(401);
            expect(unknown.body).toEqual(existing.body);
            expect(compare).toHaveBeenCalledTimes(2);
        } finally {
            compare.mockRestore();
        }
    });

    describe("POST /api/auth/forgot-password", () => {
        it("returns the generic response for an existing email", async () => {
            mockGetUserByEmail.mockResolvedValue({
                id: "user-123",
                display_name: "Joe",
                email: "joe@example.com",
                password: "stored-password-hash",
                role: "user",
            });

            const response = await request(app)
                .post("/api/auth/forgot-password")
                .send({
                    email: "JOE@EXAMPLE.COM",
                });

            expect(mockGetUserByEmail).toHaveBeenCalledWith(
                "joe@example.com"
            );

            expect(response.status).toBe(200);

            expect(response.body).toEqual({
                message: GENERIC_RESET_MESSAGE,
            });

            expect(mockSetPasswordResetToken).toHaveBeenCalledTimes(1);

            expect(mockSetPasswordResetToken).toHaveBeenCalledWith(
                "user-123",
                expect.any(String),
                expect.any(Date)
            );

            expect(mockSendPasswordResetEmail).toHaveBeenCalledTimes(1);

            expect(mockSendPasswordResetEmail).toHaveBeenCalledWith(
                "joe@example.com",
                expect.stringMatching(
                    /^https:\/\/www\.moriahproject\.org\/auth\/reset-password#token=/
                )
            );
        });

        it("returns the same generic response for a nonexistent email", async () => {
            mockGetUserByEmail.mockResolvedValue(null);

            const response = await request(app)
                .post("/api/auth/forgot-password")
                .send({
                    email: "missing@example.com",
                });

            expect(response.status).toBe(200);

            expect(response.body).toEqual({
                message: GENERIC_RESET_MESSAGE,
            });

            expect(mockSetPasswordResetToken).not.toHaveBeenCalled();
            expect(mockSendPasswordResetEmail).not.toHaveBeenCalled();
        });

        it("uses the same response when delivery fails", async () => {
            mockGetUserByEmail.mockResolvedValue({ id: "user-123", email: "synthetic@example.invalid" });
            mockSendPasswordResetEmail.mockRejectedValueOnce(new Error("synthetic-provider-detail"));
            const result = await request(app).post("/api/auth/forgot-password")
                .send({ email: "synthetic@example.invalid" });
            expect(result.status).toBe(200);
            expect(result.body).toEqual({ message: GENERIC_RESET_MESSAGE });
        });

        it("returns 400 for an invalid email", async () => {
            const response = await request(app)
                .post("/api/auth/forgot-password")
                .send({
                    email: "not-an-email",
                });

            expect(response.status).toBe(400);
            expect(response.body.error).toBeDefined();

            expect(mockGetUserByEmail).not.toHaveBeenCalled();
            expect(mockSetPasswordResetToken).not.toHaveBeenCalled();
            expect(mockSendPasswordResetEmail).not.toHaveBeenCalled();
        });
    });

    describe("POST /api/auth/reset-password", () => {
        it("resets the password when the token is valid", async () => {
            mockResetUserPassword.mockResolvedValue({
                id: "user-123",
            });

            const response = await request(app)
                .post("/api/auth/reset-password")
                .send({
                    token: "a".repeat(64),
                    password: "newPassword123",
                });

            expect(response.status).toBe(200);

            expect(response.body).toEqual({
                message: "Password reset successful",
            });

            expect(mockResetUserPassword).toHaveBeenCalledTimes(1);

            expect(mockResetUserPassword).toHaveBeenCalledWith(
                "a".repeat(64),
                expect.any(String)
            );
        });

        it("rejects an expired token", async () => {
            mockHasValidPasswordResetToken.mockResolvedValue(false);

            const response = await request(app)
                .post("/api/auth/reset-password")
                .send({
                    token: "b".repeat(64),
                    password: "newPassword123",
                });

            expect(response.status).toBe(400);

            expect(response.body.error).toBe(
                "Invalid or expired reset token"
            );

            expect(mockResetUserPassword).not.toHaveBeenCalled();
        });

        it("rejects an invalid token", async () => {
            mockHasValidPasswordResetToken.mockResolvedValue(false);

            const response = await request(app)
                .post("/api/auth/reset-password")
                .send({
                    token: "c".repeat(64),
                    password: "newPassword123",
                });

            expect(response.status).toBe(400);

            expect(response.body.error).toBe(
                "Invalid or expired reset token"
            );

            expect(mockResetUserPassword).not.toHaveBeenCalled();
        });

        it("does not allow a reset token to be reused", async () => {
            mockHasValidPasswordResetToken.mockResolvedValueOnce(true).mockResolvedValueOnce(false);
            const firstResponse = await request(app)
                .post("/api/auth/reset-password")
                .send({
                    token: "d".repeat(64),
                    password: "newPassword123",
                });

            const secondResponse = await request(app)
                .post("/api/auth/reset-password")
                .send({
                    token: "d".repeat(64),
                    password: "anotherPassword123",
                });

            expect(firstResponse.status).toBe(200);
            expect(secondResponse.status).toBe(400);

            expect(secondResponse.body.error).toBe(
                "Invalid or expired reset token"
            );

            expect(mockResetUserPassword).toHaveBeenCalledTimes(1);
        });

        const databaseTest = process.env.MA001_TEST_DB_PORT ? it : it.skip;

        databaseTest("redeems a token only once after both requests pass the database precheck", async () => {
            const schema = `reset_${randomBytes(8).toString("hex")}`;
            const database = new Pool({
                host: "127.0.0.1", port: Number(process.env.MA001_TEST_DB_PORT), database: "postgres",
                user: "postgres", password: "local-synthetic-only", ssl: false,
                options: `-c search_path=${schema} -c statement_timeout=3000`,
            });
            const queries = jest.requireActual<typeof import("../../db/queries/users")>("../../db/queries/users");
            const query = jest.mocked(pool.query as (sql: string, values?: unknown[]) => Promise<unknown>);
            const token = randomBytes(32).toString("hex");
            const passwords = ["firstPassword123", "secondPassword123"];
            let release!: () => void;
            const bothChecked = new Promise<void>(resolve => { release = resolve; });
            const checks: boolean[] = [];
            try {
                await database.query(`CREATE SCHEMA ${schema}`);
                await database.query(`CREATE TABLE users (
                    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
                    email text NOT NULL,
                    password text NOT NULL,
                    password_reset_token_hash text,
                    password_reset_expires_at timestamptz
                )`);
                const user = await database.query<{ id: string }>(
                    "INSERT INTO users (email, password) VALUES ('reset@example.invalid', 'synthetic') RETURNING id",
                );
                query.mockImplementation((sql, values) => database.query(sql, values));
                await queries.setPasswordResetToken(user.rows[0].id, token, new Date(Date.now() + 60_000));
                mockHasValidPasswordResetToken.mockImplementation(async candidate => {
                    const valid = await queries.hasValidPasswordResetToken(candidate);
                    checks.push(valid);
                    if (checks.length === 2) release();
                    await bothChecked;
                    return valid;
                });
                mockResetUserPassword.mockImplementation(queries.resetUserPassword);

                const responses = await Promise.all(passwords.map(password =>
                    request(app).post("/api/auth/reset-password")
                        .send({ token, password }).timeout({ deadline: 3500 }),
                ));
                expect(checks).toEqual([true, true]);
                expect(mockResetUserPassword).toHaveBeenCalledTimes(2);
                expect(responses.map(response => response.status).sort()).toEqual([200, 400]);
                expect(responses.find(response => response.status === 400)?.body)
                    .toEqual({ error: "Invalid or expired reset token" });
                const stored = await database.query("SELECT password, password_reset_token_hash FROM users");
                const winner = passwords[responses.findIndex(response => response.status === 200)];
                await expect(bcrypt.compare(winner, stored.rows[0].password)).resolves.toBe(true);
                expect(stored.rows[0].password_reset_token_hash).toBeNull();
            } finally {
                release();
                query.mockReset();
                try {
                    await database.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
                } finally {
                    await database.end();
                }
            }
        }, 10_000);

        it("hashes the new password before passing it to the database", async () => {
            mockResetUserPassword.mockResolvedValue({
                id: "user-123",
            });

            const newPassword = "newPassword123";

            const response = await request(app)
                .post("/api/auth/reset-password")
                .send({
                    token: "a".repeat(64),
                    password: newPassword,
                });

            expect(response.status).toBe(200);
            expect(mockResetUserPassword).toHaveBeenCalledTimes(1);

            const [token, hashedPassword] =
                mockResetUserPassword.mock.calls[0];

            expect(token).toBe("a".repeat(64));
            expect(hashedPassword).not.toBe(newPassword);

            await expect(
                bcrypt.compare(newPassword, hashedPassword)
            ).resolves.toBe(true);
        });

        it("rejects passwords above bcrypt's 72 UTF-8 byte limit before hashing", async () => {
            const response = await request(app).post("/api/auth/reset-password")
                .send({ token: "a".repeat(64), password: "é".repeat(37) });
            expect(response.status).toBe(400);
            expect(mockResetUserPassword).not.toHaveBeenCalled();
        });

        it("marks reset responses no-store", async () => {
            const response = await request(app).post("/api/auth/reset-password").send({});
            expect(response.headers["cache-control"]).toBe("no-store");
        });

        it("returns 400 when the new password is too short", async () => {
            const response = await request(app)
                .post("/api/auth/reset-password")
                .send({
                    token: "a".repeat(64),
                    password: "short",
                });

            expect(response.status).toBe(400);
            expect(response.body.error).toBeDefined();

            expect(mockResetUserPassword).not.toHaveBeenCalled();
        });
    });
});