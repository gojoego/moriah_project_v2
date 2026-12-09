import request from "supertest";
import app from "../../app";
import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";

jest.mock("../../db/queries/users", () => ({
    getSessionAccount: jest.fn(),
    revokeAccountSessions: jest.fn(),
}));
const { getSessionAccount, revokeAccountSessions } = jest.requireMock("../../db/queries/users");
const id = randomUUID();
const version = randomUUID();
const key = process.env.JWT_SECRET ?? "dev-only-secret";

function token(overrides: jwt.SignOptions = {}) {
    // Legacy claims are synthetic bait: authorization must ignore them.
    return jwt.sign({ id, role: "admin", sv: version }, key, {
        subject: id, algorithm: "HS256", issuer: "moriah-api", audience: "moriah-web",
        expiresIn: "24h", ...overrides,
    });
}

jest.mock("../../db/queries/admin", () => ({
    getAllUsersAdmin: jest.fn(),
    getAllPostsAdmin: jest.fn(),
    deletePostAdmin: jest.fn(),
    updateUserRole: jest.fn(),
}));


import {
    getAllUsersAdmin,
    updateUserRole,
} from "../../db/queries/admin";


const mockGetAllUsers = jest.mocked(getAllUsersAdmin);


describe("Admin authorization", () => {

    beforeEach(() => {
        jest.clearAllMocks();
    });


    it("reports a conflict when the last administrator cannot be demoted", async () => {
        getSessionAccount.mockResolvedValue({ id, role: "admin", session_version: version });
        jest.mocked(updateUserRole).mockRejectedValueOnce({ code: "23514", constraint: "last_administrator" });
        const response = await request(app).patch(`/api/admin/users/${id}/role`)
            .set("Authorization", `Bearer ${token()}`).send({ role: "user" });
        expect(response.status).toBe(409);
        expect(response.body).toEqual({ error: "The last administrator cannot be removed or demoted." });
    });

    it("rejects a signed administrative token for a deleted account", async () => {
        getSessionAccount.mockResolvedValue(null);
        const result = await request(app).get("/api/admin/users").set("Authorization", `Bearer ${token()}`);
        expect(result.status).toBe(401);
        expect(mockGetAllUsers).not.toHaveBeenCalled();
    });

    it.each(["password reset", "role demotion"])("rejects an earlier generation after %s", async () => {
        getSessionAccount.mockResolvedValue({ id, role: "user", session_version: randomUUID() });
        expect((await request(app).get("/api/admin/users").set("Authorization", `Bearer ${token()}`)).status)
            .toBe(401);
    });

    it.each([
        { expiresIn: -1 },
        { algorithm: "HS384" },
        { issuer: "unexpected" },
        { audience: "unexpected" },
    ] satisfies jwt.SignOptions[])("rejects expired or unexpected JWT settings", async (options) => {
        expect((await request(app).get("/api/admin/users").set("Authorization", `Bearer ${token(options)}`)).status)
            .toBe(401);
        expect(getSessionAccount).not.toHaveBeenCalled();
    });

    it("rejects invalid signatures", async () => {
        const invalid = jwt.sign({ id, role: "admin" }, "synthetic-wrong-key");
        expect((await request(app).get("/api/admin/users").set("Authorization", `Bearer ${invalid}`)).status)
            .toBe(401);
        expect(getSessionAccount).not.toHaveBeenCalled();
    });

    it("revokes the account generation via logout and rejects the same bearer", async () => {
        const bearer = `Bearer ${token()}`;
        getSessionAccount.mockResolvedValue({ id, role: "admin", session_version: version });
        revokeAccountSessions.mockImplementation(async () => {
            getSessionAccount.mockResolvedValue({ id, role: "admin", session_version: randomUUID() });
        });
        expect((await request(app).post("/api/auth/logout").set("Authorization", bearer)).status).toBe(204);
        expect(revokeAccountSessions).toHaveBeenCalledWith(id, version);
        expect((await request(app).get("/api/admin/users").set("Authorization", bearer)).status).toBe(401);
    });

    describe("GET /api/admin/users", () => {


        it("returns 401 when no token is provided", async () => {

            const res = await request(app)
                .get("/api/admin/users");


            expect(res.status).toBe(401);

        });



        it("returns 403 when user is not an admin", async () => {

            getSessionAccount.mockResolvedValue({ id, role: "user", session_version: version });

            const res = await request(app)
                .get("/api/admin/users")
                .set(
                    "Authorization",
                    `Bearer ${token()}`
                );


            expect(res.status).toBe(403);

        });



        it("allows admins to access users", async () => {

            getSessionAccount.mockResolvedValue({ id, role: "admin", session_version: version });

            mockGetAllUsers.mockResolvedValue([
                {
                    id: "user-1",
                    display_name: "Test User",
                    email: "test@test.com",
                    role: "user",
                },
            ]);


            const res = await request(app)
                .get("/api/admin/users")
                .set(
                    "Authorization",
                    `Bearer ${token()}`
                );


            expect(res.status).toBe(200);
            expect(Array.isArray(res.body)).toBe(true);

        });

    });

});