import fs from "node:fs";
import path from "node:path";
import request from "supertest";
import { createApp } from "../src/app";
import { SpaceStatus } from "../src/constants/statuses";
import { runDeterministicSeed } from "../src/scripts/seed";
import {
  clearInMemoryDatabase,
  startInMemoryReplicaSet,
  stopInMemoryReplicaSet
} from "./helpers/dbTestHelper";

describe("Epica 3.2 — Validazione Admin (PENDING_VALIDATION -> FREE / REJECTED) & Notifiche (TDD Red -> Green)", () => {
  const app = createApp();
  const uploadsRoot = path.resolve(__dirname, "../uploads");

  async function loginAs(email: string, password = "TrentoViva2026!"): Promise<string> {
    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password });
    expect(res.status).toBe(200);
    return res.body.accessToken as string;
  }

  async function createPendingSpaceWithAttachments(landlordToken: string): Promise<string> {
    const createRes = await request(app)
      .post("/api/v1/landlord/spaces")
      .set("Authorization", `Bearer ${landlordToken}`)
      .send({
        title: "Galleria Storica Via Belenzani",
        description: "Locale commerciale ristrutturato con vetrine su strada pedonale e impianti certificati.",
        category: "GALLERY",
        address: "Via Rodolfo Belenzani 31, 38122 Trento TN",
        district: "Centro Storico",
        location: {
          type: "Point",
          coordinates: [11.1213, 46.0679]
        },
        areaSqm: 75,
        dailyRateEur: 140,
        amenities: ["WIFI", "VETRINA", "IMPIANTO_LUCI"]
      });

    expect(createRes.status).toBe(201);
    const spaceId = createRes.body.id as string;

    const photoRes = await request(app)
      .post(`/api/v1/landlord/spaces/${spaceId}/media`)
      .set("Authorization", `Bearer ${landlordToken}`)
      .field("kind", "PHOTO")
      .field("caption", "Facciata principale")
      .attach("file", Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), {
        filename: "facciata.png",
        contentType: "image/png"
      });
    expect(photoRes.status).toBe(201);

    const floorplanRes = await request(app)
      .post(`/api/v1/landlord/spaces/${spaceId}/media`)
      .set("Authorization", `Bearer ${landlordToken}`)
      .field("kind", "FLOORPLAN")
      .attach("file", Buffer.from("%PDF-1.4\n%planimetria\n%%EOF"), {
        filename: "planimetria.pdf",
        contentType: "application/pdf"
      });
    expect(floorplanRes.status).toBe(201);

    const techDocRes = await request(app)
      .post(`/api/v1/landlord/spaces/${spaceId}/media`)
      .set("Authorization", `Bearer ${landlordToken}`)
      .field("kind", "TECHNICAL_DOC")
      .attach("file", Buffer.from("%PDF-1.4\n%certificato-agibilita\n%%EOF"), {
        filename: "agibilita-impianti.pdf",
        contentType: "application/pdf"
      });
    expect(techDocRes.status).toBe(201);

    return spaceId;
  }

  beforeAll(async () => {
    await startInMemoryReplicaSet();
  });

  beforeEach(async () => {
    await clearInMemoryDatabase();
    await runDeterministicSeed();
  });

  afterEach(() => {
    if (fs.existsSync(uploadsRoot)) {
      fs.rmSync(uploadsRoot, { recursive: true, force: true });
    }
  });

  afterAll(async () => {
    await stopInMemoryReplicaSet();
  });

  describe("RBAC Back-Office Admin", () => {
    it("nega l'accesso agli endpoint /api/v1/admin/spaces senza JWT (401) o a ruoli non ADMIN (403)", async () => {
      const noAuth = await request(app).get("/api/v1/admin/spaces/pending");
      expect(noAuth.status).toBe(401);

      const landlordToken = await loginAs("proprietario.belenzani@trentoviva.it");
      const forbiddenLandlord = await request(app)
        .get("/api/v1/admin/spaces/pending")
        .set("Authorization", `Bearer ${landlordToken}`);
      expect(forbiddenLandlord.status).toBe(403);

      const creatorToken = await loginAs("creatore.dolomiti@trentoviva.it");
      const forbiddenCreator = await request(app)
        .get("/api/v1/admin/spaces/pending")
        .set("Authorization", `Bearer ${creatorToken}`);
      expect(forbiddenCreator.status).toBe(403);
    });
  });

  describe("Notifica all'Amministratore su Nuovo Inserimento & Coda Pending (AC-US05-01)", () => {
    it("notifica l'Amministratore al nuovo inserimento e mostra il locale in GET /api/v1/admin/spaces/pending con dettagli e allegati tecnici", async () => {
      const landlordToken = await loginAs("proprietario.belenzani@trentoviva.it");
      const adminToken = await loginAs("admin@trentoviva.it");

      const spaceId = await createPendingSpaceWithAttachments(landlordToken);

      // L'Amministratore riceve notifica del nuovo inserimento
      const adminNotifRes = await request(app)
        .get("/api/v1/notifications")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(adminNotifRes.status).toBe(200);
      expect(adminNotifRes.body.unreadCount).toBeGreaterThanOrEqual(1);
      const submittedNotif = (adminNotifRes.body.data as Array<{ type: string; relatedEntityId?: string; message: string }>).find(
        (n) => n.type === "SPACE_SUBMITTED" && n.relatedEntityId === spaceId
      );
      expect(submittedNotif).toBeDefined();
      expect(submittedNotif?.message).toContain("Galleria Storica Via Belenzani");

      // Coda pending Admin contiene il locale con proprietario e allegati tecnici completi
      const pendingRes = await request(app)
        .get("/api/v1/admin/spaces/pending")
        .set("Authorization", `Bearer ${adminToken}`);

      expect(pendingRes.status).toBe(200);
      const pendingList = pendingRes.body.data as Array<{
        id: string;
        status: string;
        landlord: { email: string; fullName: string };
        media: Array<{ kind: string; originalName?: string }>;
      }>;
      const target = pendingList.find((s) => s.id === spaceId);
      expect(target).toBeDefined();
      expect(target?.status).toBe(SpaceStatus.PENDING_VALIDATION);
      expect(target?.landlord.email).toBe("proprietario.belenzani@trentoviva.it");
      expect(target?.media.some((m) => m.kind === "PHOTO")).toBe(true);
      expect(target?.media.some((m) => m.kind === "FLOORPLAN")).toBe(true);
      expect(target?.media.some((m) => m.kind === "TECHNICAL_DOC")).toBe(true);
    });
  });

  describe("Approvazione Admin -> FREE & Notifica Proprietario (AC-US05-02, AC-US05-03)", () => {
    it("approva il locale (PENDING_VALIDATION -> FREE), lo rende visibile nel catalogo pubblico e notifica il Proprietario", async () => {
      const landlordToken = await loginAs("proprietario.belenzani@trentoviva.it");
      const adminToken = await loginAs("admin@trentoviva.it");
      const creatorToken = await loginAs("creatore.dolomiti@trentoviva.it");

      const spaceId = await createPendingSpaceWithAttachments(landlordToken);

      // Prima dell'approvazione non è visibile al Creatore
      const beforeCatalog = await request(app)
        .get(`/api/v1/spaces/${spaceId}`)
        .set("Authorization", `Bearer ${creatorToken}`);
      expect(beforeCatalog.status).toBe(404);

      // Approvazione Admin
      const approveRes = await request(app)
        .post(`/api/v1/admin/spaces/${spaceId}/approve`)
        .set("Authorization", `Bearer ${adminToken}`);

      expect(approveRes.status).toBe(200);
      expect(approveRes.body.status).toBe(SpaceStatus.FREE);
      expect(approveRes.body.validatedAt).toBeDefined();

      // Ora il locale è visibile al Creatore (ma senza TECHNICAL_DOC)
      const afterCatalog = await request(app)
        .get(`/api/v1/spaces/${spaceId}`)
        .set("Authorization", `Bearer ${creatorToken}`);
      expect(afterCatalog.status).toBe(200);
      expect(afterCatalog.body.status).toBe(SpaceStatus.FREE);

      // Il Proprietario riceve la notifica di approvazione
      const landlordNotifRes = await request(app)
        .get("/api/v1/notifications")
        .set("Authorization", `Bearer ${landlordToken}`);
      expect(landlordNotifRes.status).toBe(200);
      const approvedNotif = (landlordNotifRes.body.data as Array<{
        id: string;
        type: string;
        relatedEntityId?: string;
        isRead: boolean;
      }>).find((n) => n.type === "SPACE_APPROVED" && n.relatedEntityId === spaceId);
      expect(approvedNotif).toBeDefined();
      expect(approvedNotif?.isRead).toBe(false);

      // Segna notifica come letta
      const markReadRes = await request(app)
        .patch(`/api/v1/notifications/${approvedNotif!.id}/read`)
        .set("Authorization", `Bearer ${landlordToken}`);
      expect(markReadRes.status).toBe(200);
      expect(markReadRes.body.isRead).toBe(true);

      // Seconda approvazione sullo stesso locale già FREE deve restituire 409 CONFLICT
      const duplicateApprove = await request(app)
        .post(`/api/v1/admin/spaces/${spaceId}/approve`)
        .set("Authorization", `Bearer ${adminToken}`);
      expect(duplicateApprove.status).toBe(409);
    });
  });

  describe("Rifiuto Motivato Admin -> REJECTED & Notifica Proprietario (AC-US05-02, AC-US05-04)", () => {
    it("richiede motivazione obbligatoria, imposta REJECTED e invia notifica con motivazione al Proprietario", async () => {
      const landlordToken = await loginAs("proprietario.manci@trentoviva.it");
      const adminToken = await loginAs("admin@trentoviva.it");
      const creatorToken = await loginAs("creatore.dolomiti@trentoviva.it");

      const spaceId = await createPendingSpaceWithAttachments(landlordToken);

      // Rifiuto senza motivazione -> 400
      const missingReasonRes = await request(app)
        .post(`/api/v1/admin/spaces/${spaceId}/reject`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({});
      expect(missingReasonRes.status).toBe(400);

      // Rifiuto con motivazione valida -> 200
      const reason = "Certificato di conformità impianto elettrico scaduto; allegare rinnovo aggiornato.";
      const rejectRes = await request(app)
        .post(`/api/v1/admin/spaces/${spaceId}/reject`)
        .set("Authorization", `Bearer ${adminToken}`)
        .send({ rejectionReason: reason });

      expect(rejectRes.status).toBe(200);
      expect(rejectRes.body.status).toBe(SpaceStatus.REJECTED);
      expect(rejectRes.body.rejectionReason).toBe(reason);

      // Il locale rifiutato resta nascosto al Creatore
      const catalogRes = await request(app)
        .get(`/api/v1/spaces/${spaceId}`)
        .set("Authorization", `Bearer ${creatorToken}`);
      expect(catalogRes.status).toBe(404);

      // Il Proprietario riceve la notifica con la motivazione del rifiuto
      const landlordNotifRes = await request(app)
        .get("/api/v1/notifications")
        .set("Authorization", `Bearer ${landlordToken}`);
      expect(landlordNotifRes.status).toBe(200);
      const rejectedNotif = (landlordNotifRes.body.data as Array<{
        type: string;
        relatedEntityId?: string;
        message: string;
      }>).find((n) => n.type === "SPACE_REJECTED" && n.relatedEntityId === spaceId);
      expect(rejectedNotif).toBeDefined();
      expect(rejectedNotif?.message).toContain(reason);

      // Un altro utente non può segnare come letta una notifica altrui (403)
      const otherNotifId = (landlordNotifRes.body.data as Array<{ id: string }>)[0].id;
      const crossUserRead = await request(app)
        .patch(`/api/v1/notifications/${otherNotifId}/read`)
        .set("Authorization", `Bearer ${creatorToken}`);
      expect(crossUserRead.status).toBe(403);
    });
  });
});
