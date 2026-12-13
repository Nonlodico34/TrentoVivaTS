import request from "supertest";
import { createApp } from "../src/app";
import { UserRole } from "../src/constants/roles";
import { BookingStatus, PaymentStatus, SpaceStatus } from "../src/constants/statuses";
import { BookingModel, EventModel, SpaceModel, UserModel } from "../src/models";
import { runDeterministicSeed } from "../src/scripts/seed";
import { clearInMemoryDatabase, startInMemoryReplicaSet, stopInMemoryReplicaSet } from "./helpers/dbTestHelper";

function dayOffsetDate(days: number): Date {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + days));
}

describe("Epica 5.2 - Preferiti & Motore Consigli Personalizzati", () => {
  const app = createApp();
  let citizenToken = "";
  let freshCitizenToken = "";
  let citizenId = "";
  let artEventId = "";
  let foodEventId = "";

  beforeAll(async () => { await startInMemoryReplicaSet(); });

  beforeEach(async () => {
    await clearInMemoryDatabase();
    await runDeterministicSeed();

    const reg1 = await request(app).post("/api/v1/auth/register").send({
      email: "cittadino.arte@trentoviva.it",
      password: "Password123!",
      fullName: "Elena Cittadina",
      role: UserRole.CITIZEN
    });
    citizenToken = reg1.body.accessToken;
    citizenId = reg1.body.user.id;

    const reg2 = await request(app).post("/api/v1/auth/register").send({
      email: "cittadino.nuovo@trentoviva.it",
      password: "Password123!",
      fullName: "Luca Nuovo",
      role: UserRole.CITIZEN
    });
    freshCitizenToken = reg2.body.accessToken;

    const landlord = await UserModel.findOne({ role: UserRole.LANDLORD }).exec();
    const creator = await UserModel.findOne({ role: UserRole.CREATOR }).exec();
    const space = await SpaceModel.create({
      landlordId: landlord!._id,
      title: "Spazio Test Consigli",
      description: "Locale in centro Trento per test raccomandazioni",
      address: "Via Belenzani 10, Trento",
      district: "Centro Storico",
      location: { type: "Point", coordinates: [11.1215, 46.0682] },
      sizeSqm: 55,
      dailyPriceEur: 120,
      status: SpaceStatus.APPROVED
    });

    const startDate = dayOffsetDate(1);
    const endDate = dayOffsetDate(6);

    const bFood = await BookingModel.create({
      spaceId: space._id,
      creatorId: creator!._id,
      landlordId: landlord!._id,
      startDate,
      endDate,
      durationDays: 6,
      status: BookingStatus.CONFIRMED,
      pricing: { dailyPriceEur: 120, subtotalEur: 720, platformFeeRate: 0.1, platformFeeEur: 72, totalCreatorEur: 792, netLandlordEur: 648 },
      contract: { acceptedByCreator: true },
      payment: { status: PaymentStatus.PAID }
    });

    const bArt = await BookingModel.create({
      spaceId: space._id,
      creatorId: creator!._id,
      landlordId: landlord!._id,
      startDate,
      endDate,
      durationDays: 6,
      status: BookingStatus.CONFIRMED,
      pricing: { dailyPriceEur: 120, subtotalEur: 720, platformFeeRate: 0.1, platformFeeEur: 72, totalCreatorEur: 792, netLandlordEur: 648 },
      contract: { acceptedByCreator: true },
      payment: { status: PaymentStatus.PAID }
    });

    const evFood = await EventModel.create({
      bookingId: bFood._id,
      spaceId: space._id,
      creatorId: creator!._id,
      title: "Degustazione Trentodoc Pop-Up",
      description: "Bollicine di montagna nel cuore di Trento",
      category: "Enogastronomia Locale",
      openingHours: "11:00 - 21:00",
      address: space.address,
      district: space.district,
      location: space.location,
      startDate,
      endDate,
      isPublished: true
    });
    foodEventId = evFood._id.toString();

    const evArt = await EventModel.create({
      bookingId: bArt._id,
      spaceId: space._id,
      creatorId: creator!._id,
      title: "Galleria Contemporanea Dolomiti",
      description: "Mostra temporanea di fotografia e scultura",
      category: "Arte & Fotografia",
      openingHours: "10:00 - 19:00",
      address: space.address,
      district: space.district,
      location: space.location,
      startDate,
      endDate,
      isPublished: true
    });
    artEventId = evArt._id.toString();
  });

  afterAll(async () => { await stopInMemoryReplicaSet(); });

  it("gestisce aggiunta idempotente, elenco e rimozione dei preferiti del Cittadino", async () => {
    const addRes = await request(app)
      .post(`/api/v1/users/me/favorites/${artEventId}`)
      .set("Authorization", `Bearer ${citizenToken}`);
    expect(addRes.status).toBe(200);
    expect(addRes.body.favoriteEventIds).toContain(artEventId);

    const addDupRes = await request(app)
      .post(`/api/v1/users/me/favorites/${artEventId}`)
      .set("Authorization", `Bearer ${citizenToken}`);
    expect(addDupRes.status).toBe(200);
    expect(addDupRes.body.favoriteEventIds.filter((id: string) => id === artEventId)).toHaveLength(1);

    const listRes = await request(app)
      .get("/api/v1/users/me/favorites")
      .set("Authorization", `Bearer ${citizenToken}`);
    expect(listRes.status).toBe(200);
    expect(listRes.body.data).toHaveLength(1);
    expect(listRes.body.data[0].id).toBe(artEventId);

    const delRes = await request(app)
      .delete(`/api/v1/users/me/favorites/${artEventId}`)
      .set("Authorization", `Bearer ${citizenToken}`);
    expect(delRes.status).toBe(200);
    expect(delRes.body.favoriteEventIds).not.toContain(artEventId);
  });

  it("ordina i consigli personalizzati in base a categorie preferite e preferiti salvati con fallback per nuovi utenti", async () => {
    await UserModel.findByIdAndUpdate(citizenId, {
      $set: { preferredCategories: ["Arte & Fotografia"] }
    }).exec();

    const recRes = await request(app)
      .get("/api/v1/events/recommended")
      .set("Authorization", `Bearer ${citizenToken}`);
    expect(recRes.status).toBe(200);
    expect(Array.isArray(recRes.body.data)).toBe(true);
    expect(recRes.body.data.length).toBeGreaterThanOrEqual(2);
    expect(recRes.body.data[0].id).toBe(artEventId);
    expect(recRes.body.data[0].category).toBe("Arte & Fotografia");

    const fallbackRes = await request(app)
      .get("/api/v1/events/recommended")
      .set("Authorization", `Bearer ${freshCitizenToken}`);
    expect(fallbackRes.status).toBe(200);
    expect(fallbackRes.body.data.length).toBeGreaterThanOrEqual(2);
    expect(foodEventId).toBeTruthy();
  });
});
