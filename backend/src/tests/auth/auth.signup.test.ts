import request from "supertest";
import app from "../../app";
import { createHash } from "node:crypto";
import { sendSignupCodeEmail } from "../../services/email";
import { createUser, getUserByEmail, storeSignupChallenge } from "../../db/queries/users";

jest.mock("../../db/queries/users", () => ({
    createUser: jest.fn(),
    getUserByEmail: jest.fn(),
    storeSignupChallenge: jest.fn(),
}));
jest.mock("../../services/email", () => ({ sendSignupCodeEmail: jest.fn() }));

describe("POST /api/auth/signup", () => {
    it("does not create an invited account or issue a token without mailbox proof", async () => {
        const env = jest.replaceProperty(process, "env", {
            ...process.env,
            BETA_ALLOWED_EMAILS: "invited@example.invalid",
        });
        try {
            const response = await request(app).post("/api/auth/signup").send({
                email: "invited@example.invalid",
                password: "Password123!",
                displayName: "Invited User",
                acceptedTerms: true,
                ageConfirmed: true,
            });
            expect(createUser).not.toHaveBeenCalled();
            expect(response.status).toBe(400);
            expect(response.body.token).toBeUndefined();
        } finally {
            env.restore();
        }
    });

    it("sends the invited mailbox an opaque code and stores only its hash", async () => {
        const email = "invited@example.invalid";
        const env = jest.replaceProperty(process, "env", {
            ...process.env,
            BETA_ALLOWED_EMAILS: email,
        });
        try {
            jest.mocked(storeSignupChallenge).mockResolvedValueOnce(true);
            const accepted = await request(app).post("/api/auth/signup/code").send({ email });
            expect(accepted.status).toBe(202);
            expect(accepted.body.token).toBeUndefined();
            const [[recipient, code]] = jest.mocked(sendSignupCodeEmail).mock.calls;
            expect(recipient).toBe(email);
            expect(code).toMatch(/^[a-f0-9]{32}$/);
            expect(storeSignupChallenge).toHaveBeenCalledWith(email, createHash("sha256").update(code).digest("hex"));

            const uninvited = await request(app).post("/api/auth/signup/code")
                .send({ email: "other@example.invalid" });
            expect(uninvited.body).toEqual(accepted.body);
            expect(sendSignupCodeEmail).toHaveBeenCalledTimes(1);
            expect(getUserByEmail).toHaveBeenCalledTimes(1);
        } finally {
            env.restore();
        }
    });

    it("returns the same accepted response when signup mail delivery fails", async () => {
        const email = "delivery@example.invalid";
        const env = jest.replaceProperty(process, "env", {
            ...process.env,
            BETA_ALLOWED_EMAILS: email,
        });
        const log = jest.spyOn(console, "error").mockImplementation(() => {});
        try {
            jest.mocked(storeSignupChallenge).mockResolvedValueOnce(true);
            jest.mocked(sendSignupCodeEmail).mockRejectedValueOnce(new Error("private provider detail"));
            const eligible = await request(app).post("/api/auth/signup/code").send({ email });
            const ineligible = await request(app).post("/api/auth/signup/code")
                .send({ email: "not-invited@example.invalid" });
            expect(eligible.status).toBe(202);
            expect(ineligible.status).toBe(202);
            expect(eligible.body).toEqual(ineligible.body);
            expect(log.mock.calls).toEqual([["Signup verification delivery failed"]]);
        } finally {
            log.mockRestore();
            env.restore();
        }
    });

    it("returns 400 when fields are missing", async () => {
        const res = await request(app)
            .post("/api/auth/signup")
            .send({});

        expect(res.status).toBe(400);
    });

    it("returns 400 when terms are not accepted", async () => {
        const res = await request(app)
            .post("/api/auth/signup")
            .send({
                email: "test@example.com",
                password: "password123",
                displayName: "Test User",
                acceptedTerms: false,
                ageConfirmed: true,
            });

        expect(res.status).toBe(400);
    });

    it("returns 400 when acceptedTerms is missing", async () => {
        const res = await request(app)
            .post("/api/auth/signup")
            .send({
                email: "test@example.com",
                password: "password123",
                displayName: "Test User",
                ageConfirmed: true,
            });

        expect(res.status).toBe(400);
    });

    it("returns 400 when age is not confirmed", async () => {
        const res = await request(app)
            .post("/api/auth/signup")
            .send({
                email: "test@example.com",
                password: "password123",
                displayName: "Test User",
                acceptedTerms: true,
                ageConfirmed: false,
            });

        expect(res.status).toBe(400);
    });

    it("returns 400 when ageConfirmed is missing", async () => {
        const res = await request(app)
            .post("/api/auth/signup")
            .send({
                email: "test@example.com",
                password: "password123",
                displayName: "Test User",
                acceptedTerms: true,
            });

        expect(res.status).toBe(400);
    });
});