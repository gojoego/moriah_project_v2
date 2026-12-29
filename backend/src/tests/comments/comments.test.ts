import { once } from "node:events";
import { randomUUID } from "node:crypto";
import request from "supertest";
import app from "../../app";
import { pool } from "../../db";
import { getSessionAccount } from "../../db/queries/users";
import { signToken } from "../../utils/jwt";

jest.mock("../../db", () => ({ pool: { query: jest.fn() } }));
jest.mock("../../db/queries/users", () => ({ getSessionAccount: jest.fn() }));

const id = randomUUID();
const sessionVersion = randomUUID();
const account = { id, session_version: sessionVersion, role: "user" as const };
const bearer = `Bearer ${signToken({ id, sessionVersion })}`;
const post = randomUUID();
const item = { id: randomUUID(), author_name: "Reader", content: "Thanks", created_at: new Date().toISOString() };
const thread = `/api/posts/${post}/comments`;
const comment = `/api/comments/${item.id}`;
const moderation = `/api/admin/comments/${item.id}/status`;
const ownership = "/api/comments/me/ownership";
const query = jest.mocked(pool.query);
const create = (body: object) => request(app).post(thread).set("Authorization", bearer).send(body);

beforeEach(() => {
    jest.resetAllMocks();
    jest.mocked(getSessionAccount).mockResolvedValue(account);
});

it("batches public previews, strips private fields and limits each story separately", async () => {
    const other = randomUUID();
    const second = { ...item, id: randomUUID() };
    query.mockImplementation(() => ({ rows: [
        { ...item, post_id: post, author_id: id, email: "private@example.invalid" },
        { ...second, post_id: post }, { ...item, post_id: post, id: randomUUID() },
        { ...item, post_id: other },
    ] }));
    await request(app).post("/api/comments/previews").send({ postIds: [post, other] })
        .expect("Cache-Control", "no-store").expect(200, {
            [post]: { comments: [item, second], hasMore: true },
            [other]: { comments: [item], hasMore: false },
        });
    expect(query).toHaveBeenCalledTimes(1);
    expect(query).toHaveBeenCalledWith(expect.any(String), [[post, other], 3]);
});

it("rejects invalid or oversized preview batches before SQL", async () => {
    for (const body of [{}, { postIds: [] }, { postIds: ["bad"] },
        { postIds: Array(21).fill(post) }, { postIds: [post], status: "hidden" }]) {
        await request(app).post("/api/comments/previews").send(body).expect(400);
    }
    expect(query).not.toHaveBeenCalled();
});

it("lists only public fields and creates a trimmed comment with verified identity", async () => {
    query.mockImplementation(() => ({ rows: [{ ...item, author_id: id, email: "private@example.invalid" }] }));
    await request(app).get(thread).expect("Cache-Control", "no-store").expect(200, [item]);
    await create({ content: "  Thanks  " }).expect(201, item);
    expect(query).toHaveBeenLastCalledWith(expect.any(String), [post, id, "Thanks", sessionVersion]);
});

it("rejects untrusted fields, invalid bounds, malformed IDs and bodies before SQL", async () => {
    for (const body of [{}, { content: " \n " }, { content: 5 }, { content: "x".repeat(2001) },
        { content: "x", author_id: id }, { content: "x", post_id: post }, { content: "x", status: "hidden" }]) {
        await create(body).expect(400);
    }
    for (const suffix of ["?limit=51", "?offset=1001", "?after=" + id, "?afterCreatedAt=bad"]) {
        await request(app).get(thread + suffix).expect(400);
    }
    for (const afterCreatedAt of ["0000-01-01T00:00:00Z", "2026-01-01T00:00:00+20:00", "2026-01-01T00:00:00.1234567Z"]) {
        await request(app).get(thread).query({ after: id, afterCreatedAt }).expect(400);
    }
    await request(app).get("/api/posts/bad/comments").expect(400);
    await request(app).post("/api/posts/bad/comments").set("Authorization", bearer).send({ content: "x" }).expect(400);
    await request(app).delete("/api/comments/bad").set("Authorization", bearer).expect(400);
    for (const ids of [[], ["invalid"], Array(51).fill(id)]) {
        await request(app).post(ownership).set("Authorization", bearer).send({ ids }).expect(400);
    }
    expect(query).not.toHaveBeenCalled();
});

it("requires a live session and an administrator for moderation", async () => {
    await request(app).post(thread).expect(401);
    await request(app).delete(comment).expect(401);
    await request(app).post(ownership).expect(401);
    await request(app).patch(moderation).expect(401);
    await request(app).patch(moderation).set("Authorization", bearer).send({ status: "hidden" }).expect(403);
    jest.mocked(getSessionAccount).mockResolvedValue({ ...account, role: "admin" });
    await request(app).patch(moderation).set("Authorization", bearer).send({ status: "draft" }).expect(400);
    jest.mocked(getSessionAccount).mockResolvedValue({ ...account, session_version: randomUUID() });
    await create({ content: "x" }).expect(401);
    expect(query).not.toHaveBeenCalled();
});

it("returns only owned IDs and conceals unavailable targets", async () => {
    query.mockImplementationOnce(() => ({ rows: [{ id: item.id }] }));
    await request(app).post(ownership).set("Authorization", bearer).send({ ids: [item.id, post] }).expect(200, [item.id]);
    query.mockImplementation(() => ({ rows: [], rowCount: 0 }));
    await request(app).delete(comment).set("Authorization", bearer).expect(404);
    await request(app).get(thread).expect(404);
    await create({ content: "x" }).expect(404);
});

it("isolates the creation budget from auth, administration, posts and feedback", async () => {
    const client = { "X-Forwarded-For": "192.0.2.55" };
    const server = app.listen(0, "127.0.0.1");
    await once(server, "listening");
    try {
        const api = request(server);
        for (let i = 0; i < 100; i++) await api.post(thread).set(client).expect(401);
        await api.post(thread).set(client).expect(429);
        await api.post("/api/auth/logout").set(client).expect(401);
        await api.get("/api/admin/stats").set(client).expect(401);
        await api.post("/api/feedback").set(client).expect(401);
        await api.get(thread + "?limit=0").set(client).expect(400);
    } finally {
        server.close();
    }
});

it("only accepts supported moderation fields and returns no comment data", async () => {
    jest.mocked(getSessionAccount).mockResolvedValue({ ...account, role: "admin" });
    await request(app).patch("/api/admin/comments/bad/status")
        .set("Authorization", bearer).send({ status: "hidden" }).expect(400);
    await request(app).patch(moderation).set("Authorization", bearer)
        .send({ status: "hidden", content: "replacement" }).expect(400);
    expect(query).not.toHaveBeenCalled();
    query.mockImplementationOnce(() => ({ rows: [{ id: item.id }] }));
    await request(app).patch(moderation).set("Authorization", bearer).send({ status: "hidden" }).expect(204);
    expect(query).toHaveBeenCalledWith(expect.any(String), [item.id, "hidden", id, sessionVersion]);
});
