import request from "supertest";
import { createApp } from "../src/app";
import { UserRole } from "../src/constants/roles";
import { BookingStatus, PaymentStatus, SpaceStatus } from "../src/constants/statuses";
import { BookingModel, SpaceModel, UserModel } from "../src/models";
import { runDeterministicSeed } from "../src/scripts/seed";
import { clearInMemoryDatabase, startInMemoryReplicaSet, stopInMemoryReplicaSet } from "./helpers/dbTestHelper";

function dayOffsetDate(days: number): Date {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + days));
}

describe("Epica 5.3 - Recensioni Reciproche & Ricevuta Fiscale 730 PDF", () => {
  const app = createApp();
  let creatorToken = "";
  let landlordToken = "";
  let outsiderToken = "";
  let creatorId = "";
  let landlordId = "";
  let completedBookingId = "";
  let activeBookingId = "";

  beforeAll(async () => { await startInMemoryReplicaSet(); });

  beforeEach(async () => {
    await clearInMemoryDatabase();
    await runDeterministicSeed();

    const regCreator = await request(app).post("/api/v1/auth/register").send({
      email: "creator.rev@trentoviva.it",
      password: "Password123!",
      fullName: "Giulia Creatrice",
      organizationName: "Atelier Trento",
      role: UserRole.CREATOR
    });
    creatorToken = regCreator.body.accessToken;
    creatorId = regCreator.body.user.id;

    const regLandlord = await request(app).post("/api/v1/auth/register").send({
      email: "landlord.rev@trentoviva.it",
      password: "Password123!",
      fullName: "Marco Proprietario",
      phone: "+39 0461 123456",
      vatOrTaxCode: "RSSMRC80A01L378Z",
      role: UserRole.LANDLORD
    });
    landlordToken = regLandlord.body.accessToken;
    landlordId = regLandlord.body.user.id;

    const regOutsider = await request(app).post("/api/v1/auth/register").send({
      email: "outsider.rev@trentoviva.it",
      password: "Password123!",
      fullName: "Esterno Cittadino",
      role: UserRole.CITIZEN
    });
    outsiderToken = regOutsider.body.accessToken;

    const space = await SpaceModel.create({
      landlordId,
      title: "Bottega Storica Via Oriola",
      description: "Locale commerciale ristrutturato nel centro storico di Trento",
      category: "Negozio",
      address: "Via Oriola 24, Trento",
      district: "Centro Storico",
      location: { type: "Point", coordinates: [11.1219, 46.0679] },
      areaSqm: 48,
      dailyRateEur: 100,
      status: SpaceStatus.FREE
    });

    const completedBooking = await BookingModel.create({
      spaceId: space._id,
      creatorId,
      landlordId,
      startDate: dayOffsetDate(-10),
      endDate: dayOffsetDate(-5),
      durationDays: 6,
      status: BookingStatus.COMPLETED,
      fees: {
        baseRentEur: 600,
        creatorFeeEur: 60,
        landlordFeeEur: 30,
        totalChargedToCreatorEur: 660,
        netPayoutToLandlordEur: 570
      },
      payment: { status: PaymentStatus.PAID, receiptId: "REC-730-2026-001", provider: "SIMULATED_PCI_GATEWAY" }
    });
    completedBookingId = completedBooking._id.toString();

    const activeBooking = await BookingModel.create({
      spaceId: space._id,
      creatorId,
      landlordId,
      startDate: dayOffsetDate(1),
      endDate: dayOffsetDate(4),
      durationDays: 4,
      status: BookingStatus.CONFIRMED,
      fees: {
        baseRentEur: 400,
        creatorFeeEur: 40,
        landlordFeeEur: 20,
        totalChargedToCreatorEur: 440,
        netPayoutToLandlordEur: 380
      },
      payment: { status: PaymentStatus.PAID, provider: "SIMULATED_PCI_GATEWAY" }
    });
    activeBookingId = activeBooking._id.toString();
  });

  afterAll(async () => { await stopInMemoryReplicaSet(); });

  it("permette recensioni reciproche solo a prenotazione conclusa, impedisce duplicati e aggiorna la media pubblica", async () => {
    const earlyRes = await request(app)
      .post(`/api/v1/bookings/${activeBookingId}/reviews`)
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({ rating: 5, comment: "Locale fantastico ma prenotazione non ancora conclusa" });
    expect(earlyRes.status).toBe(409);

    const cRev = await request(app)
      .post(`/api/v1/bookings/${completedBookingId}/reviews`)
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({ rating: 5, comment: "Spazio impeccabile e proprietario molto disponibile." });
    expect(cRev.status).toBe(201);
    expect(cRev.body.direction).toBe("CREATOR_TO_SPACE");

    const dupRev = await request(app)
      .post(`/api/v1/bookings/${completedBookingId}/reviews`)
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({ rating: 4, comment: "Tentativo duplicato" });
    expect(dupRev.status).toBe(409);

    const lRev = await request(app)
      .post(`/api/v1/bookings/${completedBookingId}/reviews`)
      .set("Authorization", `Bearer ${landlordToken}`)
      .send({ rating: 4, comment: "Creatrice puntuale, locale restituito in ordine." });
    expect(lRev.status).toBe(201);
    expect(lRev.body.direction).toBe("LANDLORD_TO_CREATOR");

    const publicLandlord = await request(app).get(`/api/v1/users/${landlordId}/public`);
    expect(publicLandlord.status).toBe(200);
    expect(publicLandlord.body.reviewsCount).toBe(1);
    expect(publicLandlord.body.averageRating).toBe(5);

    const listUserRevs = await request(app).get(`/api/v1/users/${creatorId}/reviews`);
    expect(listUserRevs.status).toBe(200);
    expect(listUserRevs.body.data).toHaveLength(1);
    expect(listUserRevs.body.data[0].rating).toBe(4);
  });

  it("genera la ricevuta fiscale 730 in PDF esclusivamente per il Proprietario della prenotazione", async () => {
    const forbiddenRes = await request(app)
      .get(`/api/v1/bookings/${completedBookingId}/tax-receipt.pdf`)
      .set("Authorization", `Bearer ${outsiderToken}`);
    expect(forbiddenRes.status).toBe(403);

    const pdfRes = await request(app)
      .get(`/api/v1/bookings/${completedBookingId}/tax-receipt.pdf`)
      .set("Authorization", `Bearer ${landlordToken}`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers["content-type"]).toContain("application/pdf");
    expect(Buffer.from(pdfRes.body).subarray(0, 5).toString("ascii")).toBe("%PDF-");
  });
});
