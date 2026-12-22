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
const token = signToken({ id, sessionVersion });
const body = { category: "general", message: "  Synthetic feedback  " };
const submit = (extra = {}) => request(app).post("/api/feedback")
    .set("Authorization", `Bearer ${token}`).send({ ...body, ...extra });

beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(getSessionAccount).mockResolvedValue({ id, session_version: sessionVersion, role: "user" });
});

it("requires a current account", async () => {
    await request(app).post("/api/feedback").send(body).expect(401);
    jest.mocked(getSessionAccount).mockResolvedValueOnce(undefined);
    await submit().expect(401);
    expect(pool.query).not.toHaveBeenCalled();
});

it("uses only verified identity and insertable columns without returning private data", async () => {
    await submit().expect(201, { success: true });
    expect(pool.query).toHaveBeenCalledWith(expect.stringMatching(/insert into (public\.)?feedback/i),
        [id, "general", "Synthetic feedback", null, false]);
    expect(pool.query).not.toHaveBeenCalledWith(expect.stringMatching(/returning/i), expect.anything());
    const message = "🌱".repeat(2000);
    await submit({ message, contact_email: " test@example.org ", contact_consent: true }).expect(201);
    expect(pool.query).toHaveBeenLastCalledWith(expect.any(String), [id, "general", message, "test@example.org", true]);
});

it.each([
    { user_id: randomUUID() }, { category: "other" }, { message: " 123456789 " },
    { message: "a".repeat(2001) }, { contact_email: "test@example.org" },
    { contact_consent: true }, { contact_consent: "true" },
    { contact_email: "invalid", contact_consent: true },
])("rejects invalid payload %# without writing", async extra => {
    await submit(extra).expect(400);
    expect(pool.query).not.toHaveBeenCalled();
});

it("keeps database diagnostics out of responses and logs", async () => {
    const log = jest.spyOn(console, "error").mockImplementation(() => {});
    try {
        jest.mocked(pool.query).mockImplementationOnce(() => { throw new Error(body.message); });
        const response = await submit().expect(500);
        expect(JSON.stringify([response.body, log.mock.calls])).not.toContain(body.message.trim());
    } finally {
        log.mockRestore();
    }
});

it("keeps the shared auth and admin budget intact when feedback is exhausted", async () => {
    const client = { "X-Forwarded-For": "192.0.2.42" };
    // The IP limiter runs before authentication, so no account or writes are needed.
    for (let i = 0; i < 100; i++) {
        await request(app).post("/api/feedback").set(client).expect(401);
    }
    await request(app).post("/api/feedback").set(client).expect(429);

    const logout = await request(app).post("/api/auth/logout").set(client);
    const stats = await request(app).get("/api/admin/stats").set(client);
    expect([logout.status, stats.status]).toEqual([401, 401]);
    expect(logout.headers["ratelimit-remaining"]).toBe("99");
    expect(stats.headers["ratelimit-remaining"]).toBe("98");
});
