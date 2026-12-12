import request from "supertest";
import { createApp } from "../src/app";
import { UserRole } from "../src/constants/roles";
import { UserModel } from "../src/models/User.model";
import { clearInMemoryDatabase, startInMemoryReplicaSet, stopInMemoryReplicaSet } from "./helpers/dbTestHelper";

describe("Epica 2.1 — Registrazione, Hashing Sicuro & Login Credenziali (/api/v1/auth/*)", () => {
  const app = createApp();

  beforeAll(async () => {
    await startInMemoryReplicaSet();
  });

  afterAll(async () => {
    await stopInMemoryReplicaSet();
  });

  beforeEach(async () => {
    await clearInMemoryDatabase();
  });

  it("registra un nuovo Cittadino di default e restituisce sessione JWT senza esporre passwordHash", async () => {
    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "  Giulia.Rossi@TrentoViva.it ",
        password: "PasswordSicura2026!",
        fullName: "Giulia Rossi"
      });

    expect(res.status).toBe(201);
    expect(res.body.accessToken).toEqual(expect.any(String));
    expect(res.body.refreshToken).toEqual(expect.any(String));
    expect(res.body.expiresIn).toEqual(expect.any(String));
    expect(res.body.user).toMatchObject({
      email: "giulia.rossi@trentoviva.it",
      fullName: "Giulia Rossi",
      role: UserRole.CITIZEN,
      roles: [UserRole.CITIZEN]
    });
    expect(res.body.user.passwordHash).toBeUndefined();
    expect(res.body.user.password).toBeUndefined();

    const saved = await UserModel.findOne({ email: "giulia.rossi@trentoviva.it" }).select("+passwordHash");
    expect(saved).not.toBeNull();
    expect(saved?.passwordHash).toBeDefined();
    expect(saved?.passwordHash).not.toBe("PasswordSicura2026!");
  });

  it("supporta la registrazione con ruoli operativi cumulabili CREATOR + LANDLORD", async () => {
    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "ibrido@trentoviva.it",
        password: "PasswordSicura2026!",
        fullName: "Marco Bianchi",
        roles: [UserRole.CREATOR, UserRole.LANDLORD],
        organizationName: "Atelier Dolomiti",
        vatOrTaxCode: "02611120229",
        phone: "+39 0461 123456"
      });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe(UserRole.CREATOR);
    expect(res.body.user.roles).toEqual(
      expect.arrayContaining([UserRole.CITIZEN, UserRole.CREATOR, UserRole.LANDLORD])
    );
    expect(res.body.user.organizationName).toBe("Atelier Dolomiti");
  });

  it("vieta l'autoassegnazione di ruoli istituzionali (ADMIN o PUBLIC_ENTITY) con 403 FORBIDDEN", async () => {
    const adminAttempt = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "fake.admin@trentoviva.it",
        password: "PasswordSicura2026!",
        fullName: "Fake Admin",
        role: UserRole.ADMIN
      });

    expect(adminAttempt.status).toBe(403);
    expect(adminAttempt.body.code).toBe("FORBIDDEN");

    const publicAttempt = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "fake.comune@trentoviva.it",
        password: "PasswordSicura2026!",
        fullName: "Fake Comune",
        roles: [UserRole.CITIZEN, UserRole.PUBLIC_ENTITY]
      });

    expect(publicAttempt.status).toBe(403);
    expect(publicAttempt.body.code).toBe("FORBIDDEN");
  });

  it("rifiuta email duplicata (409 CONFLICT) e password non conforme (400 VALIDATION_ERROR)", async () => {
    const weakPassword = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "debole@trentoviva.it",
        password: "abc",
        fullName: "Utente Debole"
      });
    expect(weakPassword.status).toBe(400);
    expect(weakPassword.body.code).toBe("VALIDATION_ERROR");

    const first = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "duplicata@trentoviva.it",
        password: "PasswordSicura2026!",
        fullName: "Primo Utente"
      });
    expect(first.status).toBe(201);

    const duplicate = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "DUPLICATA@trentoviva.it",
        password: "AltraPassword2026!",
        fullName: "Secondo Utente"
      });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.code).toBe("CONFLICT");
  });

  it("autentica con credenziali valide (200 OK) e respinge password errata o utente inesistente (401 UNAUTHORIZED)", async () => {
    await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "creatore@trentoviva.it",
        password: "PasswordSicura2026!",
        fullName: "Chiara Zanella",
        role: UserRole.CREATOR
      });

    const validLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({
        email: "creatore@trentoviva.it",
        password: "PasswordSicura2026!"
      });

    expect(validLogin.status).toBe(200);
    expect(validLogin.body.accessToken).toEqual(expect.any(String));
    expect(validLogin.body.refreshToken).toEqual(expect.any(String));
    expect(validLogin.body.user.email).toBe("creatore@trentoviva.it");
    expect(validLogin.body.user.roles).toContain(UserRole.CREATOR);

    const wrongPassword = await request(app)
      .post("/api/v1/auth/login")
      .send({
        email: "creatore@trentoviva.it",
        password: "PasswordSbagliata999!"
      });
    expect(wrongPassword.status).toBe(401);
    expect(wrongPassword.body.code).toBe("UNAUTHORIZED");

    const unknownUser = await request(app)
      .post("/api/v1/auth/login")
      .send({
        email: "inesistente@trentoviva.it",
        password: "PasswordSicura2026!"
      });
    expect(unknownUser.status).toBe(401);
    expect(unknownUser.body.code).toBe("UNAUTHORIZED");
  });

  it("rinnova la coppia di token tramite /api/v1/auth/refresh e rifiuta token non validi", async () => {
    const registered = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "refresh@trentoviva.it",
        password: "PasswordSicura2026!",
        fullName: "Elena Neri"
      });

    const refreshRes = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: registered.body.refreshToken });

    expect(refreshRes.status).toBe(200);
    expect(refreshRes.body.accessToken).toEqual(expect.any(String));
    expect(refreshRes.body.refreshToken).toEqual(expect.any(String));

    const wrongTokenType = await request(app)
      .post("/api/v1/auth/refresh")
      .send({ refreshToken: registered.body.accessToken });
    expect(wrongTokenType.status).toBe(401);
  });

  it("gestisce il recupero password con risposta anti-enumerazione 202 e token monouso a scadenza", async () => {
    await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "reset@trentoviva.it",
        password: "VecchiaPassword2026!",
        fullName: "Paolo Verdi"
      });

    // Email inesistente -> comunque 202 Accepted senza resetTokenPreview
    const unknownForgot = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "non.esiste@trentoviva.it" });
    expect(unknownForgot.status).toBe(202);
    expect(unknownForgot.body.resetTokenPreview).toBeUndefined();

    // Email esistente -> 202 Accepted con token monouso in ambiente test
    const forgotRes = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "reset@trentoviva.it" });
    expect(forgotRes.status).toBe(202);
    expect(forgotRes.body.resetTokenPreview).toEqual(expect.any(String));

    const resetToken: string = forgotRes.body.resetTokenPreview;

    // Conferma reset password
    const resetRes = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({
        token: resetToken,
        newPassword: "NuovaPassword2026!"
      });
    expect(resetRes.status).toBe(200);

    // Riutilizzo dello stesso token monouso -> 400 VALIDATION_ERROR
    const reuseRes = await request(app)
      .post("/api/v1/auth/reset-password")
      .send({
        token: resetToken,
        newPassword: "TerzaPassword2026!"
      });
    expect(reuseRes.status).toBe(400);

    // Login con vecchia password fallisce, con nuova password riesce
    const oldLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({
        email: "reset@trentoviva.it",
        password: "VecchiaPassword2026!"
      });
    expect(oldLogin.status).toBe(401);

    const newLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({
        email: "reset@trentoviva.it",
        password: "NuovaPassword2026!"
      });
    expect(newLogin.status).toBe(200);
  });
});