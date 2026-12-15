import express from "express";
import request from "supertest";
import { createApp } from "../src/app";
import { UserRole } from "../src/constants/roles";
import { authenticateJwt } from "../src/middlewares/authenticateJwt";
import { globalErrorHandler } from "../src/middlewares/globalErrorHandler";
import { requireRole } from "../src/middlewares/requireRole";
import { runDeterministicSeed } from "../src/scripts/seed";
import {
  clearInMemoryDatabase,
  startInMemoryReplicaSet,
  stopInMemoryReplicaSet
} from "./helpers/dbTestHelper";

const TEST_GOOGLE_CLIENT_ID = "1234567890-testclient.apps.googleusercontent.com";

function mockGoogleTokenInfoResponse(payload: Record<string, unknown>, ok = true): void {
  jest.spyOn(global, "fetch").mockResolvedValueOnce({
    ok,
    status: ok ? 200 : 400,
    json: async () => payload
  } as unknown as Response);
}

describe("Epica 2.2 / 6.1 — Social Login Google OAuth2 Reale & Middleware RBAC", () => {
  const app = createApp();
  const originalGoogleClientId = process.env.GOOGLE_CLIENT_ID;

  beforeAll(async () => {
    await startInMemoryReplicaSet();
  });

  beforeEach(async () => {
    process.env.GOOGLE_CLIENT_ID = TEST_GOOGLE_CLIENT_ID;
    jest.restoreAllMocks();
    await clearInMemoryDatabase();
    await runDeterministicSeed();
  });

  afterAll(async () => {
    jest.restoreAllMocks();
    if (originalGoogleClientId === undefined) {
      delete process.env.GOOGLE_CLIENT_ID;
    } else {
      process.env.GOOGLE_CLIENT_ID = originalGoogleClientId;
    }
    await stopInMemoryReplicaSet();
  });

  it("esegue provisioning sicuro di un nuovo account tramite Google OAuth2 con ruolo base CITIZEN", async () => {
    mockGoogleTokenInfoResponse({
      sub: "google-sub-999001",
      email: "luca.google@trentoviva.it",
      email_verified: "true",
      name: "Luca Trentini",
      picture: "https://example.com/avatar.png",
      aud: TEST_GOOGLE_CLIENT_ID,
      iss: "https://accounts.google.com",
      exp: Math.floor(Date.now() / 1000) + 3600
    });

    const res = await request(app)
      .post("/api/v1/auth/google")
      .send({ idToken: "eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.valid.token" });

    expect(res.status).toBe(200);
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({
      email: "luca.google@trentoviva.it",
      fullName: "Luca Trentini",
      role: UserRole.CITIZEN,
      roles: [UserRole.CITIZEN]
    });
  });

  it("rifiuta token con audience non corrispondente e non accetta più token google-mock", async () => {
    mockGoogleTokenInfoResponse({
      sub: "google-sub-wrong-aud",
      email: "wrong.aud@trentoviva.it",
      email_verified: true,
      aud: "altro-client-id.apps.googleusercontent.com",
      iss: "https://accounts.google.com"
    });

    const wrongAudRes = await request(app)
      .post("/api/v1/auth/google")
      .send({ idToken: "eyJhbGciOiJSUzI1NiJ9.wrong.aud" });
    expect(wrongAudRes.status).toBe(401);

    mockGoogleTokenInfoResponse({ error_description: "Invalid Value" }, false);
    const mockTokenRes = await request(app)
      .post("/api/v1/auth/google")
      .send({ idToken: "google-mock:eyJzdWIiOiIxMjMiLCJlbWFpbCI6ImFAYi5pdCJ9" });
    expect(mockTokenRes.status).toBe(401);
  });

  it("impedisce l'autoassegnazione di ruoli istituzionali (ADMIN / PUBLIC_ENTITY) anche tramite Google OAuth2", async () => {
    const res = await request(app)
      .post("/api/v1/auth/google")
      .send({ idToken: "eyJhbGciOiJSUzI1NiJ9.any.token", role: UserRole.ADMIN });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe("FORBIDDEN");
  });

  it("protegge /api/v1/spaces con JWT reale: consente CREATOR (anche cumulabile) e nega CITIZEN/LANDLORD con 403", async () => {
    const creatorLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({
        email: "creatore.dolomiti@trentoviva.it",
        password: "TrentoViva2026!"
      });
    expect(creatorLogin.status).toBe(200);

    const creatorSpaces = await request(app)
      .get("/api/v1/spaces")
      .set("Authorization", `Bearer ${creatorLogin.body.accessToken}`);
    expect(creatorSpaces.status).toBe(200);
    expect(Array.isArray(creatorSpaces.body.data)).toBe(true);

    const hybridReg = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "doppio.ruolo@trentoviva.it",
        password: "PasswordSicura2026!",
        fullName: "Sara Ferretti",
        roles: [UserRole.CREATOR, UserRole.LANDLORD]
      });
    expect(hybridReg.status).toBe(201);

    const hybridSpaces = await request(app)
      .get("/api/v1/spaces")
      .set("Authorization", `Bearer ${hybridReg.body.accessToken}`);
    expect(hybridSpaces.status).toBe(200);

    const landlordLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({
        email: "proprietario.belenzani@trentoviva.it",
        password: "TrentoViva2026!"
      });
    expect(landlordLogin.status).toBe(200);

    const forbiddenLandlord = await request(app)
      .get("/api/v1/spaces")
      .set("Authorization", `Bearer ${landlordLogin.body.accessToken}`);
    expect(forbiddenLandlord.status).toBe(403);
    expect(forbiddenLandlord.body.code).toBe("FORBIDDEN");
  });

  it("verifica autorizzazione incrociata su tutti i 5 ruoli tramite authenticateJwt e requireRole", async () => {
    const testApp = express();
    testApp.use(express.json());
    testApp.get("/admin-only", authenticateJwt, requireRole(UserRole.ADMIN), (_req, res) => {
      res.status(200).json({ ok: true });
    });
    testApp.get(
      "/municipality-only",
      authenticateJwt,
      requireRole(UserRole.PUBLIC_ENTITY),
      (_req, res) => {
        res.status(200).json({ ok: true });
      }
    );
    testApp.get(
      "/landlord-or-creator",
      authenticateJwt,
      requireRole(UserRole.LANDLORD, UserRole.CREATOR),
      (_req, res) => {
        res.status(200).json({ ok: true });
      }
    );
    testApp.use(globalErrorHandler);

    const unauth = await request(testApp).get("/admin-only");
    expect(unauth.status).toBe(401);

    const adminLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "admin@trentoviva.it", password: "TrentoViva2026!" });
    const adminToken = adminLogin.body.accessToken as string;

    expect(
      (await request(testApp).get("/admin-only").set("Authorization", `Bearer ${adminToken}`)).status
    ).toBe(200);
    expect(
      (
        await request(testApp)
          .get("/municipality-only")
          .set("Authorization", `Bearer ${adminToken}`)
      ).status
    ).toBe(403);

    const muniLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "comune@comune.trento.it", password: "TrentoViva2026!" });
    const muniToken = muniLogin.body.accessToken as string;

    expect(
      (
        await request(testApp)
          .get("/municipality-only")
          .set("Authorization", `Bearer ${muniToken}`)
      ).status
    ).toBe(200);
    expect(
      (await request(testApp).get("/admin-only").set("Authorization", `Bearer ${muniToken}`)).status
    ).toBe(403);

    const citizenLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "cittadino.demo@trentoviva.it", password: "TrentoViva2026!" });
    const citizenToken = citizenLogin.body.accessToken as string;

    expect(
      (
        await request(testApp)
          .get("/landlord-or-creator")
          .set("Authorization", `Bearer ${citizenToken}`)
      ).status
    ).toBe(403);
  });
});
