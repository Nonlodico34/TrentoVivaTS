import request from "supertest";
import { createApp } from "../src/app";

describe("Healthcheck endpoints (Gate Sprint 0)", () => {
  const app = createApp();

  it("GET / risponde 200 con status ok", async () => {
    const res = await request(app).get("/");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });

  it("GET /health risponde 200 con status ok e timestamp ISO", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.body.service).toBe("trentoviva-backend");
    expect(typeof res.body.timestamp).toBe("string");
  });
});
