import mongoose from "mongoose";
import request from "supertest";
import { createApp } from "../src/app";
import { BookingStatus } from "../src/constants/statuses";
import { BookingModel, EventModel } from "../src/models";
import { runDeterministicSeed } from "../src/scripts/seed";
import {
  clearInMemoryDatabase,
  startInMemoryReplicaSet,
  stopInMemoryReplicaSet
} from "./helpers/dbTestHelper";

describe("Catalogo Pubblico Eventi & Pop-Up Store Attivi — GET /api/v1/events (Epica 1.2)", () => {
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

  describe("Accesso pubblico Guest e visibilità eventi attivi", () => {
    it("permette a un visitatore Guest non autenticato di consultare gli eventi attivi (200 OK)", async () => {
      const res = await request(app).get("/api/v1/events");

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.meta.totalItems).toBe(1);
      expect(res.body.data[0].title).toBe(
        "Pop-Up Atelier Dolomiti — Ceramica e Legno Alpino"
      );
      expect(res.body.data[0].isPublished).toBe(true);
      expect(res.body.data[0].isActiveToday).toBe(true);
    });

    it("esclude eventi non pubblicati (isPublished=false) ed eventi associati a prenotazioni CANCELLED", async () => {
      const spaceId = new mongoose.Types.ObjectId("661000000000000000000002");
      const creatorId = new mongoose.Types.ObjectId("660000000000000000000005");
      const landlordId = new mongoose.Types.ObjectId("660000000000000000000004");

      const now = new Date();
      const startDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
      const endDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 4));

      const validBooking = await BookingModel.create({
        spaceId,
        creatorId,
        landlordId,
        startDate,
        endDate,
        durationDays: 4,
        fees: {
          baseRentEur: 520,
          creatorFeeEur: 52,
          landlordFeeEur: 26,
          totalChargedToCreatorEur: 572,
          netPayoutToLandlordEur: 494
        },
        status: BookingStatus.CONFIRMED
      });

      await EventModel.create({
        bookingId: validBooking._id,
        spaceId,
        creatorId,
        title: "Evento Bozza Non Pubblicato",
        description: "Non deve comparire nel catalogo pubblico",
        category: "DESIGN",
        openingHours: "10:00 - 18:00",
        address: "Via Giannantonio Manci 42, 38122 Trento TN",
        district: "Centro Storico",
        location: { type: "Point", coordinates: [11.1226, 46.0702] },
        startDate,
        endDate,
        isPublished: false
      });

      const cancelledBooking = await BookingModel.create({
        spaceId,
        creatorId,
        landlordId,
        startDate,
        endDate,
        durationDays: 4,
        fees: {
          baseRentEur: 520,
          creatorFeeEur: 52,
          landlordFeeEur: 26,
          totalChargedToCreatorEur: 572,
          netPayoutToLandlordEur: 494
        },
        status: BookingStatus.CANCELLED
      });

      await EventModel.create({
        bookingId: cancelledBooking._id,
        spaceId,
        creatorId,
        title: "Evento su Prenotazione Annullata",
        description: "Non deve comparire perché la prenotazione è CANCELLED",
        category: "CULTURA",
        openingHours: "09:00 - 19:00",
        address: "Via Giannantonio Manci 42, 38122 Trento TN",
        district: "Centro Storico",
        location: { type: "Point", coordinates: [11.1226, 46.0702] },
        startDate,
        endDate,
        isPublished: true
      });

      const res = await request(app).get("/api/v1/events");
      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].title).toBe(
        "Pop-Up Atelier Dolomiti — Ceramica e Legno Alpino"
      );
    });
  });

  describe("Filtri per data odierna (AC-US01-03), categoria e validazione query", () => {
    it("filtra correttamente con todayOnly=true escludendo eventi futuri non ancora iniziati", async () => {
      const spaceId = new mongoose.Types.ObjectId("661000000000000000000002");
      const creatorId = new mongoose.Types.ObjectId("660000000000000000000005");
      const landlordId = new mongoose.Types.ObjectId("660000000000000000000004");

      const now = new Date();
      const futureStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 10));
      const futureEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 15));

      const futureBooking = await BookingModel.create({
        spaceId,
        creatorId,
        landlordId,
        startDate: futureStart,
        endDate: futureEnd,
        durationDays: 5,
        fees: {
          baseRentEur: 650,
          creatorFeeEur: 65,
          landlordFeeEur: 32.5,
          totalChargedToCreatorEur: 715,
          netPayoutToLandlordEur: 617.5
        },
        status: BookingStatus.CONFIRMED
      });

      await EventModel.create({
        bookingId: futureBooking._id,
        spaceId,
        creatorId,
        title: "Mostra Futura Prossimo Mese",
        description: "Evento programmato in futuro",
        category: "CULTURA",
        openingHours: "10:00 - 20:00",
        address: "Via Giannantonio Manci 42, 38122 Trento TN",
        district: "Centro Storico",
        location: { type: "Point", coordinates: [11.1226, 46.0702] },
        startDate: futureStart,
        endDate: futureEnd,
        isPublished: true
      });

      // Senza todayOnly: compaiono sia l'evento odierno sia quello futuro
      const allRes = await request(app).get("/api/v1/events");
      expect(allRes.status).toBe(200);
      expect(allRes.body.data).toHaveLength(2);

      // Con todayOnly=true (AC-US01-03): solo l'evento attivo oggi
      const todayRes = await request(app)
        .get("/api/v1/events")
        .query({ todayOnly: "true" });
      expect(todayRes.status).toBe(200);
      expect(todayRes.body.data).toHaveLength(1);
      expect(todayRes.body.data[0].title).toBe(
        "Pop-Up Atelier Dolomiti — Ceramica e Legno Alpino"
      );
    });

    it("filtra per categoria e restituisce lista vuota 200 OK se nessun evento corrisponde", async () => {
      const matchRes = await request(app)
        .get("/api/v1/events")
        .query({ category: "ARTIGIANATO" });
      expect(matchRes.status).toBe(200);
      expect(matchRes.body.data).toHaveLength(1);

      const emptyRes = await request(app)
        .get("/api/v1/events")
        .query({ category: "GASTRONOMIA_INESISTENTE" });
      expect(emptyRes.status).toBe(200);
      expect(emptyRes.body.data).toEqual([]);
      expect(emptyRes.body.meta.totalItems).toBe(0);
    });

    it("restituisce 400 VALIDATION_ERROR per parametri query non validi (es. date malformata)", async () => {
      const res = await request(app)
        .get("/api/v1/events")
        .query({ date: "10-12-2026" });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe("VALIDATION_ERROR");
    });
  });

  describe("Dettaglio pubblico singolo evento — GET /api/v1/events/:id", () => {
    it("restituisce scheda completa con orari, posizione, spazio e dati pubblici creatore (senza PII sensibili)", async () => {
      const eventId = "664000000000000000000001";
      const res = await request(app).get(`/api/v1/events/${eventId}`);

      expect(res.status).toBe(200);
      expect(res.body.id).toBe(eventId);
      expect(res.body.openingHours).toBe("10:00 - 19:30");
      expect(res.body.creator).toBeDefined();
      expect(res.body.creator.fullName).toBe("Chiara Zanella");
      expect(res.body.creator.organizationName).toBe("Atelier Dolomiti Design");
      expect(res.body.creator.email).toBeUndefined();
      expect(res.body.creator.vatOrTaxCode).toBeUndefined();
      expect(res.body.space).toBeDefined();
      expect(res.body.space.title).toBe("Bottega Storica Via Belenzani");
    });

    it("restituisce 404 EVENT_NOT_FOUND per evento inesistente e 400 VALIDATION_ERROR per ObjectId invalido", async () => {
      const notFoundRes = await request(app).get("/api/v1/events/664000000000000000009999");
      expect(notFoundRes.status).toBe(404);
      expect(notFoundRes.body.code).toBe("EVENT_NOT_FOUND");

      const badIdRes = await request(app).get("/api/v1/events/invalid-event-id");
      expect(badIdRes.status).toBe(400);
      expect(badIdRes.body.code).toBe("VALIDATION_ERROR");
    });
  });
});
