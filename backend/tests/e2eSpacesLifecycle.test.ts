import fs from "fs";
import path from "path";
import request from "supertest";
import { createApp } from "../src/app";
import { UserRole } from "../src/constants/roles";
import { SpaceStatus } from "../src/constants/statuses";
import { UserModel } from "../src/models/User.model";
import {
  clearInMemoryDatabase,
  startInMemoryReplicaSet,
  stopInMemoryReplicaSet
} from "./helpers/dbTestHelper";

const ONE_BY_ONE_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
  "base64"
);

const MINIMAL_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [] /Count 0 >>\nendobj\nxref\n0 3\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \ntrailer\n<< /Size 3 /Root 1 0 R >>\nstartxref\n109\n%%EOF\n",
  "utf8"
);

describe("E2E Sprint 3 — Ciclo di Vita Locali (Proprietario -> Validazione Admin -> Mappa Creatore & Notifiche)", () => {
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

  it("esegue il flusso E2E completo: inserimento Proprietario, notifica Admin, approvazione, visibilità su mappa Creatore e rifiuto motivato", async () => {
    // 0. Verifica presenza bundle SPA compilata con viste Landlord, Admin e NotificationCenter
    const frontendDistDir = path.resolve(__dirname, "../../frontend/dist");
    const frontendDistIndex = path.join(frontendDistDir, "index.html");
    expect(fs.existsSync(frontendDistIndex)).toBe(true);

    const assetsDir = path.join(frontendDistDir, "assets");
    const assetFiles = fs.readdirSync(assetsDir).filter((f) => f.endsWith(".js"));
    expect(assetFiles.length).toBeGreaterThan(0);
    const bundledJs = assetFiles.map((f) => fs.readFileSync(path.join(assetsDir, f), "utf8")).join("\n");
    expect(bundledJs).toContain("/landlord/spaces");
    expect(bundledJs).toContain("/admin/spaces");
    expect(bundledJs).toContain("/api/v1/notifications");

    // 1. Provisioning attori: Proprietario (LANDLORD), Creatore (CREATOR) e Amministratore (ADMIN)
    const regLandlord = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "proprietario.e2e@trentoviva.it",
        password: "PasswordE2e2026!",
        fullName: "Elena Oss",
        roles: [UserRole.CITIZEN, UserRole.LANDLORD],
        organizationName: "Immobiliare Centro Trento Srl",
        vatOrTaxCode: "02345670221"
      })
      .expect(201);
    const landlordToken = regLandlord.body.accessToken as string;

    const regCreator = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "creatore.e2e@trentoviva.it",
        password: "PasswordE2e2026!",
        fullName: "Luca Sartori",
        roles: [UserRole.CITIZEN, UserRole.CREATOR],
        organizationName: "Atelier Dolomiti"
      })
      .expect(201);
    const creatorToken = regCreator.body.accessToken as string;

    const regAdmin = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "admin.e2e@trentoviva.it",
        password: "PasswordE2e2026!",
        fullName: "Ispettore Tecnico Trento"
      })
      .expect(201);
    await UserModel.findByIdAndUpdate(regAdmin.body.user.id, {
      $set: {
        role: UserRole.ADMIN,
        roles: [UserRole.CITIZEN, UserRole.ADMIN]
      }
    });
    const loginAdmin = await request(app)
      .post("/api/v1/auth/login")
      .send({
        email: "admin.e2e@trentoviva.it",
        password: "PasswordE2e2026!"
      })
      .expect(200);
    const adminToken = loginAdmin.body.accessToken as string;

    // 2. Proprietario inserisce Locale #1 -> stato iniziale PENDING_VALIDATION
    const createSpace1 = await request(app)
      .post("/api/v1/landlord/spaces")
      .set("Authorization", `Bearer ${landlordToken}`)
      .send({
        title: "Bottega Storica Via Belenzani E2E",
        description: "Locale commerciale ristrutturato con due vetrine su strada pedonale nel cuore di Trento.",
        category: "Negozio / Retail",
        address: "Via Rodolfo Belenzani 22, 38122 Trento TN",
        district: "Centro Storico",
        location: {
          type: "Point",
          coordinates: [11.1214, 46.0682]
        },
        areaSqm: 68,
        dailyRateEur: 120,
        amenities: ["Wi-Fi Fibra", "Vetrina su strada", "Servizi igienici"]
      })
      .expect(201);

    const space1Id = createSpace1.body.id as string;
    expect(createSpace1.body.status).toBe(SpaceStatus.PENDING_VALIDATION);

    // 2b. Caricamento foto e documentazione tecnica PDF sul Locale #1
    await request(app)
      .post(`/api/v1/landlord/spaces/${space1Id}/media`)
      .set("Authorization", `Bearer ${landlordToken}`)
      .field("kind", "PHOTO")
      .field("caption", "Vetrina principale")
      .attach("file", ONE_BY_ONE_PNG, { filename: "vetrina.png", contentType: "image/png" })
      .expect(201);

    const uploadTechDoc = await request(app)
      .post(`/api/v1/landlord/spaces/${space1Id}/media`)
      .set("Authorization", `Bearer ${landlordToken}`)
      .field("kind", "TECHNICAL_DOC")
      .field("caption", "Certificato agibilità 2026")
      .attach("file", MINIMAL_PDF, { filename: "agibilita.pdf", contentType: "application/pdf" })
      .expect(201);

    expect(uploadTechDoc.body.media).toHaveLength(2);

    // 3. Verifica che Admin riceva notifica SPACE_SUBMITTED e veda il locale in coda pending
    const adminNotifsBefore = await request(app)
      .get("/api/v1/notifications")
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);

    expect(adminNotifsBefore.body.unreadCount).toBeGreaterThanOrEqual(1);
    const submittedNotif = (adminNotifsBefore.body.data as Array<{ type: string; relatedEntityId?: string; message: string }>).find(
      (n) => n.type === "SPACE_SUBMITTED" && n.relatedEntityId === space1Id
    );
    expect(submittedNotif).toBeDefined();
    expect(submittedNotif?.message).toContain("Bottega Storica Via Belenzani E2E");

    const pendingQueue = await request(app)
      .get("/api/v1/admin/spaces/pending")
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
    expect(pendingQueue.body.data).toHaveLength(1);
    expect(pendingQueue.body.data[0].id).toBe(space1Id);

    // 4. Prima dell'approvazione, il Creatore NON vede il locale sulla mappa né nel catalogo (/api/v1/spaces)
    const spacesBeforeApprove = await request(app)
      .get("/api/v1/spaces")
      .set("Authorization", `Bearer ${creatorToken}`)
      .expect(200);
    expect(
      (spacesBeforeApprove.body.data as Array<{ id: string }>).some((s) => s.id === space1Id)
    ).toBe(false);

    // 5. Admin approva il Locale #1 -> transizione a FREE
    const approveRes = await request(app)
      .post(`/api/v1/admin/spaces/${space1Id}/approve`)
      .set("Authorization", `Bearer ${adminToken}`)
      .expect(200);
    expect(approveRes.body.status).toBe(SpaceStatus.FREE);

    // 6. Dopo l'approvazione, il Creatore vede il locale con coordinate sulla mappa (/api/v1/spaces)
    const spacesAfterApprove = await request(app)
      .get("/api/v1/spaces")
      .set("Authorization", `Bearer ${creatorToken}`)
      .expect(200);
    const approvedSpace = (
      spacesAfterApprove.body.data as Array<{
        id: string;
        title: string;
        status: string;
        location: { coordinates: [number, number] };
      }>
    ).find((s) => s.id === space1Id);
    expect(approvedSpace).toBeDefined();
    expect(approvedSpace?.title).toBe("Bottega Storica Via Belenzani E2E");
    expect(approvedSpace?.status).toBe(SpaceStatus.FREE);
    expect(approvedSpace?.location.coordinates).toEqual([11.1214, 46.0682]);

    // 7. Il Proprietario riceve la notifica SPACE_APPROVED
    const landlordNotifsAfterApprove = await request(app)
      .get("/api/v1/notifications")
      .set("Authorization", `Bearer ${landlordToken}`)
      .expect(200);
    const approvedNotif = (landlordNotifsAfterApprove.body.data as Array<{ id: string; type: string; relatedEntityId?: string; isRead: boolean }>).find(
      (n) => n.type === "SPACE_APPROVED" && n.relatedEntityId === space1Id
    );
    expect(approvedNotif).toBeDefined();
    expect(approvedNotif?.isRead).toBe(false);

    // 8. Proprietario inserisce Locale #2 -> Admin lo rifiuta con motivazione obbligatoria
    const createSpace2 = await request(app)
      .post("/api/v1/landlord/spaces")
      .set("Authorization", `Bearer ${landlordToken}`)
      .send({
        title: "Magazzino Non Conforme Via Oriola",
        description: "Spazio da verificare per mancanza certificato impianto elettrico.",
        category: "Laboratorio Artigianale",
        address: "Via Oriola 10, 38122 Trento TN",
        district: "Centro Storico",
        location: {
          type: "Point",
          coordinates: [11.1225, 46.0675]
        },
        areaSqm: 40,
        dailyRateEur: 70
      })
      .expect(201);

    const space2Id = createSpace2.body.id as string;

    const rejectRes = await request(app)
      .post(`/api/v1/admin/spaces/${space2Id}/reject`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        rejectionReason: "Manca la dichiarazione di conformità dell'impianto elettrico (DM 37/08)."
      })
      .expect(200);
    expect(rejectRes.body.status).toBe(SpaceStatus.REJECTED);

    // Il locale rifiutato non è visibile sulla mappa del Creatore
    const spacesAfterReject = await request(app)
      .get("/api/v1/spaces")
      .set("Authorization", `Bearer ${creatorToken}`)
      .expect(200);
    expect(
      (spacesAfterReject.body.data as Array<{ id: string }>).some((s) => s.id === space2Id)
    ).toBe(false);

    // Il Proprietario riceve la notifica SPACE_REJECTED con motivazione e la segna come letta
    const landlordNotifsAfterReject = await request(app)
      .get("/api/v1/notifications")
      .set("Authorization", `Bearer ${landlordToken}`)
      .expect(200);
    const rejectedNotif = (landlordNotifsAfterReject.body.data as Array<{ id: string; type: string; relatedEntityId?: string; message: string }>).find(
      (n) => n.type === "SPACE_REJECTED" && n.relatedEntityId === space2Id
    );
    expect(rejectedNotif).toBeDefined();
    expect(rejectedNotif?.message).toContain("DM 37/08");

    await request(app)
      .patch(`/api/v1/notifications/${rejectedNotif!.id}/read`)
      .set("Authorization", `Bearer ${landlordToken}`)
      .expect(200);
  });
});
