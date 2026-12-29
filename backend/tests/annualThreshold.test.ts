import request from "supertest";
import { createApp } from "../src/app";
import {
  ANNUAL_CUMULATIVE_DAYS_THRESHOLD,
  CONTRACT_REGISTRATION_MIN_TAX_EUR
} from "../src/constants/fees";
import { UserRole } from "../src/constants/roles";
import { SpaceModel, UserModel } from "../src/models";
import { runDeterministicSeed } from "../src/scripts/seed";
import { computeDaysByCalendarYear } from "../src/validators/booking.validator";
import {
  clearInMemoryDatabase,
  startInMemoryReplicaSet,
  stopInMemoryReplicaSet
} from "./helpers/dbTestHelper";

describe("TODO 9 — Controllo soglia 30 giorni cumulativi/anno tra le stesse parti (DPR 131/1986)", () => {
  const app = createApp();
  const baseSpaceId = "661000000000000000000002";
  const futureYear = new Date().getUTCFullYear() + 1;
  let creatorToken = "";
  let landlordToken = "";
  let secondSpaceSameLandlordId = "";
  let spaceOtherLandlordId = "";

  beforeAll(async () => {
    await startInMemoryReplicaSet();
  });

  beforeEach(async () => {
    await clearInMemoryDatabase();
    await runDeterministicSeed();

    const creatorRes = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "creatore.soglia@trentoviva.it",
        password: "Password123!",
        fullName: "Chiara Soglia",
        role: UserRole.CREATOR
      });
    expect(creatorRes.status).toBe(201);
    creatorToken = creatorRes.body.accessToken;

    const baseSpace = await SpaceModel.findById(baseSpaceId).exec();
    expect(baseSpace).not.toBeNull();
    const landlord1 = await UserModel.findById(baseSpace!.landlordId).exec();
    expect(landlord1).not.toBeNull();

    // Crea un secondo locale appartenente allo stesso proprietario
    const secondSpaceObj = baseSpace!.toObject() as unknown as Record<string, unknown>;
    delete secondSpaceObj._id;
    delete secondSpaceObj.createdAt;
    delete secondSpaceObj.updatedAt;
    secondSpaceObj.title = `${baseSpace!.title} (Succursale)`;
    if (typeof secondSpaceObj.slug === "string") {
      secondSpaceObj.slug = `${secondSpaceObj.slug}-bis`;
    }
    const [secondSpace] = await SpaceModel.create([secondSpaceObj]);
    secondSpaceSameLandlordId = secondSpace._id.toString();

    // Crea un secondo proprietario e un suo locale
    const landlord2Email = "altro.proprietario@trentoviva.it";
    const landlord2Res = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: landlord2Email,
        password: "Password123!",
        fullName: "Paolo Altro Locatore",
        role: UserRole.LANDLORD
      });
    expect(landlord2Res.status).toBe(201);
    const landlord2Doc = await UserModel.findOne({ email: landlord2Email }).exec();
    expect(landlord2Doc).not.toBeNull();

    const otherSpaceObj = baseSpace!.toObject() as unknown as Record<string, unknown>;
    delete otherSpaceObj._id;
    delete otherSpaceObj.createdAt;
    delete otherSpaceObj.updatedAt;
    otherSpaceObj.landlordId = landlord2Doc!._id;
    otherSpaceObj.title = "Spazio Altro Proprietario";
    if (typeof otherSpaceObj.slug === "string") {
      otherSpaceObj.slug = `${otherSpaceObj.slug}-altro`;
    }
    const [otherSpace] = await SpaceModel.create([otherSpaceObj]);
    spaceOtherLandlordId = otherSpace._id.toString();

    // Login del proprietario del locale base (password seedata o token diretto via reset/helper)
    const landlordLoginEmail = landlord1!.email;
    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: landlordLoginEmail, password: "Password123!" });
    if (loginRes.status === 200) {
      landlordToken = loginRes.body.accessToken;
    } else {
      landlordToken = "";
    }
  });

  afterAll(async () => {
    await stopInMemoryReplicaSet();
  });

  it("divide correttamente per anno solare UTC le prenotazioni a cavallo d'anno", () => {
    const split = computeDaysByCalendarYear(
      new Date("2027-12-29T00:00:00.000Z"),
      new Date("2028-01-05T00:00:00.000Z")
    );
    expect(split.get(2027)).toBe(3);
    expect(split.get(2028)).toBe(5);
    expect(split.size).toBe(2);

    const leap = computeDaysByCalendarYear(
      new Date("2028-02-28T00:00:00.000Z"),
      new Date("2028-03-01T00:00:00.000Z")
    );
    expect(leap.get(2028)).toBe(3);
  });

  it("segnala solo oltre 30 gg cumulativi con lo stesso proprietario e ignora altri proprietari", async () => {
    // 20 gg su locale 1 (totale 20 <= 30 -> nessun avviso)
    const b1 = await request(app)
      .post("/api/v1/bookings")
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({
        spaceId: baseSpaceId,
        startDate: `${futureYear}-03-01`,
        endDate: `${futureYear}-03-20`
      });
    expect(b1.status).toBe(201);
    expect(b1.body.annualThresholdWarning).toBeUndefined();

    // 10 gg su locale 2 dello stesso proprietario (totale 30 == soglia -> nessun avviso)
    const b2 = await request(app)
      .post("/api/v1/bookings")
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({
        spaceId: secondSpaceSameLandlordId,
        startDate: `${futureYear}-04-01`,
        endDate: `${futureYear}-04-10`
      });
    expect(b2.status).toBe(201);
    expect(b2.body.annualThresholdWarning).toBeUndefined();

    // 20 gg con proprietario diverso (totale per quella coppia = 20 -> nessun avviso)
    const otherOwnerBooking = await request(app)
      .post("/api/v1/bookings")
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({
        spaceId: spaceOtherLandlordId,
        startDate: `${futureYear}-05-01`,
        endDate: `${futureYear}-05-20`
      });
    expect(otherOwnerBooking.status).toBe(201);
    expect(otherOwnerBooking.body.annualThresholdWarning).toBeUndefined();

    // +1 gg su locale 2 dello stesso proprietario (totale 31 > 30 -> avviso!)
    const b3 = await request(app)
      .post("/api/v1/bookings")
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({
        spaceId: secondSpaceSameLandlordId,
        startDate: `${futureYear}-04-15`,
        endDate: `${futureYear}-04-15`
      });
    expect(b3.status).toBe(201);
    expect(b3.body.annualThresholdWarning).toEqual(
      expect.objectContaining({
        thresholdDays: ANNUAL_CUMULATIVE_DAYS_THRESHOLD,
        minRegistrationTaxEur: CONTRACT_REGISTRATION_MIN_TAX_EUR,
        exceededYears: [{ year: futureYear, cumulativeDays: 31 }]
      })
    );
    expect(b3.body.annualThresholdWarning.message).toContain("67,00");
    expect(b3.body.annualThresholdWarning.message).toContain("DPR 131/1986");

    // Avviso presente anche su GET /my, GET /:id e POST /:id/accept
    const myRes = await request(app)
      .get("/api/v1/bookings/my")
      .set("Authorization", `Bearer ${creatorToken}`);
    expect(myRes.status).toBe(200);
    const listedB3 = myRes.body.data.find((item: { id: string }) => item.id === b3.body.id);
    const listedOther = myRes.body.data.find(
      (item: { id: string }) => item.id === otherOwnerBooking.body.id
    );
    expect(listedB3.annualThresholdWarning.exceededYears).toEqual([
      { year: futureYear, cumulativeDays: 31 }
    ]);
    expect(listedOther.annualThresholdWarning).toBeUndefined();

    const acceptRes = await request(app)
      .post(`/api/v1/bookings/${b3.body.id}/accept`)
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({ accepted: true });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.booking.annualThresholdWarning.exceededYears).toEqual([
      { year: futureYear, cumulativeDays: 31 }
    ]);

    if (landlordToken) {
      const landlordRes = await request(app)
        .get("/api/v1/bookings/landlord")
        .set("Authorization", `Bearer ${landlordToken}`);
      expect(landlordRes.status).toBe(200);
      const itemForLandlord = landlordRes.body.data.find(
        (item: { id: string }) => item.id === b3.body.id
      );
      expect(itemForLandlord.annualThresholdWarning.exceededYears).toEqual([
        { year: futureYear, cumulativeDays: 31 }
      ]);
    }
  });

  it("valuta ogni anno solare separatamente e ignora le prenotazioni annullate", async () => {
    // Prenotazione da 25 gg annullata: non deve contare
    const cancelledRes = await request(app)
      .post("/api/v1/bookings")
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({
        spaceId: baseSpaceId,
        startDate: `${futureYear}-08-01`,
        endDate: `${futureYear}-08-25`
      });
    expect(cancelledRes.status).toBe(201);
    const cancelOp = await request(app)
      .post(`/api/v1/bookings/${cancelledRes.body.id}/cancel`)
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({ reason: "Test soglia" });
    expect(cancelOp.status).toBe(200);
    expect(cancelOp.body.annualThresholdWarning).toBeUndefined();

    // 20 gg nell'anno futureYear + 10 gg nell'anno futureYear+1
    await request(app)
      .post("/api/v1/bookings")
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({
        spaceId: baseSpaceId,
        startDate: `${futureYear}-06-01`,
        endDate: `${futureYear}-06-20`
      })
      .expect(201);

    await request(app)
      .post("/api/v1/bookings")
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({
        spaceId: baseSpaceId,
        startDate: `${futureYear + 1}-02-01`,
        endDate: `${futureYear + 1}-02-10`
      })
      .expect(201);

    // Prenotazione a cavallo: 10 gg in futureYear (tot 30) + 5 gg in futureYear+1 (tot 15) -> nessun avviso
    const crossRes = await request(app)
      .post("/api/v1/bookings")
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({
        spaceId: baseSpaceId,
        startDate: `${futureYear}-12-22`,
        endDate: `${futureYear + 1}-01-05`
      });
    expect(crossRes.status).toBe(201);
    expect(crossRes.body.annualThresholdWarning).toBeUndefined();

    // +1 gg in futureYear: porta solo futureYear a 31 gg (futureYear+1 resta a 15)
    await request(app)
      .post("/api/v1/bookings")
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({
        spaceId: secondSpaceSameLandlordId,
        startDate: `${futureYear}-07-01`,
        endDate: `${futureYear}-07-01`
      })
      .expect(201);

    const crossReloaded = await request(app)
      .get(`/api/v1/bookings/${crossRes.body.id}`)
      .set("Authorization", `Bearer ${creatorToken}`);
    expect(crossReloaded.status).toBe(200);
    expect(crossReloaded.body.annualThresholdWarning.exceededYears).toEqual([
      { year: futureYear, cumulativeDays: 31 }
    ]);

    const cancelledReloaded = await request(app)
      .get(`/api/v1/bookings/${cancelledRes.body.id}`)
      .set("Authorization", `Bearer ${creatorToken}`);
    expect(cancelledReloaded.status).toBe(200);
    expect(cancelledReloaded.body.annualThresholdWarning).toBeUndefined();
  });
});