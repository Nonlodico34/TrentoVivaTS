import fs from "node:fs";
import path from "node:path";
import request from "supertest";
import { createApp } from "../src/app";
import { UserRole } from "../src/constants/roles";
import { BookingStatus, PaymentStatus, SpaceStatus } from "../src/constants/statuses";
import { BookingModel, SpaceModel, UserModel } from "../src/models";
import { runDeterministicSeed } from "../src/scripts/seed";
import {
  clearInMemoryDatabase,
  startInMemoryReplicaSet,
  stopInMemoryReplicaSet
} from "./helpers/dbTestHelper";

describe("Epica 3.1 — Inserimento & Gestione Locali Proprietario (TDD Red -> Green)", () => {
  const app = createApp();
  const uploadsRoot = path.resolve(__dirname, "../uploads");

  async function loginAs(email: string, password = "PasswordSicura2026!"): Promise<string> {
    const res = await request(app)
      .post("/api/v1/auth/login")
      .send({ email, password });
    expect(res.status).toBe(200);
    return res.body.accessToken as string;
  }

  async function registerLandlord(email: string, fullName: string): Promise<{ token: string; userId: string }> {
    const res = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email,
        password: "PasswordSicura2026!",
        fullName,
        role: UserRole.LANDLORD,
        phone: "+39 0461 778899",
        vatOrTaxCode: "02655440228"
      });
    expect(res.status).toBe(201);
    return {
      token: res.body.accessToken as string,
      userId: res.body.user.id as string
    };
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

  describe("RBAC & Creazione Locale in stato PENDING_VALIDATION (AC-US02-01, AC-US02-03)", () => {
    it("nega l'accesso senza JWT (401) o a un utente privo del ruolo LANDLORD (403)", async () => {
      const noAuth = await request(app).get("/api/v1/landlord/spaces");
      expect(noAuth.status).toBe(401);

      const creatorToken = await loginAs("creatore.dolomiti@trentoviva.it", "TrentoViva2026!");
      const forbiddenRes = await request(app)
        .get("/api/v1/landlord/spaces")
        .set("Authorization", `Bearer ${creatorToken}`);
      expect(forbiddenRes.status).toBe(403);
    });

    it("crea un nuovo locale forzando status=PENDING_VALIDATION e lo mantiene nascosto dal catalogo Creatori", async () => {
      const { token: landlordToken } = await registerLandlord(
        "nuovo.proprietario@trentoviva.it",
        "Marco Fedrizzi"
      );

      const createRes = await request(app)
        .post("/api/v1/landlord/spaces")
        .set("Authorization", `Bearer ${landlordToken}`)
        .send({
          title: "Bottega Artigiana Via Oss Mazzurana",
          description: "Spazio luminoso al piano terra con doppio ingresso e soffitti a volta nel centro di Trento.",
          category: "RETAIL",
          address: "Via Oss Mazzurana 24, 38122 Trento TN",
          district: "Centro Storico",
          location: {
            type: "Point",
            coordinates: [11.1219, 46.0684]
          },
          areaSqm: 58,
          dailyRateEur: 115,
          amenities: ["Wi-Fi Fibra", "Vetrina su strada", "Riscaldamento autonomo"],
          status: SpaceStatus.FREE, // tentativo di bypass validazione: deve essere ignorato
          unavailablePeriods: [
            {
              startDate: "2027-01-10",
              endDate: "2027-01-12",
              reason: "Tinteggiatura interna"
            }
          ]
        });

      expect(createRes.status).toBe(201);
      expect(createRes.body.title).toBe("Bottega Artigiana Via Oss Mazzurana");
      expect(createRes.body.status).toBe(SpaceStatus.PENDING_VALIDATION);
      expect(createRes.body.unavailablePeriods).toHaveLength(1);

      const createdSpaceId = createRes.body.id as string;

      // Il Proprietario lo vede nella propria lista
      const mySpacesRes = await request(app)
        .get("/api/v1/landlord/spaces")
        .set("Authorization", `Bearer ${landlordToken}`);
      expect(mySpacesRes.status).toBe(200);
      expect(mySpacesRes.body.data.some((s: { id: string }) => s.id === createdSpaceId)).toBe(true);

      // Il Creatore NON deve vederlo nel catalogo pubblico finché non è FREE
      const creatorToken = await loginAs("creatore.dolomiti@trentoviva.it", "TrentoViva2026!");
      const catalogRes = await request(app)
        .get("/api/v1/spaces")
        .set("Authorization", `Bearer ${creatorToken}`);
      expect(catalogRes.status).toBe(200);
      expect(catalogRes.body.data.some((s: { id: string }) => s.id === createdSpaceId)).toBe(false);
    });
  });

  describe("Vincoli di Ownership tra Proprietari diversi (UC-03)", () => {
    it("impedisce a un altro Proprietario di leggere, modificare, sospendere o eliminare un locale altrui (403)", async () => {
      const { token: ownerToken } = await registerLandlord("owner.uno@trentoviva.it", "Owner Uno");
      const { token: otherLandlordToken } = await registerLandlord("owner.due@trentoviva.it", "Owner Due");

      const created = await request(app)
        .post("/api/v1/landlord/spaces")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          title: "Spazio Esclusivo Owner Uno",
          description: "Descrizione completa dello spazio commerciale di almeno dieci caratteri.",
          category: "GALLERY",
          address: "Via San Pietro 10, 38122 Trento TN",
          location: { type: "Point", coordinates: [11.1231, 46.0692] },
          areaSqm: 42,
          dailyRateEur: 85
        });
      expect(created.status).toBe(201);
      const spaceId = created.body.id as string;

      const getForbidden = await request(app)
        .get(`/api/v1/landlord/spaces/${spaceId}`)
        .set("Authorization", `Bearer ${otherLandlordToken}`);
      expect(getForbidden.status).toBe(403);

      const patchForbidden = await request(app)
        .patch(`/api/v1/landlord/spaces/${spaceId}`)
        .set("Authorization", `Bearer ${otherLandlordToken}`)
        .send({ title: "Tentativo Hijack" });
      expect(patchForbidden.status).toBe(403);

      const deleteForbidden = await request(app)
        .delete(`/api/v1/landlord/spaces/${spaceId}`)
        .set("Authorization", `Bearer ${otherLandlordToken}`);
      expect(deleteForbidden.status).toBe(403);
    });
  });

  describe("Upload Foto, Planimetrie, Documenti Tecnici & Accesso Riservato (AC-US02-02)", () => {
    it("carica PHOTO e TECHNICAL_DOC, nasconde TECHNICAL_DOC ai Creatori e ne protegge il download", async () => {
      const { token: ownerToken } = await registerLandlord("media.owner@trentoviva.it", "Giulia Sartori");
      const { token: otherLandlordToken } = await registerLandlord("media.other@trentoviva.it", "Paolo Neri");
      const creatorToken = await loginAs("creatore.dolomiti@trentoviva.it", "TrentoViva2026!");
      const adminToken = await loginAs("admin@trentoviva.it", "TrentoViva2026!");

      const createRes = await request(app)
        .post("/api/v1/landlord/spaces")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          title: "Atelier Via Manci con Documentazione",
          description: "Locale dotato di certificazione impianti e planimetria catastale aggiornata.",
          category: "WORKSHOP",
          address: "Via Giannantonio Manci 15, 38122 Trento TN",
          location: { type: "Point", coordinates: [11.1228, 46.0702] },
          areaSqm: 70,
          dailyRateEur: 130
        });
      expect(createRes.status).toBe(201);
      const spaceId = createRes.body.id as string;

      // Upload foto JPEG valida
      const fakeJpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46]);
      const photoRes = await request(app)
        .post(`/api/v1/landlord/spaces/${spaceId}/media`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .field("kind", "PHOTO")
        .field("caption", "Vetrina principale")
        .attach("file", fakeJpeg, { filename: "vetrina.jpg", contentType: "image/jpeg" });

      expect(photoRes.status).toBe(201);
      expect(photoRes.body.media).toHaveLength(1);
      expect(photoRes.body.media[0].kind).toBe("PHOTO");

      // Upload documento tecnico PDF riservato
      const fakePdf = Buffer.from("%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF");
      const docRes = await request(app)
        .post(`/api/v1/landlord/spaces/${spaceId}/media`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .field("kind", "TECHNICAL_DOC")
        .field("caption", "Conformità impianto elettrico")
        .attach("file", fakePdf, { filename: "conformita.pdf", contentType: "application/pdf" });

      expect(docRes.status).toBe(201);
      expect(docRes.body.media).toHaveLength(2);
      const techDoc = docRes.body.media.find((m: { kind: string }) => m.kind === "TECHNICAL_DOC");
      expect(techDoc).toBeDefined();
      const mediaId = techDoc.id as string;

      // Simuliamo approvazione (stato FREE) per verificare che il Creatore non veda TECHNICAL_DOC nel dettaglio pubblico
      await SpaceModel.findByIdAndUpdate(spaceId, { status: SpaceStatus.FREE });

      const creatorSpaceDetail = await request(app)
        .get(`/api/v1/spaces/${spaceId}`)
        .set("Authorization", `Bearer ${creatorToken}`);
      expect(creatorSpaceDetail.status).toBe(200);
      expect(
        creatorSpaceDetail.body.media.some((m: { kind: string }) => m.kind === "TECHNICAL_DOC")
      ).toBe(false);

      // Download protetto: negato a CREATOR e ad altro LANDLORD (403), consentito a Owner e ADMIN (200)
      const creatorDownload = await request(app)
        .get(`/api/v1/spaces/${spaceId}/media/${mediaId}/download`)
        .set("Authorization", `Bearer ${creatorToken}`);
      expect(creatorDownload.status).toBe(403);

      const otherDownload = await request(app)
        .get(`/api/v1/spaces/${spaceId}/media/${mediaId}/download`)
        .set("Authorization", `Bearer ${otherLandlordToken}`);
      expect(otherDownload.status).toBe(403);

      const ownerDownload = await request(app)
        .get(`/api/v1/spaces/${spaceId}/media/${mediaId}/download`)
        .set("Authorization", `Bearer ${ownerToken}`);
      expect(ownerDownload.status).toBe(200);

      const adminDownload = await request(app)
        .get(`/api/v1/spaces/${spaceId}/media/${mediaId}/download`)
        .set("Authorization", `Bearer ${adminToken}`);
      expect(adminDownload.status).toBe(200);

      // Eliminazione allegato
      const delMediaRes = await request(app)
        .delete(`/api/v1/landlord/spaces/${spaceId}/media/${mediaId}`)
        .set("Authorization", `Bearer ${ownerToken}`);
      expect(delMediaRes.status).toBe(200);
      expect(delMediaRes.body.media).toHaveLength(1);
    });
  });

  describe("Ciclo di vita: Modifica post-rifiuto, Sospensione, Riattivazione, Eliminazione e Calendario (UC-03 Est. 1-4)", () => {
    it("riporta REJECTED in PENDING_VALIDATION alla modifica, gestisce suspend/reactivate e protegge prenotazioni confermate", async () => {
      const { token: ownerToken, userId: ownerId } = await registerLandlord(
        "lifecycle.owner@trentoviva.it",
        "Roberto Dorigoni"
      );
      const creator = await UserModel.findOne({ email: "creatore.dolomiti@trentoviva.it" }).exec();
      expect(creator).not.toBeNull();

      const createRes = await request(app)
        .post("/api/v1/landlord/spaces")
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          title: "Locale Piazza Cesare Battisti",
          description: "Locale commercialmente strategico vicino al Castello del Buonconsiglio.",
          category: "RETAIL",
          address: "Piazza Cesare Battisti 5, 38122 Trento TN",
          location: { type: "Point", coordinates: [11.1241, 46.0711] },
          areaSqm: 50,
          dailyRateEur: 100
        });
      const spaceId = createRes.body.id as string;

      // Simuliamo un rifiuto Admin e verifichiamo che PATCH riporti in PENDING_VALIDATION
      await SpaceModel.findByIdAndUpdate(spaceId, {
        status: SpaceStatus.REJECTED,
        rejectionReason: "Planimetria catastale illeggibile"
      });

      const resubmitRes = await request(app)
        .patch(`/api/v1/landlord/spaces/${spaceId}`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({ description: "Descrizione aggiornata con planimetria ad alta risoluzione allegata." });
      expect(resubmitRes.status).toBe(200);
      expect(resubmitRes.body.status).toBe(SpaceStatus.PENDING_VALIDATION);
      expect(resubmitRes.body.rejectionReason).toBeUndefined();

      // Portiamo il locale a FREE e creiamo una prenotazione CONFIRMED futura
      await SpaceModel.findByIdAndUpdate(spaceId, { status: SpaceStatus.FREE });
      const booking = await BookingModel.create({
        spaceId,
        creatorId: creator!._id,
        landlordId: ownerId,
        startDate: new Date("2027-05-10T00:00:00.000Z"),
        endDate: new Date("2027-05-15T00:00:00.000Z"),
        durationDays: 6,
        fees: {
          baseRentEur: 600,
          creatorFeeEur: 60,
          landlordFeeEur: 30,
          totalChargedToCreatorEur: 660,
          netPayoutToLandlordEur: 570
        },
        payment: {
          status: PaymentStatus.PAID,
          receiptId: "rcpt_test_001",
          provider: "SIMULATED_PCI_GATEWAY",
          paidAt: new Date()
        },
        status: BookingStatus.CONFIRMED
      });

      // Sospensione (FREE -> SUSPENDED): consentita, ma la prenotazione CONFIRMED resta intatta
      const suspendRes = await request(app)
        .patch(`/api/v1/landlord/spaces/${spaceId}/suspend`)
        .set("Authorization", `Bearer ${ownerToken}`);
      expect(suspendRes.status).toBe(200);
      expect(suspendRes.body.status).toBe(SpaceStatus.FREE);
      expect(suspendRes.body.isUnlisted).toBe(true);

      const bookingAfterSuspend = await BookingModel.findById(booking._id).exec();
      expect(bookingAfterSuspend?.status).toBe(BookingStatus.CONFIRMED);

      // Tentativo di eliminazione con prenotazione CONFIRMED attiva -> 409 CONFLICT
      const deleteBlocked = await request(app)
        .delete(`/api/v1/landlord/spaces/${spaceId}`)
        .set("Authorization", `Bearer ${ownerToken}`);
      expect(deleteBlocked.status).toBe(409);

      // Riattivazione (SUSPENDED -> FREE)
      const reactivateRes = await request(app)
        .patch(`/api/v1/landlord/spaces/${spaceId}/reactivate`)
        .set("Authorization", `Bearer ${ownerToken}`);
      expect(reactivateRes.status).toBe(200);
      expect(reactivateRes.body.status).toBe(SpaceStatus.FREE);

      // Finestra di indisponibilità manuale sovrapposta alla prenotazione CONFIRMED -> 409 CONFLICT
      const overlapBlock = await request(app)
        .put(`/api/v1/landlord/spaces/${spaceId}/unavailable-periods`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          unavailablePeriods: [
            {
              startDate: "2027-05-12",
              endDate: "2027-05-18",
              reason: "Chiusura ferie"
            }
          ]
        });
      expect(overlapBlock.status).toBe(409);

      // Finestra non sovrapposta -> 200 OK
      const validBlock = await request(app)
        .put(`/api/v1/landlord/spaces/${spaceId}/unavailable-periods`)
        .set("Authorization", `Bearer ${ownerToken}`)
        .send({
          unavailablePeriods: [
            {
              startDate: "2027-06-01",
              endDate: "2027-06-05",
              reason: "Manutenzione ordinaria"
            }
          ]
        });
      expect(validBlock.status).toBe(200);
      expect(validBlock.body.unavailablePeriods).toHaveLength(1);

      // Annulliamo la prenotazione e verifichiamo eliminazione logica (soft-delete)
      await BookingModel.findByIdAndUpdate(booking._id, { status: BookingStatus.CANCELLED });
      const deleteOk = await request(app)
        .delete(`/api/v1/landlord/spaces/${spaceId}`)
        .set("Authorization", `Bearer ${ownerToken}`);
      expect(deleteOk.status).toBe(200);

      const listAfterDelete = await request(app)
        .get("/api/v1/landlord/spaces")
        .set("Authorization", `Bearer ${ownerToken}`);
      expect(listAfterDelete.body.data.some((s: { id: string }) => s.id === spaceId)).toBe(false);
    });
  });
});
