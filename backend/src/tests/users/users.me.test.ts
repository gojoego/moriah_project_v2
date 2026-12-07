import { randomUUID } from "node:crypto";
import request from "supertest";
import jwt from "jsonwebtoken";
import app from "../../app";
import { getSessionAccount, getUserById } from "../../db/queries/users";
import { signToken } from "../../utils/jwt";

jest.mock("../../db/queries/users", () => ({
    getUserById: jest.fn(),
    getSessionAccount: jest.fn(),
}));

const id = "11111111-1111-1111-1111-111111111111";
const sessionVersion = randomUUID();

describe("GET /api/users/me", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it("returns the current user (200)", async () => {
        const token = signToken({ id, sessionVersion });
        expect(jwt.decode(token)).toEqual({
            sub: id, sv: sessionVersion, iss: "moriah-api", aud: "moriah-web",
            iat: expect.any(Number), exp: expect.any(Number),
        });

        jest.mocked(getSessionAccount).mockResolvedValue({ id, role: "user", session_version: sessionVersion });
        (getUserById as jest.Mock).mockResolvedValue({
            id,
            display_name: "Joe",
            email: "joe@test.com",
            role: "user",
        });

        const res = await request(app)
            .get("/api/users/me")
            .set("Authorization", `Bearer ${token}`);

        expect(res.status).toBe(200);
        expect(res.body.email).toBe("joe@test.com");
        expect(res.body.role).toBe("user");
    });

    it("returns 401 if no token is provided", async () => {
        const res = await request(app).get("/api/users/me");

        expect(res.status).toBe(401);
        expect(res.body.error).toBeDefined();
    });

    it("returns 401 if user is not found", async () => {
        const token = signToken({ id, sessionVersion });

        jest.mocked(getSessionAccount).mockResolvedValue(undefined);

        const res = await request(app)
            .get("/api/users/me")
            .set("Authorization", `Bearer ${token}`);

        expect(res.status).toBe(401);
        expect(res.body.error).toBe("Unauthorized");
    });
});