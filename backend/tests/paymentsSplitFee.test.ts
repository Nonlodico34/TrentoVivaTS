import request from "supertest";
import { createApp } from "../src/app";
import { UserRole } from "../src/constants/roles";
import { BookingStatus, PaymentStatus } from "../src/constants/statuses";
import { BookingModel } from "../src/models";
import { runDeterministicSeed } from "../src/scripts/seed";
import { FeeCalculatorService } from "../src/services/feeCalculator.service";
import {
  clearInMemoryDatabase,
  startInMemoryReplicaSet,
  stopInMemoryReplicaSet
} from "./helpers/dbTestHelper";

function formatUtcOffsetDays(offsetDays: number): string {
  const now = new Date();
  const dt = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offsetDays)
  );
  return dt.toISOString().slice(0, 10);
}

describe("Epica 4.2 — Motore Split-Fee (+10% / -5%) & Gateway Pagamenti Simulato (RF-09, RF-10, RNF-07)", () => {
  const app = createApp();
  const manciSpaceId = "661000000000000000000002";
  let creatorToken = "";
  let otherCreatorToken = "";

  beforeAll(async () => {
    await startInMemoryReplicaSet();
  });

  beforeEach(async () => {
    await clearInMemoryDatabase();
    await runDeterministicSeed();

    const creatorRes = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "creatore.pay@trentoviva.it",
        password: "Password123!",
        fullName: "Chiara Pagamenti",
        role: UserRole.CREATOR
      });
    expect(creatorRes.status).toBe(201);
    creatorToken = creatorRes.body.accessToken;

    const otherRes = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "creatore2.pay@trentoviva.it",
        password: "Password123!",
        fullName: "Davide Concorrente",
        role: UserRole.CREATOR
      });
    expect(otherRes.status).toBe(201);
    otherCreatorToken = otherRes.body.accessToken;
  });

  afterAll(async () => {
    await stopInMemoryReplicaSet();
  });

  describe("FeeCalculatorService — Calcolo exact-decimal split fee (AC-US03-02, AC-US03-05)", () => {
    it("calcola esattamente +10% Creatore, -5% Proprietario e quota piattaforma 15% senza errori floating-point", () => {
      const calc = new FeeCalculatorService();

      // Caso standard intero: 130 EUR/giorno * 3 giorni = 390 EUR
      const std = calc.calculate(130, 3);
      expect(std).toEqual({
        baseRentEur: 390,
        creatorFeeEur: 39,
        landlordFeeEur: 19.5,
        totalChargedToCreatorEur: 429,
        netPayoutToLandlordEur: 370.5,
        platformRevenueEur: 58.5
      });

      // Caso critico decimali IEEE-754: 19.99 EUR * 3 giorni = 59.97 EUR
      const dec = calc.calculate(19.99, 3);
      expect(dec.baseRentEur).toBe(59.97);
      expect(dec.creatorFeeEur).toBe(6); // 5.997 -> 6.00
      expect(dec.landlordFeeEur).toBe(3); // 2.9985 -> 3.00
      expect(dec.totalChargedToCreatorEur).toBe(65.97);
      expect(dec.netPayoutToLandlordEur).toBe(56.97);
      expect(dec.platformRevenueEur).toBe(9);
    });
  });

  describe("POST /api/v1/payments/checkout — Sicurezza RNF-07, Prerequisiti ed Esiti Simulati", () => {
    it("rifiuta qualsiasi invio di dati carta reali (cardNumber, cvv) con 400 VALIDATION_ERROR (RNF-07)", async () => {
      const bookingRes = await request(app)
        .post("/api/v1/bookings")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({
          spaceId: manciSpaceId,
          startDate: formatUtcOffsetDays(16),
          endDate: formatUtcOffsetDays(18)
        });
      const bookingId = bookingRes.body.id;

      const cardPayloadRes = await request(app)
        .post("/api/v1/payments/checkout")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({
          bookingId,
          cardNumber: "4532015112830366",
          cvv: "123"
        });

      expect(cardPayloadRes.status).toBe(400);
      expect(cardPayloadRes.body.code).toBe("VALIDATION_ERROR");
    });

    it("blocca il pagamento se il contratto non è stato ancora accettato (status === PENDING_SIGNATURE -> 409 CONFLICT)", async () => {
      const bookingRes = await request(app)
        .post("/api/v1/bookings")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({
          spaceId: manciSpaceId,
          startDate: formatUtcOffsetDays(16),
          endDate: formatUtcOffsetDays(18)
        });
      const bookingId = bookingRes.body.id;

      const prematurePayRes = await request(app)
        .post("/api/v1/payments/checkout")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({ bookingId, simulatedOutcome: "PAID" });

      expect(prematurePayRes.status).toBe(409);
      expect(prematurePayRes.body.code).toBe("CONFLICT");
    });

    it("conferma atomicamente la prenotazione (CONFIRMED) con receiptId su esito PAID ed è idempotente", async () => {
      const bookingRes = await request(app)
        .post("/api/v1/bookings")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({
          spaceId: manciSpaceId,
          startDate: formatUtcOffsetDays(16),
          endDate: formatUtcOffsetDays(18)
        });
      const bookingId = bookingRes.body.id;

      // Simula contratto già accettato (stato PENDING_PAYMENT)
      await BookingModel.findByIdAndUpdate(bookingId, {
        status: BookingStatus.PENDING_PAYMENT
      });

      const payRes = await request(app)
        .post("/api/v1/payments/checkout")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({
          bookingId,
          simulatedOutcome: "PAID",
          idempotencyKey: "idem-test-001"
        });

      expect(payRes.status).toBe(200);
      expect(payRes.body.booking.status).toBe(BookingStatus.CONFIRMED);
      expect(payRes.body.booking.payment.status).toBe(PaymentStatus.PAID);
      expect(payRes.body.booking.payment.receiptId).toMatch(/^RCPT-/);
      expect(payRes.body.transaction.status).toBe(PaymentStatus.PAID);
      expect(payRes.body.transaction.fees.platformRevenueEur).toBe(58.5);

      // Seconda chiamata idempotente restituisce la stessa ricevuta senza errori
      const idempotentRes = await request(app)
        .post("/api/v1/payments/checkout")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({
          bookingId,
          simulatedOutcome: "PAID",
          idempotencyKey: "idem-test-001"
        });

      expect(idempotentRes.status).toBe(200);
      expect(idempotentRes.body.booking.payment.receiptId).toBe(
        payRes.body.booking.payment.receiptId
      );
    });

    it("mantiene non confermata la prenotazione su esito FAILED o TIMEOUT (402 PAYMENT_FAILED)", async () => {
      const bookingRes = await request(app)
        .post("/api/v1/bookings")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({
          spaceId: manciSpaceId,
          startDate: formatUtcOffsetDays(20),
          endDate: formatUtcOffsetDays(21)
        });
      const bookingId = bookingRes.body.id;

      await BookingModel.findByIdAndUpdate(bookingId, {
        status: BookingStatus.PENDING_PAYMENT
      });

      const failRes = await request(app)
        .post("/api/v1/payments/checkout")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({ bookingId, simulatedOutcome: "FAILED" });

      expect(failRes.status).toBe(402);
      expect(failRes.body.code).toBe("PAYMENT_FAILED");

      const timeoutRes = await request(app)
        .post("/api/v1/payments/checkout")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({ bookingId, simulatedOutcome: "TIMEOUT" });

      expect(timeoutRes.status).toBe(402);
      expect(timeoutRes.body.code).toBe("PAYMENT_FAILED");

      const currentBooking = await BookingModel.findById(bookingId);
      expect(currentBooking!.status).toBe(BookingStatus.PENDING_PAYMENT);
      expect(currentBooking!.payment.status).toBe(PaymentStatus.TIMEOUT);
    });

    it("annulla gli effetti del pagamento simulato (REFUNDED) e blocca la conferma se le date diventano indisponibili (UC-05 Eccezione 4)", async () => {
      const startDate = formatUtcOffsetDays(24);
      const endDate = formatUtcOffsetDays(26);

      const bookingRes = await request(app)
        .post("/api/v1/bookings")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({ spaceId: manciSpaceId, startDate, endDate });
      const bookingId = bookingRes.body.id;

      await BookingModel.findByIdAndUpdate(bookingId, {
        status: BookingStatus.PENDING_PAYMENT
      });

      // Nel frattempo un altro Creatore conferma una prenotazione sulle stesse date
      const rivalUser = await BookingModel.findById(bookingId);
      await BookingModel.create({
        spaceId: rivalUser!.spaceId,
        creatorId: rivalUser!.creatorId,
        landlordId: rivalUser!.landlordId,
        startDate: new Date(`${startDate}T00:00:00.000Z`),
        endDate: new Date(`${endDate}T00:00:00.000Z`),
        durationDays: 3,
        fees: {
          baseRentEur: 390,
          creatorFeeEur: 39,
          landlordFeeEur: 19.5,
          totalChargedToCreatorEur: 429,
          netPayoutToLandlordEur: 370.5
        },
        payment: {
          status: PaymentStatus.PAID,
          receiptId: "RCPT-RIVAL-999",
          provider: "SIMULATED_PCI_GATEWAY",
          paidAt: new Date()
        },
        status: BookingStatus.CONFIRMED
      });

      const conflictPayRes = await request(app)
        .post("/api/v1/payments/checkout")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({ bookingId, simulatedOutcome: "PAID" });

      expect(conflictPayRes.status).toBe(409);
      expect(conflictPayRes.body.code).toBe("DOUBLE_BOOKING");

      const updatedBooking = await BookingModel.findById(bookingId);
      expect(updatedBooking!.status).toBe(BookingStatus.PENDING_PAYMENT);
      expect(updatedBooking!.payment.status).toBe(PaymentStatus.REFUNDED);

      // Verifica che nessun altro utente possa pagare la prenotazione altrui (403)
      const unauthorizedPayRes = await request(app)
        .post("/api/v1/payments/checkout")
        .set("Authorization", `Bearer ${otherCreatorToken}`)
        .send({ bookingId, simulatedOutcome: "PAID" });
      expect(unauthorizedPayRes.status).toBe(403);
    });
  });

  describe("GET /api/v1/payments/bookings/:bookingId/transactions — Storico Transazioni (Epica 7.1)", () => {
    it("restituisce lo storico cronologico dei tentativi al Creatore titolare e blocca altri utenti (403) o booking inesistenti (404)", async () => {
      const bookingRes = await request(app)
        .post("/api/v1/bookings")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({
          spaceId: manciSpaceId,
          startDate: formatUtcOffsetDays(28),
          endDate: formatUtcOffsetDays(29)
        });
      const bookingId = bookingRes.body.id;

      await BookingModel.findByIdAndUpdate(bookingId, {
        status: BookingStatus.PENDING_PAYMENT
      });

      // 1° tentativo: FAILED con idempotencyKey
      const failRes = await request(app)
        .post("/api/v1/payments/checkout")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({ bookingId, simulatedOutcome: "FAILED", idempotencyKey: "idem-retry-001" });
      expect(failRes.status).toBe(402);

      // 2° tentativo: PAID con stessa idempotencyKey (verifica fix indice parziale)
      const paidRes = await request(app)
        .post("/api/v1/payments/checkout")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({ bookingId, simulatedOutcome: "PAID", idempotencyKey: "idem-retry-001" });
      expect(paidRes.status).toBe(200);

      // Storico per il Creatore titolare
      const historyRes = await request(app)
        .get(`/api/v1/payments/bookings/${bookingId}/transactions`)
        .set("Authorization", `Bearer ${creatorToken}`);

      expect(historyRes.status).toBe(200);
      expect(Array.isArray(historyRes.body.data)).toBe(true);
      expect(historyRes.body.data).toHaveLength(2);
      expect(historyRes.body.data[0].status).toBe(PaymentStatus.PAID);
      expect(historyRes.body.data[1].status).toBe(PaymentStatus.FAILED);

      // Accesso negato ad altro Creatore (403)
      const forbiddenRes = await request(app)
        .get(`/api/v1/payments/bookings/${bookingId}/transactions`)
        .set("Authorization", `Bearer ${otherCreatorToken}`);
      expect(forbiddenRes.status).toBe(403);

      // Prenotazione inesistente (404)
      const notFoundRes = await request(app)
        .get("/api/v1/payments/bookings/661000000000000000009999/transactions")
        .set("Authorization", `Bearer ${creatorToken}`);
      expect(notFoundRes.status).toBe(404);

      // ObjectId non valido (400)
      const badIdRes = await request(app)
        .get("/api/v1/payments/bookings/not-an-object-id/transactions")
        .set("Authorization", `Bearer ${creatorToken}`);
      expect(badIdRes.status).toBe(400);
    });
  });
});
