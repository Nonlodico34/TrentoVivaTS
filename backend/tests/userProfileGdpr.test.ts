import { FiscalArchiveModel } from "../src/models";
import request from "supertest";
import { createApp } from "../src/app";
import { UserRole } from "../src/constants/roles";
import { BookingModel, UserModel } from "../src/models";
import { runDeterministicSeed } from "../src/scripts/seed";
import {
  clearInMemoryDatabase,
  startInMemoryReplicaSet,
  stopInMemoryReplicaSet
} from "./helpers/dbTestHelper";

describe("Epica 2.3 — Gestione Profilo Utente, Ruoli Cumulabili & Diritto all'Oblio GDPR", () => {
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

  it("consulta e aggiorna il profilo utente e permette di acquisire successivamente entrambi i ruoli CREATOR e LANDLORD", async () => {
    const regRes = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "cittadino.evoluto@trentoviva.it",
        password: "PasswordSicura2026!",
        fullName: "Andrea Conti"
      });
    expect(regRes.status).toBe(201);
    const token = regRes.body.accessToken as string;

    const meInitial = await request(app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${token}`);
    expect(meInitial.status).toBe(200);
    expect(meInitial.body.roles).toEqual([UserRole.CITIZEN]);

    // Tentativo attivazione LANDLORD senza phone/vatOrTaxCode -> 400 VALIDATION_ERROR
    const missingDataRes = await request(app)
      .patch("/api/v1/users/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ addRoles: [UserRole.LANDLORD] });
    expect(missingDataRes.status).toBe(400);

    // Tentativo autoassegnazione ADMIN -> 403 FORBIDDEN
    const forbiddenRoleRes = await request(app)
      .patch("/api/v1/users/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ addRoles: [UserRole.ADMIN] });
    expect(forbiddenRoleRes.status).toBe(403);

    // Attivazione cumulativa CREATOR + LANDLORD con dati richiesti
    const upgradedRes = await request(app)
      .patch("/api/v1/users/me")
      .set("Authorization", `Bearer ${token}`)
      .send({
        bio: "Artigiano e proprietario di bottega a Trento",
        phone: "+39 0461 555666",
        organizationName: "Bottega Alpina SRL",
        vatOrTaxCode: "02699980221",
        addRoles: [UserRole.CREATOR, UserRole.LANDLORD]
      });

    expect(upgradedRes.status).toBe(200);
    expect(upgradedRes.body.roles).toEqual(
      expect.arrayContaining([UserRole.CITIZEN, UserRole.CREATOR, UserRole.LANDLORD])
    );
    expect(upgradedRes.body.organizationName).toBe("Bottega Alpina SRL");
  });

  it("espone il profilo pubblico minimale (Privacy by Design) senza email, telefono o codice fiscale", async () => {
    const landlordId = "660000000000000000000003"; // Elena Bianchi dal seed
    const res = await request(app).get(`/api/v1/users/${landlordId}/public`);

    expect(res.status).toBe(200);
    expect(res.body.id).toBe(landlordId);
    expect(res.body.displayName).toBe("Elena Bianchi");
    expect(res.body.role).toBe(UserRole.LANDLORD);
    expect(typeof res.body.averageRating).toBe("number");
    expect(typeof res.body.reviewsCount).toBe("number");

    // Nessuna PII sensibile esposta pubblicamente
    expect(res.body.email).toBeUndefined();
    expect(res.body.phone).toBeUndefined();
    expect(res.body.vatOrTaxCode).toBeUndefined();
    expect(res.body.passwordHash).toBeUndefined();
  });

  it("esegue cancellazione account GDPR con anonimizzazione irreversibile preservando lo storico contratti/prenotazioni", async () => {
    // Registra ed elimina un account privo di prenotazioni future attive
    const reg = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "oblio.gdpr@trentoviva.it",
        password: "PasswordSicura2026!",
        fullName: "Matteo Riva",
        phone: "+39 340 1122334",
        vatOrTaxCode: "RVIMTT85D10L378X"
      });
    const userId = reg.body.user.id as string;
    const token = reg.body.accessToken as string;

    const delRes = await request(app)
      .delete("/api/v1/users/me")
      .set("Authorization", `Bearer ${token}`);
    expect(delRes.status).toBe(200);

    // Il token JWT precedente non è più valido dopo l'anonimizzazione
    const afterMe = await request(app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${token}`);
    expect(afterMe.status).toBe(401);

    // Verifica sul DB che le PII siano state rimosse e il record resti referenziabile
    const dbUser = await UserModel.findById(userId).select("+passwordHash");
    expect(dbUser).not.toBeNull();
    expect(dbUser?.isAnonymized).toBe(true);
    expect(dbUser?.fullName).toBe("Utente Anonimizzato");
    expect(dbUser?.email).toContain("anonymized.trentoviva.local");
    expect(dbUser?.phone).toBeUndefined();
    expect(dbUser?.vatOrTaxCode).toBeUndefined();
    expect(dbUser?.passwordHash).toBeUndefined();

    // Se l'utente ha una prenotazione CONFIRMED attiva/futura (es. Chiara Zanella nel seed),
    // la cancellazione GDPR viene bloccata con 409 CONFLICT fino a chiusura contratto
    const creatorLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "creatore.dolomiti@trentoviva.it", password: "TrentoViva2026!" });
    const blockedDel = await request(app)
      .delete("/api/v1/users/me")
      .set("Authorization", `Bearer ${creatorLogin.body.accessToken}`);
    expect(blockedDel.status).toBe(409);

    // Anche con prenotazione in stato ACTIVE (affitto in corso) la cancellazione deve restare bloccata con 409
    const todayUtc = new Date();
    const todayStartUtc = new Date(Date.UTC(todayUtc.getUTCFullYear(), todayUtc.getUTCMonth(), todayUtc.getUTCDate()));
    await BookingModel.updateMany(
      { creatorId: creatorLogin.body.user.id },
      { $set: { status: "ACTIVE", endDate: todayStartUtc } }
    );
    const blockedActiveDel = await request(app)
      .delete("/api/v1/users/me")
      .set("Authorization", `Bearer ${creatorLogin.body.accessToken}`);
    expect(blockedActiveDel.status).toBe(409);

    // Anche con prenotazione CONFIRMED che termina oggi (mezzanotte UTC) la cancellazione resta bloccata
    await BookingModel.updateMany(
      { creatorId: creatorLogin.body.user.id },
      { $set: { status: "CONFIRMED", endDate: todayStartUtc } }
    );
    const blockedTodayDel = await request(app)
      .delete("/api/v1/users/me")
      .set("Authorization", `Bearer ${creatorLogin.body.accessToken}`);
    expect(blockedTodayDel.status).toBe(409);

    // Dopo conclusione delle prenotazioni attive, anche il Creatore con storico contratti può anonimizzarsi
    await BookingModel.updateMany({ creatorId: creatorLogin.body.user.id }, { $set: { status: "COMPLETED" } });
    // Imposta dati fiscali/IBAN sul Creatore prima dell'anonimizzazione per verificarne l'archiviazione separata
    await UserModel.findByIdAndUpdate(creatorLogin.body.user.id, {
      $set: {
        vatOrTaxCode: "RSSMRA85M01L378Z",
        fiscalAddress: "Via Belenzani 20, 38122 Trento",
        fiscalCountry: "IT",
        iban: "IT60X0542811101000000123456"
      }
    });

    const allowedDel = await request(app)
      .delete("/api/v1/users/me")
      .set("Authorization", `Bearer ${creatorLogin.body.accessToken}`);
    expect(allowedDel.status).toBe(200);

    // Verifica che i dati fiscali siano rimossi da User ma conservati nell'archivio fiscale protetto
    const archived = await FiscalArchiveModel.findOne({ userId: creatorLogin.body.user.id })
      .select("+iban")
      .lean();
    expect(archived).not.toBeNull();
    expect(archived?.vatOrTaxCode).toBe("RSSMRA85M01L378Z");
    expect(archived?.iban).toBe("IT60X0542811101000000123456");
    expect(archived?.retentionUntil.getUTCFullYear()).toBeGreaterThanOrEqual(new Date().getUTCFullYear() + 10);

    // Lo storico prenotazioni resta intatto e collegato all'ID utente
    const historicalBookings = await BookingModel.countDocuments({
      creatorId: creatorLogin.body.user.id
    });
    expect(historicalBookings).toBeGreaterThanOrEqual(1);
  });
  it("impedisce la registrazione pubblica e l'attivazione di ruoli operativi per ADMIN e PUBLIC_ENTITY", async () => {
    // 1. Registrazione pubblica con role/roles istituzionali -> 403
    const regAdmin = await request(app).post("/api/v1/auth/register").send({
      email: "fake.admin@trentoviva.it",
      password: "TrentoViva2026!",
      fullName: "Tentativo Admin",
      role: UserRole.ADMIN
    });
    expect(regAdmin.status).toBe(403);

    const regPublicEntity = await request(app).post("/api/v1/auth/register").send({
      email: "fake.ente@trentoviva.it",
      password: "TrentoViva2026!",
      fullName: "Tentativo Ente",
      roles: [UserRole.CITIZEN, UserRole.PUBLIC_ENTITY]
    });
    expect(regPublicEntity.status).toBe(403);

    // 2. Account istituzionali già esistenti non possono attivare ruoli operativi -> 403
    for (const email of ["admin@trentoviva.it", "comune@comune.trento.it"]) {
      const loginRes = await request(app)
        .post("/api/v1/auth/login")
        .send({ email, password: "TrentoViva2026!" });
      expect(loginRes.status).toBe(200);
      const token = loginRes.body.accessToken as string;

      const addCreatorRes = await request(app)
        .patch("/api/v1/users/me")
        .set("Authorization", `Bearer ${token}`)
        .send({
          organizationName: "Org Test",
          vatOrTaxCode: "01234567890",
          addRoles: [UserRole.CREATOR]
        });
      expect(addCreatorRes.status).toBe(403);

      const addLandlordRes = await request(app)
        .patch("/api/v1/users/me")
        .set("Authorization", `Bearer ${token}`)
        .send({
          phone: "+39 0461 000000",
          vatOrTaxCode: "01234567890",
          addRoles: [UserRole.LANDLORD]
        });
      expect(addLandlordRes.status).toBe(403);
    }

    // 3. Vincolo a livello di schema Mongoose contro ruoli misti istituzionali/operativi
    const mixedAdmin = new UserModel({
      email: "mixed.admin@trentoviva.it",
      fullName: "Admin Misto",
      role: UserRole.ADMIN,
      roles: [UserRole.ADMIN, UserRole.CREATOR]
    });
    await expect(mixedAdmin.validate()).rejects.toThrow(/istituzionali/i);

    const mixedEntity = new UserModel({
      email: "mixed.entity@trentoviva.it",
      fullName: "Ente Misto",
      role: UserRole.PUBLIC_ENTITY,
      roles: [UserRole.PUBLIC_ENTITY, UserRole.LANDLORD]
    });
    await expect(mixedEntity.validate()).rejects.toThrow(/istituzionali/i);
  });
  it("gestisce validazione, profilo pubblico e rimozione esplicita di avatarUrl", async () => {
    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "creatore.dolomiti@trentoviva.it", password: "TrentoViva2026!" });
    expect(loginRes.status).toBe(200);
    const token = loginRes.body.accessToken as string;
    const userId = loginRes.body.user.id as string;

    // URL con protocollo non web -> 400
    const badRes = await request(app)
      .patch("/api/v1/users/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ avatarUrl: "javascript:alert(1)" });
    expect(badRes.status).toBe(400);

    // Impostazione URL https valido -> presente in /me e nel profilo pubblico
    const validUrl = "https://example.com/avatar-chiara.jpg";
    const setRes = await request(app)
      .patch("/api/v1/users/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ avatarUrl: validUrl });
    expect(setRes.status).toBe(200);
    expect(setRes.body.avatarUrl).toBe(validUrl);

    const pubSetRes = await request(app).get(`/api/v1/users/${userId}/public`);
    expect(pubSetRes.status).toBe(200);
    expect(pubSetRes.body.avatarUrl).toBe(validUrl);

    // Rimozione esplicita con stringa vuota -> assente in /me e nel profilo pubblico
    const clearRes = await request(app)
      .patch("/api/v1/users/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ avatarUrl: "" });
    expect(clearRes.status).toBe(200);
    expect(clearRes.body.avatarUrl).toBeUndefined();

    const pubClearRes = await request(app).get(`/api/v1/users/${userId}/public`);
    expect(pubClearRes.status).toBe(200);
    expect(pubClearRes.body.avatarUrl).toBeUndefined();
  });
});
