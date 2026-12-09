import { randomUUID } from "node:crypto";
import { Client } from "pg";
import request from "supertest";
import app from "../../app";
import { pool } from "../../db";
import { getSessionAccount } from "../../db/queries/users";
import { signToken } from "../../utils/jwt";

jest.mock("../../db", () => ({ pool: { query: jest.fn() } }));

jest.mock("../../db/queries/users", () => ({ getSessionAccount: jest.fn() }));

describe("Post visibility and ownership", () => {
    const adminSessionVersion = randomUUID();
    const owner = randomUUID();
    const other = randomUUID();
    const published = randomUUID();
    const draft = randomUUID();
    const hidden = randomUUID();
    const anonymous = randomUUID();
    const missing = randomUUID();
    const notFound = { error: "Post not found" };
    const query = jest.mocked(pool.query as (sql: string, values?: unknown[]) => Promise<{ rows: object[] }>);
    const port = process.env.MA001_TEST_DB_PORT;
    // The opt-in runner uses a disposable container and connection-local tables.
    // Never inherit an application database URL or PostgreSQL credentials.
    const db = port ? new Client({
        host: "127.0.0.1", port: Number(port), database: "postgres",
        user: "postgres", password: "local-synthetic-only", ssl: false,
    }) : undefined;

    function authorization(id: string, role: "user" | "admin" = "user") {
        const sessionVersion = role === "admin" ? adminSessionVersion : randomUUID();
        jest.mocked(getSessionAccount).mockResolvedValue({ id, role, session_version: sessionVersion });
        return `Bearer ${signToken({ id, sessionVersion })}`;
    }

    beforeAll(async () => {
        if (!db) return;
        await db.connect();
        await db.query(`
            CREATE TEMP TABLE users (
                id uuid PRIMARY KEY, display_name text, role text, session_version uuid
            );
            CREATE TEMP TABLE posts (
                id uuid PRIMARY KEY, author_id uuid REFERENCES users(id),
                deceased_name text, background text, content text, status text,
                created_at timestamptz DEFAULT now()
            );
        `);
        await db.query(
            "INSERT INTO users VALUES ($1, 'Synthetic author', 'user', $2), ($3, 'Synthetic administrator', 'admin', $4)",
            [owner, randomUUID(), other, adminSessionVersion],
        );
    });

    afterAll(async () => { await db?.end(); });

    beforeEach(async () => {
        query.mockReset();
        if (db) {
            await db.query("BEGIN");
            for (const [id, actor, status] of [
                [published, owner, "published"], [draft, owner, "draft"],
                [hidden, owner, "hidden"], [anonymous, null, "published"],
            ]) {
                await db.query(
                    "INSERT INTO posts (id, author_id, status, content) VALUES ($1, $2, $3, 'Synthetic remembrance')",
                    [id, actor, status],
                );
            }
            query.mockImplementation((sql, values) => db.query(sql, values));
        }
    });

    afterEach(async () => { if (db) await db.query("ROLLBACK"); });

    function mockRows(...rows: object[]) {
        if (!db) query.mockResolvedValueOnce({ rows });
    }

    it.each([[published, owner], [anonymous, null]])("returns a published post without the internal author ID", async (id, actor) => {
        mockRows({ id, author_id: actor, status: "published" });
        const response = await request(app).get(`/api/posts/${id}`);
        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({ id, status: "published" });
        expect(response.body).not.toHaveProperty("author_id");
        expect(response.headers["cache-control"]).toBe("no-store");
        expect(query).toHaveBeenCalledWith(expect.stringContaining("AND p.status = 'published'"), [id]);
    });

    it("returns only requested, published post IDs owned by the current session", async () => {
        const path = "/api/posts/me/ownership";
        await request(app).post(path).send({ ids: [published] }).expect(401);
        const auth = authorization(owner);
        await request(app).post(path).set("Authorization", auth)
            .send({ ids: Array(51).fill(published) }).expect(400);
        await request(app).post(path).set("Authorization", auth)
            .send({ ids: ["invalid"] }).expect(400);
        expect(query).not.toHaveBeenCalled();

        const ids = [published, draft, hidden, anonymous, missing];
        mockRows({ id: published });
        const found = await request(app).post(path).set("Authorization", auth).send({ ids }).expect(200);
        expect(found.body).toEqual([published]);
        expect(found.headers["cache-control"]).toBe("no-store");
        expect(query).toHaveBeenCalledWith(expect.stringContaining("id = ANY"), [owner, ids]);

        mockRows();
        const otherAccount = await request(app).post(path)
            .set("Authorization", authorization(other)).send({ ids }).expect(200);
        expect(otherAccount.body).toEqual([]);
    });

    it("limits the default public page and rejects excessive pagination", async () => {
        mockRows({
            id: published,
            author_id: owner,
            status: "published",
            cursor_created_at: "2026-12-08T12:00:00.123456Z"
        });

        const first = await request(app).get("/api/posts");

        expect(first.status).toBe(200);
        expect(first.body[0]).not.toHaveProperty("author_id");
        expect(first.body[0].cursor_created_at).toEqual(
            expect.any(String)
        );

        expect(query).toHaveBeenLastCalledWith(
            expect.stringContaining("LIMIT"),
            [null, null, 20, 0]
        );

        await request(app).get("/api/posts?limit=51").expect(400);
        await request(app).get("/api/posts?offset=1001").expect(400);
    });

    it("rejects incomplete or invalid pagination cursors", async () => {
        const timestamp = "2026-12-08T12:00:00.123456Z";

        await request(app)
            .get("/api/posts")
            .query({ before: published })
            .expect(400);

        await request(app)
            .get("/api/posts")
            .query({ beforeCreatedAt: timestamp })
            .expect(400);

        await request(app)
            .get("/api/posts")
            .query({
                before: published,
                beforeCreatedAt: "invalid"
            })
            .expect(400);

        await request(app)
            .get("/api/posts")
            .query({
                before: published,
                beforeCreatedAt: timestamp,
                offset: 1
            })
            .expect(400);

        expect(query).not.toHaveBeenCalled();
    });

    const databaseTest = db ? it : it.skip;

    databaseTest.each(["deleted", "hidden"] as const)(
        "continues pagination after the cursor post is %s",
        async (change) => {
            if (!db) throw new Error("Test database required");

            await db.query(
                "UPDATE posts SET created_at = $1 WHERE id = $2",
                ["2026-12-08T12:00:00.123456Z", published]
            );

            await db.query(
                "UPDATE posts SET created_at = $1 WHERE id = $2",
                ["2026-12-08T12:00:00.123455Z", anonymous]
            );

            const first = await request(app)
                .get("/api/posts")
                .query({ limit: 1 })
                .expect(200);

            const cursor = first.body[0];

            expect(cursor.id).toBe(published);
            expect(cursor.cursor_created_at).toBe(
                "2026-12-08T12:00:00.123456Z"
            );

            if (change === "deleted") {
                await db.query(
                    "DELETE FROM posts WHERE id = $1",
                    [published]
                );
            } else {
                await db.query(
                    "UPDATE posts SET status = 'hidden' WHERE id = $1",
                    [published]
                );
            }

            const next = await request(app)
                .get("/api/posts")
                .query({
                    limit: 1,
                    before: cursor.id,
                    beforeCreatedAt: cursor.cursor_created_at
                })
                .expect(200);

            expect(next.body).toHaveLength(1);
            expect(next.body[0].id).toBe(anonymous);
        }
    );

    databaseTest("continues pagination when posts share a timestamp", async () => {
        if (!db) throw new Error("Test database required");

        const timestamp = "2026-12-08T12:00:00.123456Z";

        await db.query(
            "UPDATE posts SET created_at = $1 WHERE id IN ($2, $3)",
            [timestamp, published, anonymous]
        );

        const expectedIds = [published, anonymous].sort().reverse();

        const first = await request(app)
            .get("/api/posts")
            .query({ limit: 1 })
            .expect(200);

        expect(first.body).toHaveLength(1);

        const cursor = first.body[0];

        expect(cursor.id).toBe(expectedIds[0]);
        expect(cursor.cursor_created_at).toBe(timestamp);

        const next = await request(app)
            .get("/api/posts")
            .query({
                limit: 1,
                before: cursor.id,
                beforeCreatedAt: cursor.cursor_created_at
            })
            .expect(200);

        expect(next.body).toHaveLength(1);
        expect(next.body[0].id).toBe(expectedIds[1]);
    });

    it.each([draft, hidden, missing])("returns the same public 404 without content or metadata", async (id) => {
        for (const actor of [undefined, other, owner]) {
            mockRows();
            const req = request(app).get(`/api/posts/${id}`);
            if (actor) req.set("Authorization", authorization(actor));
            const response = await req;
            expect(response.status).toBe(404);
            expect(response.body).toEqual(notFound);
            expect(response.headers["cache-control"]).toBe("no-store");
            expect(query).toHaveBeenLastCalledWith(expect.stringContaining("AND p.status = 'published'"), [id]);
        }
    });

    it("stops serving a previously published post after withdrawal", async () => {
        mockRows({ id: published, status: "published" });
        expect((await request(app).get(`/api/posts/${published}`)).status).toBe(200);
        await db?.query("UPDATE posts SET status = 'hidden' WHERE id = $1", [published]);
        mockRows();
        const response = await request(app).get(`/api/posts/${published}`);
        expect(response.status).toBe(404);
        expect(response.body).toEqual(notFound);
        expect(response.headers["cache-control"]).toBe("no-store");
    });

    it("allows only the owner to load a draft through the private detail route", async () => {
        const path = `/api/posts/me/${draft}`;
        expect((await request(app).get(path)).status).toBe(401);
        mockRows();
        expect((await request(app).get(path).set("Authorization", authorization(other))).status).toBe(404);
        expect(query).toHaveBeenLastCalledWith(expect.stringContaining("AND p.author_id = $2"), [draft, other]);
        mockRows({ id: draft, status: "draft" });
        const response = await request(app).get(path).set("Authorization", authorization(owner));
        expect(response.status).toBe(200);
        expect(response.body).toMatchObject({ id: draft, status: "draft" });
        expect(response.headers["cache-control"]).toBe("no-store");
    });

    it("allows owner updates and deletes with ownership bound to each SQL statement", async () => {
        const path = `/api/posts/${draft}`;
        const auth = authorization(owner);
        mockRows({ id: draft, content: "Updated synthetic remembrance" });
        const updated = await request(app).put(path).set("Authorization", auth)
            .send({ content: "Updated synthetic remembrance" });
        expect(updated.status).toBe(200);
        expect(updated.body.content).toBe("Updated synthetic remembrance");
        expect(query).toHaveBeenLastCalledWith(expect.stringContaining("WHERE id = $2 AND author_id = $3"),
            ["Updated synthetic remembrance", draft, owner]);
        mockRows({ id: draft });
        expect((await request(app).delete(path).set("Authorization", auth)).status).toBe(204);
        expect(query).toHaveBeenLastCalledWith(expect.stringContaining("WHERE id = $1 AND author_id = $2"), [draft, owner]);
        if (db) expect((await db.query("SELECT id FROM posts WHERE id = $1", [draft])).rows).toEqual([]);
    });

    it.each([[published, 403], [hidden, 404], [anonymous, 403]])("rejects unrelated owner writes without changing the row", async (id, status) => {
        for (const method of ["put", "delete"] as const) {
            mockRows();
            if (!db) query.mockResolvedValueOnce({ rows: status === 403 ? [{ id }] : [] });
            const req = request(app)[method](`/api/posts/${id}`).set("Authorization", authorization(other));
            if (method === "put") req.send({ content: "Unauthorized change", author_id: other });
            expect((await req).status).toBe(status);
            expect(query).toHaveBeenCalledWith(expect.stringContaining("AND author_id ="),
                method === "put" ? ["Unauthorized change", id, other] : [id, other]);
        }
        if (db) {
            expect((await db.query("SELECT content, author_id FROM posts WHERE id = $1", [id])).rows)
                .toEqual([{ content: "Synthetic remembrance", author_id: id === anonymous ? null : owner }]);
        }
    });

    it("preserves explicitly authorized admin list and deletion", async () => {
        const adminPath = `/api/admin/posts/${hidden}`;
        expect((await request(app).delete(adminPath).set("Authorization", authorization(other))).status).toBe(403);
        const auth = authorization(other, "admin");
        mockRows({ id: hidden, status: "hidden" });
        const list = await request(app).get("/api/admin/posts").set("Authorization", auth);
        expect(list.status).toBe(200);
        expect(list.body).toEqual(expect.arrayContaining([expect.objectContaining({ id: hidden, status: "hidden" })]));
        if (db) {
            await db.query(`
                CREATE TABLE public.admin_audit_events (
                    occurred_at timestamptz NOT NULL DEFAULT now(),
                    actor_id uuid NOT NULL,
                    target_id uuid NOT NULL,
                    action text NOT NULL CHECK (action IN ('post_deleted', 'role_promoted', 'role_demoted'))
                )
            `);
        }
        mockRows({ id: hidden });
        expect((await request(app).delete(adminPath).set("Authorization", auth)).status).toBe(200);
        if (db) {
            expect((await db.query("SELECT id FROM posts WHERE id = $1", [hidden])).rows).toEqual([]);
            expect((await db.query(
                "SELECT actor_id, target_id, action FROM public.admin_audit_events WHERE target_id = $1",
                [hidden],
            )).rows).toEqual([{ actor_id: other, target_id: hidden, action: "post_deleted" }]);
        }
    });
});
