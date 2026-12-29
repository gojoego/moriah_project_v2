import { Client } from "pg";
import request from "supertest";
import app from "../../app";
import { pool } from "../../db";
import { sendSignupCodeEmail } from "../../services/email";

jest.mock("../../services/email", () => ({ sendSignupCodeEmail: jest.fn(), sendPasswordResetEmail: jest.fn() }));
jest.mock("../../db", () => {
    const { Pool } = jest.requireActual<typeof import("pg")>("pg");
    return { pool: new Pool({
        host: "127.0.0.1", port: Number(process.env.REGISTRATION_TEST_PORT),
        database: "registration_test", user: "postgres", password: "synthetic",
        options: "-c role=moriah_app -c lock_timeout=3000", application_name: "registration-test",
    }) };
});

const integration = process.env.REGISTRATION_TEST_PORT ? describe : describe.skip;
integration("Registration under moriah_app on disposable PostgreSQL", () => {
    const db = new Client({
        host: "127.0.0.1", port: Number(process.env.REGISTRATION_TEST_PORT),
        database: "registration_test", user: "postgres", password: "synthetic",
    });
    const email = "reader@example.invalid";
    const password = "Synthetic123!";
    const mail = jest.mocked(sendSignupCodeEmail);
    const issue = (address = email) => request(app).post("/api/auth/signup/code").send({ email: address }).expect(202);
    const redeem = (verificationCode: string) => request(app).post("/api/auth/signup").send({
        email, password, displayName: "Reader", acceptedTerms: true, ageConfirmed: true, verificationCode,
    });

    beforeAll(async () => {
        await db.connect();
        expect((await pool.query("SELECT current_user")).rows[0].current_user).toBe("moriah_app");
    });
    beforeEach(async () => {
        jest.clearAllMocks();
        await db.query("TRUNCATE signup_allowlist, signup_email_challenges; UPDATE registration_settings SET mode='invite_only'");
        await db.query("DELETE FROM users WHERE email=$1", [email]);
    });
    afterAll(async () => {
        await pool.end();
        await db.end();
    });

    it("defaults to deny, normalizes invitations, and rejects old codes even after reapproval", async () => {
        const denied = await issue();
        expect(mail).not.toHaveBeenCalled();
        await db.query("INSERT INTO signup_allowlist(email) VALUES ($1)", [email]);
        expect((await issue("  READER@example.invalid ")).body).toEqual(denied.body);
        const code = mail.mock.calls[0][1];
        await issue();
        expect(mail).toHaveBeenCalledTimes(1);
        await db.query("DELETE FROM signup_allowlist WHERE email=$1", [email]);
        await redeem(code).expect(400);
        await db.query("INSERT INTO signup_allowlist(email) VALUES ($1)", [email]);
        await redeem(code).expect(400);
        await issue();
        await redeem(mail.mock.calls[1][1]).expect(201);
        await issue();
        expect(mail).toHaveBeenCalledTimes(2);
    });

    it("still requires proof in open mode and blocks signup but not login or account access when closed", async () => {
        await db.query("UPDATE registration_settings SET mode='open'");
        await redeem("0".repeat(32)).expect(400);
        await issue();
        await redeem(mail.mock.calls[0][1]).expect(201);
        await db.query("UPDATE registration_settings SET mode='closed'");
        await issue("another@example.invalid");
        expect(mail).toHaveBeenCalledTimes(1);
        const login = await request(app).post("/api/auth/login").send({ email, password }).expect(200);
        await request(app).get("/api/users/me").set("Authorization", "Bearer " + login.body.token).expect(200);
    });

    it("waits for a concurrent policy change and rejects a previously eligible redemption", async () => {
        await db.query("UPDATE registration_settings SET mode='open'");
        await issue();
        await db.query("BEGIN; UPDATE registration_settings SET mode='closed'");
        const pending = redeem(mail.mock.calls[0][1]).then(response => response.status);
        try {
            let blocked = false;
            for (let i = 0; i < 120 && !blocked; i++) {
                const result = await db.query(`SELECT 1 FROM pg_stat_activity
                    WHERE application_name='registration-test' AND pg_backend_pid() = ANY(pg_blocking_pids(pid))`);
                blocked = result.rows.length > 0;
                if (!blocked) await db.query("SELECT pg_stat_clear_snapshot(), pg_sleep(0.01)");
            }
            await db.query("COMMIT");
            expect(await pending).toBe(400);
            expect(blocked).toBe(true);
            await db.query("UPDATE registration_settings SET mode='open'");
            await redeem(mail.mock.calls[0][1]).expect(400);
        } finally {
            await db.query("ROLLBACK");
        }
    });
});
