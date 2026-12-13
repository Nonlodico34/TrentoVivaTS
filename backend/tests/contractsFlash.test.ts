import request from "supertest";
import { createApp } from "../src/app";
import { UserRole } from "../src/constants/roles";
import { BookingStatus, PaymentStatus } from "../src/constants/statuses";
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

describe("Epica 4.3 — Generazione Contratti HTML/PDF, Accettazione Simulata & Download Ricevuta (RF-05, UC-05)", () => {
  const app = createApp();
  const manciSpaceId = "661000000000000000000002";
  let creatorToken = "";
  let outsiderToken = "";

  beforeAll(async () => {
    await startInMemoryReplicaSet();
  });

  beforeEach(async () => {
    await clearInMemoryDatabase();
    await runDeterministicSeed();

    const creatorRes = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "creatore.ctr@trentoviva.it",
        password: "Password123!",
        fullName: "Elena Contratti",
        organizationName: "Studio Arte Trento",
        role: UserRole.CREATOR
      });
    expect(creatorRes.status).toBe(201);
    creatorToken = creatorRes.body.accessToken;

    const outsiderRes = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "estraneo.ctr@trentoviva.it",
        password: "Password123!",
        fullName: "Marco Estraneo",
        role: UserRole.CREATOR
      });
    expect(outsiderRes.status).toBe(201);
    outsiderToken = outsiderRes.body.accessToken;
  });

  afterAll(async () => {
    await stopInMemoryReplicaSet();
  });

  it("genera e consente la consultazione del contratto simulato; blocca il pagamento senza accettazione e conferma solo dopo accettazione + pagamento PAID", async () => {
    const startDate = formatUtcOffsetDays(14);
    const endDate = formatUtcOffsetDays(16);

    const createRes = await request(app)
      .post("/api/v1/bookings")
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({ spaceId: manciSpaceId, startDate, endDate });
    expect(createRes.status).toBe(201);
    const bookingId = createRes.body.id;

    // 1. Consultazione contratto simulato
    const contractRes = await request(app)
      .get(`/api/v1/bookings/${bookingId}/contract`)
      .set("Authorization", `Bearer ${creatorToken}`);
    expect(contractRes.status).toBe(200);
    expect(contractRes.body.contractNumber).toMatch(/^TV-CTR-/);
    expect(contractRes.body.isSigned).toBe(false);
    expect(contractRes.body.renderedHtml).toContain("CONTRATTO DI AFFITTO TEMPORANEO SIMULATO");
    expect(contractRes.body.renderedHtml).toContain("Elena Contratti");

    // Estraneo non può consultare il contratto (403)
    const forbiddenContract = await request(app)
      .get(`/api/v1/bookings/${bookingId}/contract`)
      .set("Authorization", `Bearer ${outsiderToken}`);
    expect(forbiddenContract.status).toBe(403);

    // 2. Tentativo pagamento senza accettazione -> 409 CONFLICT
    const payBeforeAccept = await request(app)
      .post("/api/v1/payments/checkout")
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({ bookingId, simulatedOutcome: "PAID" });
    expect(payBeforeAccept.status).toBe(409);

    // 3. Accettazione contratto da parte del Creatore titolare -> PENDING_PAYMENT (ancora non CONFIRMED)
    const acceptRes = await request(app)
      .post(`/api/v1/bookings/${bookingId}/accept`)
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({ accepted: true });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.contract.isSigned).toBe(true);
    expect(acceptRes.body.contract.signedAt).toBeTruthy();
    expect(acceptRes.body.booking.status).toBe(BookingStatus.PENDING_PAYMENT);

    // 4. Download ricevuta prima del pagamento -> 409 CONFLICT
    const earlyReceipt = await request(app)
      .get(`/api/v1/bookings/${bookingId}/receipt/download`)
      .set("Authorization", `Bearer ${creatorToken}`);
    expect(earlyReceipt.status).toBe(409);

    // 5. Pagamento simulato PAID -> prenotazione CONFIRMED e calendario aggiornato
    const payRes = await request(app)
      .post("/api/v1/payments/checkout")
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({ bookingId, simulatedOutcome: "PAID" });
    expect(payRes.status).toBe(200);
    expect(payRes.body.booking.status).toBe(BookingStatus.CONFIRMED);
    expect(payRes.body.booking.payment.status).toBe(PaymentStatus.PAID);

    // Verifica che il calendario del locale riporti ora la prenotazione confermata
    const spaceDetail = await request(app)
      .get(`/api/v1/spaces/${manciSpaceId}`)
      .set("Authorization", `Bearer ${creatorToken}`);
    expect(spaceDetail.status).toBe(200);
    expect(
      spaceDetail.body.bookedRanges.some(
        (r: { startDate: string; endDate: string }) =>
          r.startDate === startDate && r.endDate === endDate
      )
    ).toBe(true);

    // 6. Download contratto PDF e ricevuta PDF/HTML
    const contractPdf = await request(app)
      .get(`/api/v1/bookings/${bookingId}/contract/download?format=pdf`)
      .set("Authorization", `Bearer ${creatorToken}`);
    expect(contractPdf.status).toBe(200);
    expect(contractPdf.headers["content-type"]).toContain("application/pdf");
    expect(Buffer.from(contractPdf.body).toString("utf8")).toContain("%PDF-1.4");

    const receiptHtml = await request(app)
      .get(`/api/v1/bookings/${bookingId}/receipt/download?format=html`)
      .set("Authorization", `Bearer ${creatorToken}`);
    expect(receiptHtml.status).toBe(200);
    expect(receiptHtml.headers["content-type"]).toContain("text/html");
    expect(receiptHtml.text).toContain(payRes.body.booking.payment.receiptId);
  });

  it("gestisce il rifiuto del contratto da parte del Creatore (accepted: false) annullando la richiesta senza occupare il calendario", async () => {
    const startDate = formatUtcOffsetDays(18);
    const endDate = formatUtcOffsetDays(19);

    const createRes = await request(app)
      .post("/api/v1/bookings")
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({ spaceId: manciSpaceId, startDate, endDate });
    const bookingId = createRes.body.id;

    const rejectRes = await request(app)
      .post(`/api/v1/bookings/${bookingId}/accept`)
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({ accepted: false, rejectionReason: "Clausole non compatibili" });

    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.contract.isSigned).toBe(false);
    expect(rejectRes.body.booking.status).toBe(BookingStatus.CANCELLED);

    // Il calendario del locale resta libero
    const spaceDetail = await request(app)
      .get(`/api/v1/spaces/${manciSpaceId}`)
      .set("Authorization", `Bearer ${creatorToken}`);
    expect(
      spaceDetail.body.bookedRanges.some(
        (r: { startDate: string; endDate: string }) =>
          r.startDate === startDate && r.endDate === endDate
      )
    ).toBe(false);
  });
});
