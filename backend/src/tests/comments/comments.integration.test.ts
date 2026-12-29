import bcrypt from "bcrypt";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import request from "supertest";
import app from "../../app";
import { pool } from "../../db";

// Only run on a disposable, migrated postgres:17 fixture. The API uses the runtime role.
jest.mock("../../db", () => {
    const { Pool } = jest.requireActual<typeof import("pg")>("pg");
    return { pool: new Pool({
        host: "127.0.0.1", port: Number(process.env.COMMENTS_TEST_PORT),
        database: "comments_test", user: "postgres", password: "synthetic",
        options: "-c role=moriah_app -c lock_timeout=2000",
        application_name: "comments-api-test",
    }) };
});

const integration = process.env.COMMENTS_TEST_PORT ? describe : describe.skip;
integration("Comments under moriah_app", () => {
    const db = new Client({
        host: "127.0.0.1", port: Number(process.env.COMMENTS_TEST_PORT),
        database: "comments_test", user: "postgres", password: "synthetic",
    });
    const owner = randomUUID();
    const reader = randomUUID();
    const post = randomUUID();
    const draft = randomUUID();
    const hidden = randomUUID();
    const thread = (id: string) => `/api/posts/${id}/comments`;
    const own = (ids: string[]) => request(app).post("/api/comments/me/ownership")
        .set("Authorization", authorToken).send({ ids });
    let authorToken: string;
    let adminToken: string;

    async function login(id: string) {
        const response = await request(app).post("/api/auth/login")
            .send({ email: id + "@example.org", password: "synthetic-password" }).expect(200);
        const bearer = "Bearer " + response.body.token;
        const me = await request(app).get("/api/users/me").set("Authorization", bearer).expect(200);
        expect(me.body.id).toBe(id);
        return bearer;
    }

    beforeAll(async () => {
        await db.connect();
        expect((await pool.query("SELECT current_user")).rows[0].current_user).toBe("moriah_app");
        await db.query(`INSERT INTO users (id, display_name, email, password, role)
            VALUES ($1, 'Owner', $2, $5, 'admin'), ($3, 'Reader', $4, $5, 'user')`,
        [owner, owner + "@example.org", reader, reader + "@example.org", await bcrypt.hash("synthetic-password", 4)]);
        await db.query(`INSERT INTO posts (id, author_id, deceased_name, content, status)
            VALUES ($1,$4,'Published','Fixture','published'), ($2,$4,'Draft','Fixture','draft'),
                   ($3,$4,'Hidden','Fixture','hidden')`, [post, draft, hidden, owner]);
        authorToken = await login(reader);
        adminToken = await login(owner);
    });

    afterAll(async () => {
        await pool.end();
        await db.end();
    });

    it("filters unpublished comments and parents and advances through tied microsecond timestamps", async () => {
        const [first, second] = [randomUUID(), randomUUID()].sort();
        const excluded = [randomUUID(), randomUUID(), randomUUID()];
        await db.query(`INSERT INTO comments (id, post_id, author_id, content, status, created_at) VALUES
            ($1,$3,$4,'second','published','2026-01-01 00:00:00.123456+00'),
            ($2,$3,$5,'first','published','2026-01-01 00:00:00.123456+00'),
            ($6,$3,$4,'private','hidden',now()),($7,$9,$4,'draft','published',now()),
            ($8,$10,$4,'withdrawn','published',now())`,
        [second, first, post, reader, owner, ...excluded, draft, hidden]);
        for (const id of [draft, hidden, randomUUID()]) {
            await request(app).get(thread(id)).set("Authorization", adminToken).expect(404);
            await request(app).post(thread(id)).set("Authorization", authorToken).send({ content: "x" }).expect(404);
        }
        const timestamp = "2026-01-01T00:00:00.123456Z";
        await request(app).get(thread(post)).query({ limit: 1 }).expect(200, [
            { id: first, author_name: "Owner", content: "first", created_at: timestamp },
        ]);
        await request(app).get(thread(post)).query({ after: first, afterCreatedAt: timestamp }).expect(200, [
            { id: second, author_name: "Reader", content: "second", created_at: timestamp },
        ]);
        await request(app).get(thread(post)).query({ offset: 2 }).expect(200, []);
        await request(app).post("/api/comments/previews")
            .send({ postIds: [draft, post, hidden, randomUUID()] }).expect(200, {
                [post]: { comments: [
                    { id: first, author_name: "Owner", content: "first", created_at: timestamp },
                    { id: second, author_name: "Reader", content: "second", created_at: timestamp },
                ], hasMore: false },
            });
        await own([first, second, ...excluded]).expect(200, [second]);
        for (const id of excluded.slice(1)) {
            await request(app).delete("/api/comments/" + id).set("Authorization", authorToken).expect(404);
            await request(app).patch(`/api/admin/comments/${id}/status`)
                .set("Authorization", adminToken).send({ status: "hidden" }).expect(404);
        }
    });

    it("audits actual moderation changes only, rolls back failed audits and enforces author deletion", async () => {
        const content = "🌱".repeat(2000);
        const created = await request(app).post(thread(post)).set("Authorization", authorToken)
            .send({ content: " " + content + " " }).expect(201);
        const { id, created_at } = created.body;
        expect(created.body).toEqual({ id, created_at, author_name: "Reader", content });
        const remove = (token: string) => request(app).delete("/api/comments/" + id).set("Authorization", token);
        const patch = (status: string) => request(app).patch(`/api/admin/comments/${id}/status`)
            .set("Authorization", adminToken).send({ status });
        await remove(adminToken).expect(404);
        await own([id]).expect(200, [id]);
        await patch("hidden").expect(204);
        await patch("hidden").expect(204);
        await own([id]).expect(200, []);
        await db.query("BEGIN");
        try {
            await db.query("LOCK TABLE admin_audit_events IN ACCESS EXCLUSIVE MODE");
            await patch("published").expect(500, { error: "Internal server error" });
        } finally {
            await db.query("ROLLBACK");
        }
        await own([id]).expect(200, []);
        await patch("published").expect(204);
        await own([id]).expect(200, [id]);
        const events = await db.query("SELECT actor_id, action FROM admin_audit_events WHERE target_id=$1 ORDER BY action", [id]);
        expect(events.rows).toEqual([
            { actor_id: owner, action: "comment_hidden" }, { actor_id: owner, action: "comment_published" },
        ]);
        await remove(authorToken).expect(204);
        await remove(authorToken).expect(404);
    }, 10000);

    it.each(["withdraw", "delete"])("waits for concurrent %s and refuses a late insert", async operation => {
        const parent = randomUUID();
        await db.query("INSERT INTO posts (id,author_id,deceased_name,content) VALUES ($1,$2,'Race','Fixture')", [parent, owner]);
        await db.query("BEGIN");
        try {
            await db.query(operation === "withdraw" ? "UPDATE posts SET status='hidden' WHERE id=$1"
                : "DELETE FROM posts WHERE id=$1", [parent]);
            const pending = request(app).post(thread(parent)).set("Authorization", authorToken)
                .send({ content: "late" }).then(response => response.status);
            // Observe the lock conflict instead of assuming a delayed HTTP request has started.
            const deadline = Date.now() + 1500;
            let blocked = false;
            while (!blocked && Date.now() < deadline) {
                const result = await db.query(`SELECT 1 FROM pg_stat_activity
                    WHERE application_name='comments-api-test' AND pg_backend_pid() = ANY(pg_blocking_pids(pid))`);
                blocked = result.rows.length > 0;
                if (!blocked) await db.query("SELECT pg_stat_clear_snapshot(), pg_sleep(0.01)");
            }
            await db.query("COMMIT");
            expect(await pending).toBe(404);
            expect(blocked).toBe(true);
            expect((await db.query("SELECT id FROM comments WHERE post_id=$1", [parent])).rows).toEqual([]);
        } catch (error) {
            await db.query("ROLLBACK");
            throw error;
        }
    });
});
