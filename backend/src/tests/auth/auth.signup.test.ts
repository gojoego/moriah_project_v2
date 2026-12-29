import request from "supertest";
import app from "../../app";
import { createHash } from "node:crypto";
import { sendSignupCodeEmail } from "../../services/email";
import { createUser, storeSignupChallenge } from "../../db/queries/users";

jest.mock("../../db/queries/users", () => ({
    createUser: jest.fn(),
    getUserByEmail: jest.fn(),
    storeSignupChallenge: jest.fn(),
}));
jest.mock("../../services/email", () => ({ sendSignupCodeEmail: jest.fn() }));

describe("POST /api/auth/signup", () => {
    beforeEach(() => jest.resetAllMocks());

    const email = "invited@example.invalid";
    const signup = { email, password: "Password123!", displayName: "Reader", acceptedTerms: true, ageConfirmed: true };

    it("requires mailbox proof and conceals denied registration", async () => {
        const missing = await request(app).post("/api/auth/signup").send(signup).expect(400);
        expect(createUser).not.toHaveBeenCalled();
        jest.mocked(createUser).mockResolvedValueOnce(null);
        await request(app).post("/api/auth/signup")
            .send({ ...signup, verificationCode: "a".repeat(32) }).expect(400, missing.body);
        expect(missing.body.token).toBeUndefined();
    });

    it("sends only eligible mailboxes an opaque code and stores only its hash", async () => {
        jest.mocked(storeSignupChallenge).mockResolvedValueOnce(true).mockResolvedValueOnce(null);
        const accepted = await request(app).post("/api/auth/signup/code").send({ email }).expect(202);
        expect(accepted.body.token).toBeUndefined();
        const [[recipient, code]] = jest.mocked(sendSignupCodeEmail).mock.calls;
        expect(recipient).toBe(email);
        expect(code).toMatch(/^[a-f0-9]{32}$/);
        expect(storeSignupChallenge).toHaveBeenCalledWith(email, createHash("sha256").update(code).digest("hex"));
        await request(app).post("/api/auth/signup/code")
            .send({ email: "other@example.invalid" }).expect(202, accepted.body);
        expect(sendSignupCodeEmail).toHaveBeenCalledTimes(1);
    });

    it("conceals delivery and policy failures and fails closed", async () => {
        const log = jest.spyOn(console, "error").mockImplementation(() => {});
        try {
            jest.mocked(storeSignupChallenge).mockResolvedValueOnce(true).mockRejectedValueOnce(new Error(email));
            jest.mocked(sendSignupCodeEmail).mockRejectedValueOnce(new Error("private provider detail"));
            const eligible = await request(app).post("/api/auth/signup/code").send({ email }).expect(202);
            await request(app).post("/api/auth/signup/code").send({ email }).expect(202, eligible.body);
            expect(sendSignupCodeEmail).toHaveBeenCalledTimes(1);
            expect(log.mock.calls).toEqual([["Signup verification delivery failed"], ["Signup verification request failed"]]);
            jest.mocked(createUser).mockRejectedValueOnce(new Error(email));
            const failed = await request(app).post("/api/auth/signup")
                .send({ ...signup, verificationCode: "a".repeat(32) }).expect(500);
            expect(failed.body).toEqual({ error: "Internal server error" });
            expect(JSON.stringify(log.mock.calls)).not.toContain(email);
        } finally {
            log.mockRestore();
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