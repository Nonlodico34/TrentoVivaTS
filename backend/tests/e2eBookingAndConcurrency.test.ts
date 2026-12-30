import mongoose from "mongoose";
import request from "supertest";
import { createApp } from "../src/app";
import { UserRole } from "../src/constants/roles";
import { BookingStatus, PaymentStatus, SpaceStatus } from "../src/constants/statuses";
import { BookingModel } from "../src/models";
import { runDeterministicSeed } from "../src/scripts/seed";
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

describe("Sprint 4 E2E & Concurrency Gate — Affitto Flash, Split-Fee, Contratto e Concorrenza", () => {
  const app = createApp();
  const manciSpaceId = "661000000000000000000002";
  const landlordEmail = "proprietario.manci@trentoviva.it";
  const landlordPassword = "TrentoViva2026!";
  let creatorAToken = "";
  let creatorBToken = "";
  let landlordToken = "";

  beforeAll(async () => {
    await startInMemoryReplicaSet();
  });

  beforeEach(async () => {
    await clearInMemoryDatabase();
    await runDeterministicSeed();

    const creatorARes = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "e2e.creator.a@trentoviva.it",
        password: "Password123!",
        fullName: "Chiara PopUp A",
        organizationName: "Atelier Dolomiti",
        role: UserRole.CREATOR
      });
    expect(creatorARes.status).toBe(201);
    creatorAToken = creatorARes.body.accessToken;

    const creatorBRes = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "e2e.creator.b@trentoviva.it",
        password: "Password123!",
        fullName: "Lorenzo PopUp B",
        organizationName: "Bottega Alpina",
        role: UserRole.CREATOR
      });
    expect(creatorBRes.status).toBe(201);
    creatorBToken = creatorBRes.body.accessToken;

    const landlordLogin = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: landlordEmail, password: landlordPassword });
    expect(landlordLogin.status).toBe(200);
    landlordToken = landlordLogin.body.accessToken;
  });

  afterAll(async () => {
    await stopInMemoryReplicaSet();
  });

  it("esegue il flusso E2E completo (preventivo split-fee -> contratto accettato -> pagamento PAID -> CONFIRMED + visibilità storico Creatore e Proprietario) e gestisce rifiuto contratto e pagamento fallito", async () => {
    const startDate = formatUtcOffsetDays(10);
    const endDate = formatUtcOffsetDays(12); // 3 giorni

    // 1. Creazione prenotazione flash -> PENDING_SIGNATURE + preventivo split-fee (+10% / -5%)
    const bookingRes = await request(app)
      .post("/api/v1/bookings")
      .set("Authorization", `Bearer ${creatorAToken}`)
      .send({ spaceId: manciSpaceId, startDate, endDate });
    expect(bookingRes.status).toBe(201);
    expect(bookingRes.body.status).toBe(BookingStatus.PENDING_SIGNATURE);
    expect(bookingRes.body.durationDays).toBe(3);
    expect(bookingRes.body.fees.creatorFeeEur).toBeCloseTo(
      bookingRes.body.fees.baseRentEur * 0.1,
      2
    );
    expect(bookingRes.body.fees.landlordFeeEur).toBeCloseTo(
      bookingRes.body.fees.baseRentEur * 0.05,
      2
    );
    const bookingId = bookingRes.body.id;

    // 2. Consultazione e accettazione contratto simulato -> PENDING_PAYMENT
    const contractRes = await request(app)
      .get(`/api/v1/bookings/${bookingId}/contract`)
      .set("Authorization", `Bearer ${creatorAToken}`);
    expect(contractRes.status).toBe(200);
    expect(contractRes.body.isSigned).toBe(false);

    const acceptRes = await request(app)
      .post(`/api/v1/bookings/${bookingId}/accept`)
      .set("Authorization", `Bearer ${creatorAToken}`)
      .send({ accepted: true });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.booking.status).toBe(BookingStatus.PENDING_PAYMENT);
    expect(acceptRes.body.contract.isSigned).toBe(true);

    // 3. Primo tentativo pagamento FAILED -> resta non confermata (402)
    const failedPay = await request(app)
      .post("/api/v1/payments/checkout")
      .set("Authorization", `Bearer ${creatorAToken}`)
      .send({ bookingId, simulatedOutcome: "FAILED" });
    expect(failedPay.status).toBe(402);

    const afterFail = await request(app)
      .get(`/api/v1/bookings/${bookingId}`)
      .set("Authorization", `Bearer ${creatorAToken}`);
    expect(afterFail.body.status).toBe(BookingStatus.PENDING_PAYMENT);

    // 4. Secondo tentativo pagamento PAID -> CONFIRMED + ricevuta + aggiornamento calendario + visibilità Proprietario
    const okPay = await request(app)
      .post("/api/v1/payments/checkout")
      .set("Authorization", `Bearer ${creatorAToken}`)
      .send({ bookingId, simulatedOutcome: "PAID" });
    expect(okPay.status).toBe(200);
    expect(okPay.body.booking.status).toBe(BookingStatus.CONFIRMED);
    expect(okPay.body.booking.payment.status).toBe(PaymentStatus.PAID);
    expect(okPay.body.booking.payment.receiptId).toMatch(/^RCPT-/);

    const landlordList = await request(app)
      .get("/api/v1/bookings/landlord")
      .set("Authorization", `Bearer ${landlordToken}`);
    expect(landlordList.status).toBe(200);
    expect(landlordList.body.data.some((b: { id: string }) => b.id === bookingId)).toBe(true);

    // 5. Flusso rifiuto contratto su un altro periodo -> CANCELLED senza occupare il calendario
    const rejectStart = formatUtcOffsetDays(20);
    const rejectEnd = formatUtcOffsetDays(21);
    const secondBooking = await request(app)
      .post("/api/v1/bookings")
      .set("Authorization", `Bearer ${creatorAToken}`)
      .send({ spaceId: manciSpaceId, startDate: rejectStart, endDate: rejectEnd });
    expect(secondBooking.status).toBe(201);

    const rejectRes = await request(app)
      .post(`/api/v1/bookings/${secondBooking.body.id}/accept`)
      .set("Authorization", `Bearer ${creatorAToken}`)
      .send({ accepted: false, rejectionReason: "Cambio programma" });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.booking.status).toBe(BookingStatus.CANCELLED);
  });

  it("garantisce che su richieste simultanee sovrapposte al massimo una venga confermata (annullando gli effetti del pagamento concorrente) e conserva le prenotazioni confermate dopo sospensione/eliminazione dell'annuncio", async () => {
    const startDate = formatUtcOffsetDays(14);
    const endDate = formatUtcOffsetDays(16);

    // 1. Due Creatori inviano simultaneamente una richiesta sulle stesse date:
    // la transazione ACID ne ammette al massimo una (201) e rifiuta l'altra (409).
    const [reqA, reqB] = await Promise.all([
      request(app)
        .post("/api/v1/bookings")
        .set("Authorization", `Bearer ${creatorAToken}`)
        .send({ spaceId: manciSpaceId, startDate, endDate }),
      request(app)
        .post("/api/v1/bookings")
        .set("Authorization", `Bearer ${creatorBToken}`)
        .send({ spaceId: manciSpaceId, startDate, endDate })
    ]);

    const creationStatuses = [reqA.status, reqB.status].sort((a, b) => a - b);
    expect(creationStatuses).toEqual([201, 409]);

    const winnerReq = reqA.status === 201 ? reqA : reqB;
    const winnerToken = reqA.status === 201 ? creatorAToken : creatorBToken;
    const confirmedId = winnerReq.body.id;

    // 2. Il vincitore firma il contratto e completa il pagamento -> CONFIRMED
    const acceptWinner = await request(app)
      .post(`/api/v1/bookings/${confirmedId}/accept`)
      .set("Authorization", `Bearer ${winnerToken}`)
      .send({ accepted: true });
    expect(acceptWinner.status).toBe(200);

    const payWinner = await request(app)
      .post("/api/v1/payments/checkout")
      .set("Authorization", `Bearer ${winnerToken}`)
      .send({ bookingId: confirmedId, simulatedOutcome: "PAID" });
    expect(payWinner.status).toBe(200);
    expect(payWinner.body.booking.status).toBe(BookingStatus.CONFIRMED);

    // 3. UC-05 Eccezione 4: una prenotazione già in stato PENDING_PAYMENT sulle stesse date
    // subisce l'annullamento degli effetti del pagamento simulato (409 + REFUNDED)
    const meB = await request(app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${creatorBToken}`);
    const competingBooking = await BookingModel.create({
      spaceId: new mongoose.Types.ObjectId(manciSpaceId),
      creatorId: new mongoose.Types.ObjectId(meB.body.id),
      landlordId: new mongoose.Types.ObjectId(winnerReq.body.landlordId),
      startDate: new Date(`${startDate}T00:00:00.000Z`),
      endDate: new Date(`${endDate}T00:00:00.000Z`),
      durationDays: 3,
      status: BookingStatus.PENDING_PAYMENT,
      fees: winnerReq.body.fees,
      payment: { status: PaymentStatus.PENDING, provider: "SIMULATED_GATEWAY" }
    });

    const latePayB = await request(app)
      .post("/api/v1/payments/checkout")
      .set("Authorization", `Bearer ${creatorBToken}`)
      .send({ bookingId: competingBooking._id.toString(), simulatedOutcome: "PAID" });
    expect(latePayB.status).toBe(409);

    const refreshedB = await BookingModel.findById(competingBooking._id).lean().exec();
    expect(refreshedB?.payment.status).toBe(PaymentStatus.REFUNDED);
    expect(refreshedB?.status).not.toBe(BookingStatus.CONFIRMED);

    // 4. Il Proprietario sospende l'annuncio (e tenta anche l'eliminazione, bloccata da 409 per prenotazione attiva)
    const suspendRes = await request(app)
      .patch(`/api/v1/landlord/spaces/${manciSpaceId}/suspend`)
      .set("Authorization", `Bearer ${landlordToken}`);
    expect(suspendRes.status).toBe(200);
    expect(suspendRes.body.status).toBe(SpaceStatus.FREE);
    expect(suspendRes.body.isUnlisted).toBe(true);

    const deleteBlockedRes = await request(app)
      .delete(`/api/v1/landlord/spaces/${manciSpaceId}`)
      .set("Authorization", `Bearer ${landlordToken}`);
    expect(deleteBlockedRes.status).toBe(409);

    // La prenotazione già confermata rimane integra e consultabile dal Creatore vincitore
    const preservedBooking = await request(app)
      .get(`/api/v1/bookings/${confirmedId}`)
      .set("Authorization", `Bearer ${winnerToken}`);
    expect(preservedBooking.status).toBe(200);
    expect(preservedBooking.body.status).toBe(BookingStatus.CONFIRMED);
    expect(preservedBooking.body.payment.status).toBe(PaymentStatus.PAID);
  });
});
