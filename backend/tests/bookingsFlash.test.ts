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

function formatUtcOffsetDays(offsetDays: number): string {
  const now = new Date();
  const dt = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offsetDays)
  );
  return dt.toISOString().slice(0, 10);
}

describe("Epica 4.1 — Motore Prenotazioni Flash (1-30 gg) & Prevenzione Double Booking (ACID)", () => {
  const app = createApp();
  let creatorToken = "";
  let secondCreatorToken = "";
  let landlordToken = "";
  let citizenToken = "";

  const belenzaniSpaceId = "661000000000000000000001";
  const manciSpaceId = "661000000000000000000002";

  beforeAll(async () => {
    await startInMemoryReplicaSet();
  });

  beforeEach(async () => {
    await clearInMemoryDatabase();
    await runDeterministicSeed();

    const creatorRes = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "creatore1.booking@trentoviva.it",
        password: "Password123!",
        fullName: "Giulia Creatrice",
        role: UserRole.CREATOR
      });
    expect(creatorRes.status).toBe(201);
    creatorToken = creatorRes.body.accessToken;

    const secondCreatorRes = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "creatore2.booking@trentoviva.it",
        password: "Password123!",
        fullName: "Matteo Creatore",
        role: UserRole.CREATOR
      });
    expect(secondCreatorRes.status).toBe(201);
    secondCreatorToken = secondCreatorRes.body.accessToken;

    const citizenRes = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "cittadino.booking@trentoviva.it",
        password: "Password123!",
        fullName: "Paolo Cittadino",
        role: UserRole.CITIZEN
      });
    expect(citizenRes.status).toBe(201);
    citizenToken = citizenRes.body.accessToken;

    // Crea un Proprietario con un proprio locale FREE dedicato ai test di ownership e landlord/bookings
    const landlordRes = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "proprietario.booking@trentoviva.it",
        password: "Password123!",
        fullName: "Roberto Proprietario",
        roles: [UserRole.LANDLORD, UserRole.CREATOR]
      });
    expect(landlordRes.status).toBe(201);
    landlordToken = landlordRes.body.accessToken;
  });

  afterAll(async () => {
    await stopInMemoryReplicaSet();
  });

  describe("Validazione durata (1-30 giorni), ruoli e stato iniziale non confermato (AC-US03-01)", () => {
    it("crea una richiesta valida di 1 giorno e una di 30 giorni inclusi in stato PENDING_SIGNATURE", async () => {
      const singleDay = formatUtcOffsetDays(15);
      const res1 = await request(app)
        .post("/api/v1/bookings")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({
          spaceId: manciSpaceId,
          startDate: singleDay,
          endDate: singleDay
        });

      expect(res1.status).toBe(201);
      expect(res1.body.durationDays).toBe(1);
      expect(res1.body.status).toBe(BookingStatus.PENDING_SIGNATURE);
      expect(res1.body.payment.status).toBe(PaymentStatus.PENDING);
      expect(res1.body.fees.baseRentEur).toBe(130);
      expect(res1.body.fees.creatorFeeEur).toBe(13);
      expect(res1.body.fees.totalChargedToCreatorEur).toBe(143);

      const start30 = formatUtcOffsetDays(20);
      const end30 = formatUtcOffsetDays(49); // 30 giorni inclusi
      const res30 = await request(app)
        .post("/api/v1/bookings")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({
          spaceId: manciSpaceId,
          startDate: start30,
          endDate: end30
        });

      expect(res30.status).toBe(201);
      expect(res30.body.durationDays).toBe(30);
      expect(res30.body.status).toBe(BookingStatus.PENDING_SIGNATURE);
    });

    it("rifiuta durate > 30 giorni (31 giorni), date invertite o date nel passato con 400 VALIDATION_ERROR", async () => {
      const res31 = await request(app)
        .post("/api/v1/bookings")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({
          spaceId: manciSpaceId,
          startDate: formatUtcOffsetDays(10),
          endDate: formatUtcOffsetDays(40) // 31 giorni inclusi
        });
      expect(res31.status).toBe(400);
      expect(res31.body.code).toBe("VALIDATION_ERROR");

      const resPast = await request(app)
        .post("/api/v1/bookings")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({
          spaceId: manciSpaceId,
          startDate: formatUtcOffsetDays(-2),
          endDate: formatUtcOffsetDays(2)
        });
      expect(resPast.status).toBe(400);
      expect(resPast.body.code).toBe("VALIDATION_ERROR");

      const resInverted = await request(app)
        .post("/api/v1/bookings")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({
          spaceId: manciSpaceId,
          startDate: formatUtcOffsetDays(12),
          endDate: formatUtcOffsetDays(10)
        });
      expect(resInverted.status).toBe(400);
      expect(resInverted.body.code).toBe("VALIDATION_ERROR");
    });

    it("nega la prenotazione a un CITIZEN (403) e vieta a un Proprietario di prenotare il proprio locale (403)", async () => {
      const citizenAttempt = await request(app)
        .post("/api/v1/bookings")
        .set("Authorization", `Bearer ${citizenToken}`)
        .send({
          spaceId: manciSpaceId,
          startDate: formatUtcOffsetDays(12),
          endDate: formatUtcOffsetDays(14)
        });
      expect(citizenAttempt.status).toBe(403);

      const landlordUser = await UserModel.findOne({ email: "proprietario.booking@trentoviva.it" });
      const ownSpace = await SpaceModel.create({
        landlordId: landlordUser!._id,
        title: "Locale Proprio Centro",
        description: "Locale commerciale del proprietario test.",
        category: "RETAIL",
        address: "Via Verdi 10, Trento",
        district: "Centro Storico",
        location: { type: "Point", coordinates: [11.121, 46.067] },
        areaSqm: 45,
        dailyRateEur: 90,
        status: SpaceStatus.FREE
      });

      const selfBookingAttempt = await request(app)
        .post("/api/v1/bookings")
        .set("Authorization", `Bearer ${landlordToken}`)
        .send({
          spaceId: ownSpace._id.toString(),
          startDate: formatUtcOffsetDays(12),
          endDate: formatUtcOffsetDays(14)
        });
      expect(selfBookingAttempt.status).toBe(403);
    });
  });

  describe("Prevenzione Double-Booking & Concorrenza ACID (AC-US03-01, AC-US03-06, RNF-04)", () => {
    it("rifiuta con 409 DOUBLE_BOOKING una richiesta sovrapposta a una prenotazione CONFIRMED esistente o a un periodo bloccato", async () => {
      // Nel seed Via Belenzani ha già una prenotazione CONFIRMED da -1 a +6 giorni
      const overlapConfirmed = await request(app)
        .post("/api/v1/bookings")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({
          spaceId: belenzaniSpaceId,
          startDate: formatUtcOffsetDays(2),
          endDate: formatUtcOffsetDays(5)
        });
      expect(overlapConfirmed.status).toBe(409);
      expect(overlapConfirmed.body.code).toBe("DOUBLE_BOOKING");

      // Imposta finestra di indisponibilità manuale su Via Manci e verifica blocco
      const blockStart = formatUtcOffsetDays(25);
      const blockEnd = formatUtcOffsetDays(28);
      await SpaceModel.findByIdAndUpdate(manciSpaceId, {
        $push: {
          unavailablePeriods: {
            startDate: new Date(`${blockStart}T00:00:00.000Z`),
            endDate: new Date(`${blockEnd}T00:00:00.000Z`),
            reason: "Lavori manutenzione"
          }
        }
      });

      const overlapBlocked = await request(app)
        .post("/api/v1/bookings")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({
          spaceId: manciSpaceId,
          startDate: formatUtcOffsetDays(27),
          endDate: formatUtcOffsetDays(30)
        });
      expect(overlapBlocked.status).toBe(409);
      expect(overlapBlocked.body.code).toBe("DOUBLE_BOOKING");
    });

    it("gestisce richieste simultanee concorrenti (Promise.all) impedendo qualsiasi doppia prenotazione sovrapposta", async () => {
      const startDate = formatUtcOffsetDays(18);
      const endDate = formatUtcOffsetDays(22);

      const [resA, resB] = await Promise.all([
        request(app)
          .post("/api/v1/bookings")
          .set("Authorization", `Bearer ${creatorToken}`)
          .send({ spaceId: manciSpaceId, startDate, endDate }),
        request(app)
          .post("/api/v1/bookings")
          .set("Authorization", `Bearer ${secondCreatorToken}`)
          .send({ spaceId: manciSpaceId, startDate, endDate })
      ]);

      const statuses = [resA.status, resB.status].sort((a, b) => a - b);
      expect(statuses).toEqual([201, 409]);

      const rejected = resA.status === 409 ? resA : resB;
      expect(rejected.body.code).toBe("DOUBLE_BOOKING");

      const createdBookings = await BookingModel.find({
        spaceId: manciSpaceId,
        startDate: new Date(`${startDate}T00:00:00.000Z`)
      });
      expect(createdBookings).toHaveLength(1);
    });
  });

  describe("Consultazione Creatore/Proprietario & Politiche di Annullamento (RF-05)", () => {
    it("permette al Creatore di consultare GET /api/v1/bookings/my e al Proprietario di consultare GET /api/v1/landlord/bookings", async () => {
      const landlordUser = await UserModel.findOne({ email: "proprietario.booking@trentoviva.it" });
      const space = await SpaceModel.create({
        landlordId: landlordUser!._id,
        title: "Bottega Artigiana San Martino",
        description: "Spazio espositivo luminoso.",
        category: "ARTIGIANATO",
        address: "Via San Martino 22, Trento",
        district: "San Martino",
        location: { type: "Point", coordinates: [11.123, 46.071] },
        areaSqm: 40,
        dailyRateEur: 80,
        status: SpaceStatus.FREE
      });

      const createRes = await request(app)
        .post("/api/v1/bookings")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({
          spaceId: space._id.toString(),
          startDate: formatUtcOffsetDays(14),
          endDate: formatUtcOffsetDays(16)
        });
      expect(createRes.status).toBe(201);
      const bookingId = createRes.body.id;

      const myRes = await request(app)
        .get("/api/v1/bookings/my")
        .set("Authorization", `Bearer ${creatorToken}`);
      expect(myRes.status).toBe(200);
      expect(myRes.body.data.some((b: { id: string }) => b.id === bookingId)).toBe(true);

      const landlordListRes = await request(app)
        .get("/api/v1/landlord/bookings")
        .set("Authorization", `Bearer ${landlordToken}`);
      expect(landlordListRes.status).toBe(200);
      expect(landlordListRes.body.data.some((b: { id: string }) => b.id === bookingId)).toBe(true);
      expect(landlordListRes.body.data[0].fees.netPayoutToLandlordEur).toBe(228); // 240 - 5%

      // Estraneo non può consultare GET /api/v1/bookings/:id
      const forbiddenDetail = await request(app)
        .get(`/api/v1/bookings/${bookingId}`)
        .set("Authorization", `Bearer ${secondCreatorToken}`);
      expect(forbiddenDetail.status).toBe(403);
    });

    it("applica le politiche di annullamento: consente prima dell'inizio (con rimborso se PAID) e blocca se già iniziato", async () => {
      const createRes = await request(app)
        .post("/api/v1/bookings")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({
          spaceId: manciSpaceId,
          startDate: formatUtcOffsetDays(15),
          endDate: formatUtcOffsetDays(17)
        });
      expect(createRes.status).toBe(201);
      const bookingId = createRes.body.id;

      // Simula prenotazione confermata e pagata prima della data di inizio
      await BookingModel.findByIdAndUpdate(bookingId, {
        status: BookingStatus.CONFIRMED,
        "payment.status": PaymentStatus.PAID,
        "payment.receiptId": "RCPT-TEST-001",
        "payment.paidAt": new Date()
      });

      const cancelRes = await request(app)
        .post(`/api/v1/bookings/${bookingId}/cancel`)
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({ reason: "Cambio programma evento" });

      expect(cancelRes.status).toBe(200);
      expect(cancelRes.body.status).toBe(BookingStatus.CANCELLED);
      expect(cancelRes.body.payment.status).toBe(PaymentStatus.REFUNDED);

      // Prenotazione già iniziata (startDate ieri): annullamento vietato (409 CONFLICT)
      const creatorUser = await UserModel.findOne({ email: "creatore1.booking@trentoviva.it" });
      const spaceDoc = await SpaceModel.findById(manciSpaceId);
      const activeBooking = await BookingModel.create({
        spaceId: spaceDoc!._id,
        creatorId: creatorUser!._id,
        landlordId: spaceDoc!.landlordId,
        startDate: new Date(`${formatUtcOffsetDays(-1)}T00:00:00.000Z`),
        endDate: new Date(`${formatUtcOffsetDays(2)}T00:00:00.000Z`),
        durationDays: 4,
        fees: {
          baseRentEur: 560,
          creatorFeeEur: 56,
          landlordFeeEur: 28,
          totalChargedToCreatorEur: 616,
          netPayoutToLandlordEur: 532
        },
        payment: { status: PaymentStatus.PAID, provider: "SIMULATED_PCI_GATEWAY" },
        status: BookingStatus.CONFIRMED
      });

      const lateCancelRes = await request(app)
        .post(`/api/v1/bookings/${activeBooking._id.toString()}/cancel`)
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({ reason: "Tentativo tardivo" });

      expect(lateCancelRes.status).toBe(409);
      expect(lateCancelRes.body.code).toBe("CONFLICT");
    });
  });
});
