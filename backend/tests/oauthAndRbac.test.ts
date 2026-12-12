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

function encodeMockGoogleToken(payload: Record<string, unknown>): string {
  const b64 = Buffer.from(JSON.stringify(payload), "utf8")
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  return `google-mock:${b64}`;
}

describe("Epica 2.2 — Social Login Google OAuth2 & Middleware RBAC", () => {
  const app = createApp();

  beforeAll(async () => {
    await startInMemoryReplicaSet();
  });

  beforeEach(async () => {
    await clearInMemoryDatabase();
    await runDeterministicSeed();
  });

  afterAll(async () => {
    await stopInMemoryReplicaSet();
  });

  it("esegue provisioning sicuro di un nuovo account tramite Google OAuth2 con ruolo base CITIZEN", async () => {
    const idToken = encodeMockGoogleToken({
      sub: "google-sub-999001",
      email: "luca.google@trentoviva.it",
      email_verified: true,
      name: "Luca Trentini",
      picture: "https://example.com/avatar.png"
    });

    const res = await request(app)
      .post("/api/v1/auth/google")
      .send({ idToken });

    expect(res.status).toBe(200);
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({
      email: "luca.google@trentoviva.it",
      fullName: "Luca Trentini",
      role: UserRole.CITIZEN,
      roles: [UserRole.CITIZEN]
    });
  });

  it("impedisce l'autoassegnazione di ruoli istituzionali (ADMIN / PUBLIC_ENTITY) anche tramite Google OAuth2", async () => {
    const idToken = encodeMockGoogleToken({
      sub: "google-sub-999002",
      email: "intruso@trentoviva.it",
      email_verified: true,
      name: "Intruso"
    });

    const res = await request(app)
      .post("/api/v1/auth/google")
      .send({ idToken, role: UserRole.ADMIN });

    expect(res.status).toBe(403);
    expect(res.body.code).toBe("FORBIDDEN");
  });

  it("protegge /api/v1/spaces con JWT reale: consente CREATOR (anche cumulabile) e nega CITIZEN/LANDLORD con 403", async () => {
    // Login reale come Creatore seed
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

    // Registrazione con ruoli cumulabili CREATOR + LANDLORD -> accesso consentito ai locali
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

    // Login come solo LANDLORD -> 403 FORBIDDEN sul catalogo ricerca locali per Creatori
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

    // Senza token -> 401 UNAUTHORIZED
    const unauth = await request(testApp).get("/admin-only");
    expect(unauth.status).toBe(401);

    // Login ADMIN -> accede a /admin-only ma non a /municipality-only (403)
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

    // Login PUBLIC_ENTITY -> accede a /municipality-only ma non a /admin-only (403)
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

    // Login CITIZEN -> 403 su /landlord-or-creator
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