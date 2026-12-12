import fs from "fs";
import path from "path";
import request from "supertest";
import { createApp } from "../src/app";
import { UserRole } from "../src/constants/roles";
import { SpaceStatus } from "../src/constants/statuses";
import { SpaceModel } from "../src/models/Space.model";
import { UserModel } from "../src/models/User.model";
import {
  clearInMemoryDatabase,
  startInMemoryReplicaSet,
  stopInMemoryReplicaSet
} from "./helpers/dbTestHelper";

describe("E2E Sprint 2 — Flussi Auth, RBAC, Catalogo Locali, Profilo Pubblico e Account GDPR", () => {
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

  it("esegue il ciclo completo E2E: registrazione, login, recupero password, ruoli cumulabili, catalogo locali, profilo pubblico e GDPR", async () => {
    // 0. Verifica presenza bundle SPA compilata con le route Sprint 2
    const frontendDistIndex = path.resolve(__dirname, "../../frontend/dist/index.html");
    expect(fs.existsSync(frontendDistIndex)).toBe(true);

    // 1. Registrazione Cittadino base
    const regCitizen = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "cittadino.e2e@trentoviva.it",
        password: "PasswordE2e2026!",
        fullName: "Marco Trentini"
      })
      .expect(201);

    const citizenToken = regCitizen.body.accessToken as string;
    const citizenId = regCitizen.body.user.id as string;
    expect(regCitizen.body.user.roles).toEqual([UserRole.CITIZEN]);

    // 2. Guardia RBAC: un semplice Cittadino riceve 403 sul catalogo locali /api/v1/spaces
    await request(app)
      .get("/api/v1/spaces")
      .set("Authorization", `Bearer ${citizenToken}`)
      .expect(403);

    // 3. Flusso Recupero Password (forgot-password -> reset-password -> nuovo login)
    const forgotRes = await request(app)
      .post("/api/v1/auth/forgot-password")
      .send({ email: "cittadino.e2e@trentoviva.it" })
      .expect(202);

    const resetToken = (forgotRes.body.resetTokenPreview ??
      forgotRes.body.devResetToken ??
      forgotRes.body.resetToken) as string;
    expect(typeof resetToken).toBe("string");

    await request(app)
      .post("/api/v1/auth/reset-password")
      .send({
        token: resetToken,
        newPassword: "NuovaPasswordE2e2026!"
      })
      .expect(200);

    const reloginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({
        email: "cittadino.e2e@trentoviva.it",
        password: "NuovaPasswordE2e2026!"
      })
      .expect(200);

    const activeToken = reloginRes.body.accessToken as string;

    // 4. Acquisizione successiva dei ruoli cumulabili CREATOR + LANDLORD tramite PATCH /api/v1/users/me
    const upgradeRes = await request(app)
      .patch("/api/v1/users/me")
      .set("Authorization", `Bearer ${activeToken}`)
      .send({
        phone: "+39 0461 778899",
        organizationName: "Trento PopUp Studio",
        vatOrTaxCode: "02678910221",
        bio: "Collettivo creativo e proprietario spazi nel centro storico",
        addRoles: [UserRole.CREATOR, UserRole.LANDLORD]
      })
      .expect(200);

    expect(upgradeRes.body.roles).toEqual(
      expect.arrayContaining([UserRole.CITIZEN, UserRole.CREATOR, UserRole.LANDLORD])
    );

    // 5. Ora lo stesso utente (con CREATOR attivo) accede al catalogo locali /api/v1/spaces
    const landlordOwner = await UserModel.create({
      email: "owner.spazio@trentoviva.it",
      fullName: "Giulia Segantini",
      role: UserRole.LANDLORD,
      roles: [UserRole.CITIZEN, UserRole.LANDLORD],
      phone: "+39 0461 112233",
      vatOrTaxCode: "02345670228"
    });

    await SpaceModel.create({
      landlordId: landlordOwner._id,
      title: "Spazio Espositivo Via Belenzani",
      description: "Locale storico con due vetrine su strada pedonale nel cuore di Trento",
      category: "DESIGN",
      address: "Via Belenzani 24, Trento",
      district: "Centro Storico",
      location: { type: "Point", coordinates: [11.1213, 46.0679] },
      areaSqm: 55,
      dailyRateEur: 95,
      amenities: ["Wi-Fi", "Vetrina su strada"],
      status: SpaceStatus.FREE
    });

    const spacesRes = await request(app)
      .get("/api/v1/spaces")
      .set("Authorization", `Bearer ${activeToken}`)
      .expect(200);

    expect(spacesRes.body.data.length).toBe(1);
    expect(spacesRes.body.data[0].title).toBe("Spazio Espositivo Via Belenzani");

    // 6. Consultazione profilo pubblico minimale (Privacy by Design)
    const publicRes = await request(app)
      .get(`/api/v1/users/${citizenId}/public`)
      .expect(200);

    expect(publicRes.body.displayName).toBe("Trento PopUp Studio");
    expect(publicRes.body.email).toBeUndefined();
    expect(publicRes.body.vatOrTaxCode).toBeUndefined();

    // 7. Cancellazione account GDPR e verifica blocco login successivo
    await request(app)
      .delete("/api/v1/users/me")
      .set("Authorization", `Bearer ${activeToken}`)
      .expect(200);

    await request(app)
      .post("/api/v1/auth/login")
      .send({
        email: "cittadino.e2e@trentoviva.it",
        password: "NuovaPasswordE2e2026!"
      })
      .expect(401);
  });
});