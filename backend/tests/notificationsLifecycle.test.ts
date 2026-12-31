import request from "supertest";
import { createApp } from "../src/app";
import { UserRole } from "../src/constants/roles";
import { SpaceStatus } from "../src/constants/statuses";
import { NotificationModel, SpaceModel, UserModel } from "../src/models";
import { runDeterministicSeed } from "../src/scripts/seed";
import {
  clearInMemoryDatabase,
  startInMemoryReplicaSet,
  stopInMemoryReplicaSet
} from "./helpers/dbTestHelper";

function futureIsoDate(daysAhead: number): string {
  const d = new Date();
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + daysAhead));
  return target.toISOString().slice(0, 10);
}

describe("Ciclo di vita notifiche (prenotazioni, contratto, pagamento, pop-up, annullamento)", () => {
  const app = createApp();
  let creatorToken = "";
  let landlordToken = "";
  let creatorId = "";
  let landlordId = "";
  let spaceId = "";

  beforeAll(async () => {
    await startInMemoryReplicaSet();
  });

  beforeEach(async () => {
    await clearInMemoryDatabase();
    await runDeterministicSeed();

    const regLandlord = await request(app).post("/api/v1/auth/register").send({
      email: "landlord.notif@trentoviva.it",
      password: "Password123!",
      fullName: "Mario Proprietario",
      role: UserRole.LANDLORD
    });
    landlordToken = regLandlord.body.accessToken;
    landlordId = regLandlord.body.user.id;

    const regCreator = await request(app).post("/api/v1/auth/register").send({
      email: "creator.notif@trentoviva.it",
      password: "Password123!",
      fullName: "Giulia Creatrice",
      role: UserRole.CREATOR
    });
    creatorToken = regCreator.body.accessToken;
    creatorId = regCreator.body.user.id;

    const landlordDoc = await UserModel.findById(landlordId).exec();
    const space = await SpaceModel.create({
      landlordId: landlordDoc!._id,
      title: "Atelier Via Oriola",
      description: "Spazio vetrina per eventi e pop-up",
      category: "Negozio",
      address: "Via Oriola 10, Trento",
      district: "Centro Storico",
      location: { type: "Point", coordinates: [11.1211, 46.0679] },
      areaSqm: 45,
      dailyRateEur: 80,
      status: SpaceStatus.FREE
    });
    spaceId = space._id.toString();
  });

  afterAll(async () => {
    await stopInMemoryReplicaSet();
  });

  it("genera notifiche per creazione, firma contratto, pagamento confermato e pubblicazione pop-up", async () => {
    // 1) Creazione prenotazione -> BOOKING_CREATED al Proprietario
    const createRes = await request(app)
      .post("/api/v1/bookings")
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({
        spaceId,
        startDate: futureIsoDate(10),
        endDate: futureIsoDate(12)
      });
    expect(createRes.status).toBe(201);
    const bookingId = createRes.body.id as string;

    // 2) Firma contratto -> BOOKING_CONTRACT_SIGNED al Proprietario
    const contractRes = await request(app)
      .post(`/api/v1/bookings/${bookingId}/accept`)
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({ accepted: true });
    expect(contractRes.status).toBe(200);

    // 3) Pagamento simulato -> BOOKING_CONFIRMED a Creatore e Proprietario
    const payRes = await request(app)
      .post("/api/v1/payments/checkout")
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({ bookingId, simulatedOutcome: "PAID", idempotencyKey: `notif-pay-${bookingId}` });
    expect(payRes.status).toBe(200);

    // 4) Pubblicazione Pop-Up -> POPUP_PUBLISHED al Proprietario
    const popupRes = await request(app)
      .post(`/api/v1/bookings/${bookingId}/popup`)
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({
        title: "Ceramica Contemporanea Trento",
        description: "Esposizione e vendita artigianale",
        category: "Design & Artigianato",
        openingHours: "10:00 - 19:00"
      });
    expect(popupRes.status).toBe(201);

    const landlordNotifs = await NotificationModel.find({ recipientUserId: landlordId }).lean().exec();
    const landlordTypes = landlordNotifs.map((n) => n.type);
    expect(landlordTypes).toContain("BOOKING_CREATED");
    expect(landlordTypes).toContain("BOOKING_CONTRACT_SIGNED");
    expect(landlordTypes).toContain("BOOKING_CONFIRMED");
    expect(landlordTypes).toContain("POPUP_PUBLISHED");

    const creatorNotifs = await NotificationModel.find({ recipientUserId: creatorId }).lean().exec();
    const creatorTypes = creatorNotifs.map((n) => n.type);
    expect(creatorTypes).toContain("BOOKING_CONFIRMED");
  });

  it("notifica la controparte con BOOKING_CANCELLED e motivazione quando una prenotazione viene annullata", async () => {
    const createRes = await request(app)
      .post("/api/v1/bookings")
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({
        spaceId,
        startDate: futureIsoDate(20),
        endDate: futureIsoDate(22)
      });
    expect(createRes.status).toBe(201);
    const bookingId = createRes.body.id as string;

    const cancelRes = await request(app)
      .post(`/api/v1/bookings/${bookingId}/cancel`)
      .set("Authorization", `Bearer ${landlordToken}`)
      .send({ reason: "Lavori urgenti di manutenzione" });
    expect(cancelRes.status).toBe(200);

    const creatorNotifsRes = await request(app)
      .get("/api/v1/notifications")
      .set("Authorization", `Bearer ${creatorToken}`);
    expect(creatorNotifsRes.status).toBe(200);

    const cancelNotif = creatorNotifsRes.body.data.find(
      (n: { type: string }) => n.type === "BOOKING_CANCELLED"
    );
    expect(cancelNotif).toBeDefined();
    expect(cancelNotif.message).toContain("Lavori urgenti di manutenzione");
    expect(cancelNotif.actionUrl).toBe("/creator/dashboard");
  });
});