import request from "supertest";
import app from "../../app";
import { getUserByEmail } from "../../db/queries/users";

jest.mock("../../db/queries/users", () => ({
    getUserByEmail: jest.fn(),
}));

describe("Authentication request boundaries", () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it("rejects JSON above the parser limit before handling the login", async () => {
        const log = jest.spyOn(console, "error").mockImplementation(() => {});
        try {
            const response = await request(app)
                .post("/api/auth/login")
                .send({ email: "limit@example.com", password: "a".repeat(101 * 1024) });

            expect(response.status).toBe(500);
            expect(response.body).toEqual({ error: "Internal server error" });
            expect(getUserByEmail).not.toHaveBeenCalled();
        } finally {
            log.mockRestore();
        }
    });

    it("rejects signup outside the invite list after valid legal acceptance", async () => {
        const env = jest.replaceProperty(process, "env", {
            ...process.env,
            BETA_ALLOWED_EMAILS: "invited@example.com",
        });
        try {
            const response = await request(app)
                .post("/api/auth/signup")
                .send({
                    email: "uninvited@example.com",
                    password: "Password123!",
                    displayName: "Uninvited User",
                    acceptedTerms: true,
                    ageConfirmed: true,
                });

            expect(response.status).toBe(403);
            expect(response.body).toEqual({ error: "Signups are currently invite-only." });
        } finally {
            env.restore();
        }
    });

    it("keeps the account login limit across different client IPs", async () => {
        const lookup = jest.mocked(getUserByEmail).mockResolvedValue(null);
        const credentials = { email: "rate-limit@example.com", password: "Password123!" };

        for (let attempt = 0; attempt < 10; attempt += 1) {
            const response = await request(app)
                .post("/api/auth/login")
                .set("X-Forwarded-For", "192.0.2.10")
                .send(credentials);
            expect(response.status).toBe(401);
        }

        const blocked = await request(app)
            .post("/api/auth/login")
            .set("X-Forwarded-For", "192.0.2.11")
            .send(credentials);

        expect(blocked.status).toBe(429);
        expect(lookup).toHaveBeenCalledTimes(10);
    });

    it("tracks the general auth rate limit per trusted client IP", async () => {
        const submit = (ip: string) => request(app)
            .post("/api/auth/signup")
            .set("X-Forwarded-For", ip)
            .send({});

        const first = await submit("192.0.2.20");
        const second = await submit("192.0.2.20");
        const other = await submit("192.0.2.21");

        expect([first.status, second.status, other.status]).toEqual([400, 400, 400]);
        expect(first.headers["ratelimit-remaining"]).toBe("99");
        expect(second.headers["ratelimit-remaining"]).toBe("98");
        expect(other.headers["ratelimit-remaining"]).toBe("99");
    });
});
