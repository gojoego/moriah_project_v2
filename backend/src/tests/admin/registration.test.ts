import { randomUUID } from "node:crypto";
import request from "supertest";
import app from "../../app";
import { getSessionAccount } from "../../db/queries/users";
import { changeSignupAccess, readSignupAccess } from "../../db/queries/registration";
import { signToken } from "../../utils/jwt";

jest.mock("../../db/queries/users", () => ({ getSessionAccount: jest.fn() }));
jest.mock("../../db/queries/registration", () => ({ changeSignupAccess: jest.fn(), readSignupAccess: jest.fn() }));

const path = "/api/admin/signup-access";
const id = randomUUID();
const sessionVersion = randomUUID();
const account = { id, role: "admin" as const, session_version: sessionVersion };
const bearer = "Bearer " + signToken({ id, sessionVersion });
const routes = [
    () => request(app).get(path),
    () => request(app).patch(path).send({ mode: "open" }),
    () => request(app).post(path + "/emails").send({ email: "reader@example.invalid" }),
    () => request(app).delete(path + "/emails/" + randomUUID()),
];

beforeEach(() => {
    jest.resetAllMocks();
    jest.mocked(getSessionAccount).mockResolvedValue(account);
});

it("protects every signup management route from anonymous, nonadmin and stale sessions", async () => {
    for (const send of routes) {
        await send().expect(401);
        jest.mocked(getSessionAccount).mockResolvedValueOnce({ ...account, role: "user" });
        await send().set("Authorization", bearer).expect(403);
        jest.mocked(getSessionAccount).mockResolvedValueOnce({ ...account, session_version: randomUUID() });
        await send().set("Authorization", bearer).expect(401);
    }
    expect(readSignupAccess).not.toHaveBeenCalled();
    expect(changeSignupAccess).not.toHaveBeenCalled();
});

it("rejects invalid modes, actor overrides, emails, pagination and IDs before SQL", async () => {
    for (const call of [
        request(app).get(path + "?offset=-1"),
        request(app).patch(path).send({ mode: "public" }),
        request(app).patch(path).send({ mode: "open", actor: id }),
        request(app).post(path + "/emails").send({ email: "invalid" }),
        request(app).post(path + "/emails").send({ email: "a@example.invalid", role: "admin" }),
        request(app).delete(path + "/emails/bad"),
    ]) await call.set("Authorization", bearer).expect(400);
    expect(readSignupAccess).not.toHaveBeenCalled();
    expect(changeSignupAccess).not.toHaveBeenCalled();
});

it("normalizes approvals and passes only the verified actor to the mutation", async () => {
    jest.mocked(changeSignupAccess).mockResolvedValueOnce("changed").mockResolvedValueOnce("forbidden");
    await request(app).post(path + "/emails").set("Authorization", bearer)
        .send({ email: " Reader@Example.invalid " }).expect("Cache-Control", "no-store").expect(201);
    expect(changeSignupAccess).toHaveBeenCalledWith({ id, sessionVersion, role: "admin" },
        { kind: "add", email: "reader@example.invalid" });
    await request(app).patch(path).set("Authorization", bearer).send({ mode: "open" }).expect(403);
});
