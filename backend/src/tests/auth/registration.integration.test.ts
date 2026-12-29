import { createHash } from "node:crypto";
import { signToken } from "../../utils/jwt";
import { Client } from "pg";
import request from "supertest";
import app from "../../app";
import { pool } from "../../db";
import { sendPasswordResetEmail, sendSignupCodeEmail } from "../../services/email";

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
    const path = "/api/admin/signup-access";
    let admin: string;
    let actorId: string;
    const email = "reader@example.invalid";
    const password = "Synthetic123!";
    const mail = jest.mocked(sendSignupCodeEmail);
    const issue = (address = email) => request(app).post("/api/auth/signup/code").send({ email: address }).expect(202);
    const redeem = (verificationCode: string) => request(app).post("/api/auth/signup").send({
        email, password, displayName: "Reader", acceptedTerms: true, ageConfirmed: true, verificationCode,
    });

    beforeAll(async () => {
        await db.connect();
        const { rows } = await db.query(`INSERT INTO users (display_name,email,password,role)
            VALUES ('Administrator','admin@example.invalid','synthetic','admin') RETURNING id,session_version`);
        actorId = rows[0].id;
        admin = "Bearer " + signToken({ id: actorId, sessionVersion: rows[0].session_version });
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

    it("audits only real changes using UUIDs, normalizes duplicates and revokes access", async () => {
        const add = (address: string) => request(app).post(path + "/emails")
            .set("Authorization", admin).send({ email: address });
        const mode = (value: string) => request(app).patch(path).set("Authorization", admin).send({ mode: value });
        await add(" Reader@Example.invalid ").expect(201);
        await add(email).expect(409);
        const list = await request(app).get(path).set("Authorization", admin).expect("Cache-Control", "no-store").expect(200);
        const id = list.body.emails[0].id;
        expect(list.body).toEqual({ mode: "invite_only", emails: [{ id, email }], hasMore: false });
        await issue();
        const remove = () => request(app).delete(path + "/emails/" + id).set("Authorization", admin);
        await remove().expect(204);
        await remove().expect(404);
        await mode("open").expect(204);
        await mode("open").expect(204);
        await redeem(mail.mock.calls[0][1]).expect(400);
        await mode("closed").expect(204);
        await mode("invite_only").expect(204);
        const events = await db.query("SELECT action,target_id FROM admin_audit_events WHERE actor_id=$1 ORDER BY occurred_at", [actorId]);
        expect(events.rows.map(row => row.action)).toEqual(["signup_email_added", "signup_email_removed",
            "registration_open", "registration_closed", "registration_invite_only"]);
        expect(events.rows.slice(0, 2).every(row => row.target_id === id)).toBe(true);
    });

    it("rolls back policy and challenge invalidation together on audit failure", async () => {
        await db.query("INSERT INTO signup_allowlist(email) VALUES ($1)", [email]);
        await issue();
        await db.query("ALTER TABLE admin_audit_events ADD CONSTRAINT fail_audit CHECK (false) NOT VALID");
        try {
            await request(app).patch(path).set("Authorization", admin).send({ mode: "closed" }).expect(500);
            expect((await db.query("SELECT mode FROM registration_settings")).rows[0].mode).toBe("invite_only");
            await redeem(mail.mock.calls[0][1]).expect(201);
        } finally {
            await db.query("ALTER TABLE admin_audit_events DROP CONSTRAINT fail_audit");
        }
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

    it.each(["open", "invite_only", "closed"])("keeps password recovery and login available in %s", async mode => {
        const env = jest.replaceProperty(process, "env", { ...process.env, FRONTEND_URL: "http://localhost:3000" });
        try {
            await db.query("UPDATE registration_settings SET mode='open'");
            await issue();
            const signup = await redeem(mail.mock.calls[0][1]).expect(201);
            await db.query("UPDATE registration_settings SET mode=$1", [mode]);
            await request(app).get("/api/users/me").set("Authorization", "Bearer " + signup.body.token).expect(200);
            await request(app).post("/api/auth/forgot-password").send({ email }).expect(200);
            const url = new URL(jest.mocked(sendPasswordResetEmail).mock.calls[0][1]);
            const token = new URLSearchParams(url.hash.slice(1)).get("token");
            const replacement = "Replacement123!";
            await request(app).post("/api/auth/reset-password").send({ token, password: replacement }).expect(200);
            await request(app).get("/api/users/me").set("Authorization", "Bearer " + signup.body.token).expect(401);
            await request(app).post("/api/auth/login").send({ email, password: replacement }).expect(200);
        } finally {
            env.restore();
        }
    });

    it("refuses valid outstanding proof when policy denies it or the settings row is missing", async () => {
        const code = "a".repeat(32);
        const hash = createHash("sha256").update(code).digest("hex");
        await db.query("INSERT INTO signup_email_challenges VALUES ($1,$2,now()+interval '1 hour')", [email, hash]);
        await redeem(code).expect(400);
        expect((await db.query("SELECT 1 FROM users WHERE email=$1", [email])).rowCount).toBe(0);
        const settings = await db.query("DELETE FROM registration_settings RETURNING id");
        try {
            await issue();
            expect(mail).not.toHaveBeenCalled();
            await redeem(code).expect(500);
            expect((await db.query("SELECT 1 FROM users WHERE email=$1", [email])).rowCount).toBe(0);
        } finally {
            await db.query("INSERT INTO registration_settings(id) VALUES ($1)", [settings.rows[0].id]);
        }
    });

    it("bounds the private email list and exposes the next page to administrators", async () => {
        await db.query(`INSERT INTO signup_allowlist(email)
            SELECT 'member-' || i || '@example.invalid' FROM generate_series(1, 26) i`);
        const first = await request(app).get(path).set("Authorization", admin).expect(200);
        const last = await request(app).get(path + "?offset=25").set("Authorization", admin).expect(200);
        expect(first.body.emails).toHaveLength(25);
        expect(first.body.hasMore).toBe(true);
        expect(last.body.emails).toHaveLength(1);
        expect(last.body.hasMore).toBe(false);
        expect(first.body.emails).not.toContainEqual(last.body.emails[0]);
    });

    it("does not issue a challenge when a concurrent invitation removal wins", async () => {
        await db.query("INSERT INTO signup_allowlist(email) VALUES ($1)", [email]);
        await db.query("BEGIN; DELETE FROM signup_allowlist");
        const pending = issue().then(response => response.status);
        try {
            await waitForBlockedRequest();
            await db.query("COMMIT");
            expect(await pending).toBe(202);
            expect(mail).not.toHaveBeenCalled();
            expect((await db.query("SELECT 1 FROM signup_email_challenges")).rowCount).toBe(0);
        } finally {
            await db.query("ROLLBACK");
        }
    });

    async function waitForBlockedRequest() {
        for (let i = 0; i < 150; i++) {
            const result = await db.query(`SELECT 1 FROM pg_stat_activity
                WHERE application_name='registration-test' AND pg_backend_pid() = ANY(pg_blocking_pids(pid))`);
            if (result.rows.length) return;
            await db.query("SELECT pg_stat_clear_snapshot(), pg_sleep(0.01)");
        }
        throw new Error("Request did not wait for the policy lock");
    }

    it("waits for a concurrent policy change and rejects a previously eligible redemption", async () => {
        await db.query("UPDATE registration_settings SET mode='open'");
        await issue();
        await db.query("BEGIN; UPDATE registration_settings SET mode='closed'");
        const pending = redeem(mail.mock.calls[0][1]).then(response => response.status);
        try {
            await waitForBlockedRequest();
            await db.query("COMMIT");
            expect(await pending).toBe(400);
            await db.query("UPDATE registration_settings SET mode='open'");
            await redeem(mail.mock.calls[0][1]).expect(400);
        } finally {
            await db.query("ROLLBACK");
        }
    });
});
