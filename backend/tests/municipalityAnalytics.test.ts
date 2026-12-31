import request from "supertest";
import { createApp } from "../src/app";
import { UserRole } from "../src/constants/roles";
import { BookingStatus, PaymentStatus, SpaceStatus } from "../src/constants/statuses";
import { BookingModel, EventModel, SpaceModel, UserModel } from "../src/models";
import { signJwtToken } from "../src/utils/cryptoAuth";
import { runDeterministicSeed } from "../src/scripts/seed";
import { clearInMemoryDatabase, startInMemoryReplicaSet, stopInMemoryReplicaSet } from "./helpers/dbTestHelper";

function dayOffsetDate(days: number): Date {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + days));
}

describe("Epica 5.4 - Cruscotto Analitico Anonimizzato per Ente Pubblico (RF-12 / RNF-05)", () => {
  const app = createApp();
  let publicEntityToken = "";
  let citizenToken = "";

  beforeAll(async () => { await startInMemoryReplicaSet(); });

  beforeEach(async () => {
    await clearInMemoryDatabase();
    await runDeterministicSeed();

    const entityUser = await UserModel.create({
      email: "osservatorio.urbano@comune.trento.it",
      passwordHash: "hashed-secret",
      fullName: "Ufficio Rigenerazione Urbana Comune di Trento",
      role: UserRole.PUBLIC_ENTITY,
      roles: [UserRole.PUBLIC_ENTITY]
    });
    publicEntityToken = signJwtToken({
      sub: entityUser._id.toString(),
      email: entityUser.email,
      role: UserRole.PUBLIC_ENTITY,
      roles: [UserRole.PUBLIC_ENTITY],
      tokenType: "access"
    });

    const regCitizen = await request(app).post("/api/v1/auth/register").send({
      email: "cittadino.check@trentoviva.it",
      password: "Password123!",
      fullName: "Anna Cittadina",
      role: UserRole.CITIZEN
    });
    citizenToken = regCitizen.body.accessToken;

    const landlord = await UserModel.findOne({ role: UserRole.LANDLORD }).exec();
    const creator = await UserModel.findOne({ role: UserRole.CREATOR }).exec();

    const spaceSanMartino = await SpaceModel.create({
      landlordId: landlord!._id,
      title: "Spazio Temporaneo San Martino",
      description: "Locale vetrina su strada per iniziative culturali",
      category: "Negozio",
      address: "Via San Martino 42, Trento",
      district: "San Martino",
      location: { type: "Point", coordinates: [11.1235, 46.0731] },
      areaSqm: 60,
      dailyRateEur: 90,
      status: SpaceStatus.FREE
    });

    const startDate = dayOffsetDate(-3);
    const endDate = dayOffsetDate(6);
    const booking = await BookingModel.create({
      spaceId: spaceSanMartino._id,
      creatorId: creator!._id,
      landlordId: landlord!._id,
      startDate,
      endDate,
      durationDays: 10,
      status: BookingStatus.CONFIRMED,
      fees: {
        baseRentEur: 900,
        creatorFeeEur: 90,
        landlordFeeEur: 45,
        totalChargedToCreatorEur: 990,
        netPayoutToLandlordEur: 855
      },
      payment: { status: PaymentStatus.PAID, receiptId: "REC-MUN-001", provider: "SIMULATED_PCI_GATEWAY" }
    });

    await EventModel.create({
      bookingId: booking._id,
      spaceId: spaceSanMartino._id,
      creatorId: creator!._id,
      title: "Bottega Artigiana San Martino",
      description: "Esposizione e laboratori aperti",
      category: "Design & Artigianato",
      openingHours: "10:00 - 19:00",
      address: spaceSanMartino.address,
      district: spaceSanMartino.district,
      location: spaceSanMartino.location,
      startDate,
      endDate,
      isPublished: true
    });
  });

  afterAll(async () => { await stopInMemoryReplicaSet(); });

  it("nega accesso a ruoli non istituzionali e restituisce KPI anonimizzati senza PII per PUBLIC_ENTITY", async () => {
    const forbiddenRes = await request(app)
      .get("/api/v1/municipality/dashboard")
      .set("Authorization", `Bearer ${citizenToken}`);
    expect(forbiddenRes.status).toBe(403);

    const dashRes = await request(app)
      .get("/api/v1/municipality/dashboard")
      .set("Authorization", `Bearer ${publicEntityToken}`);
    expect(dashRes.status).toBe(200);
    expect(dashRes.body.kpis.totalApprovedSpaces).toBeGreaterThanOrEqual(1);
    expect(dashRes.body.kpis.reactivatedSpacesCount).toBeGreaterThanOrEqual(1);
    expect(dashRes.body.kpis.occupancyRatePercent).toBeGreaterThan(0);
    expect(Array.isArray(dashRes.body.byDistrict)).toBe(true);
    expect(Array.isArray(dashRes.body.timeline)).toBe(true);
    expect(Array.isArray(dashRes.body.popupDensityPoints)).toBe(true);

    const serialized = JSON.stringify(dashRes.body);
    expect(serialized).not.toContain("@");
    expect(serialized).not.toContain("creatorId");
    expect(serialized).not.toContain("landlordId");
    expect(serialized).not.toContain("vatOrTaxCode");

    const filteredRes = await request(app)
      .get("/api/v1/municipality/dashboard")
      .query({ district: "San Martino" })
      .set("Authorization", `Bearer ${publicEntityToken}`);
    expect(filteredRes.status).toBe(200);
    expect(filteredRes.body.kpis.reactivatedSpacesCount).toBe(1);
  });

  it("esporta i report territoriali aggregati in CSV e JSON senza dati personali", async () => {
    const csvRes = await request(app)
      .get("/api/v1/municipality/dashboard/export")
      .query({ format: "csv" })
      .set("Authorization", `Bearer ${publicEntityToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers["content-type"]).toContain("text/csv");
    expect(csvRes.text).toContain("Quartiere;Locali_Approvati;Locali_Riattivati;PopUp_Attivi;Giorni_Occupati");
    expect(csvRes.text).toContain("San Martino");
    expect(csvRes.text).not.toContain("@");

    const jsonRes = await request(app)
      .get("/api/v1/municipality/dashboard/export")
      .query({ format: "json" })
      .set("Authorization", `Bearer ${publicEntityToken}`);
    expect(jsonRes.status).toBe(200);
    expect(jsonRes.body.kpis).toBeDefined();
    expect(Array.isArray(jsonRes.body.byCategory)).toBe(true);
    expect(Array.isArray(jsonRes.body.byDurationBucket)).toBe(true);
    expect(csvRes.text).toContain("SEZIONE;ANDAMENTO_MENSILE");
    expect(csvRes.text).toContain("SEZIONE;DISTRIBUZIONE_PER_CATEGORIA");
    expect(csvRes.text).toContain("SEZIONE;DISTRIBUZIONE_PER_FASCIA_DURATA");

    // Caso senza locali approvati nel quartiere filtrato -> indici percentuali null (non disponibile)
    const emptyDistrictRes = await request(app)
      .get("/api/v1/municipality/dashboard")
      .query({ district: "QuartiereInesistente" })
      .set("Authorization", `Bearer ${publicEntityToken}`);
    expect(emptyDistrictRes.status).toBe(200);
    expect(emptyDistrictRes.body.kpis.totalApprovedSpaces).toBe(0);
    expect(emptyDistrictRes.body.kpis.occupancyRatePercent).toBeNull();
    expect(emptyDistrictRes.body.kpis.reactivationRatePercent).toBeNull();
    expect(emptyDistrictRes.body.kpis.averageBookingDurationDays).toBeNull();
  });
});
