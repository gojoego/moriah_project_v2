import request from "supertest";
import app from "../app";
import { isDatabaseReady } from "../db";

jest.mock("../db", () => ({ isDatabaseReady: jest.fn() }));
const readiness = jest.mocked(isDatabaseReady);

beforeEach(() => jest.clearAllMocks());

describe("GET /health", () => {
  it("should return 200", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(readiness).not.toHaveBeenCalled();
  });
});

describe("GET /ready", () => {
  it.each([[true, 200, "ready"], [false, 503, "unavailable"]])(
    "returns database readiness with no caching or diagnostic details", async (available, status, bodyStatus) => {
      readiness.mockResolvedValueOnce(available);
      const res = await request(app).get("/ready");
      expect(res.status).toBe(status);
      expect(res.body).toEqual({ status: bodyStatus });
      expect(res.headers["cache-control"]).toBe("no-store");
    },
  );
});
