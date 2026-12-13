import request from "supertest";
import { createApp } from "../src/app";
import { UserRole } from "../src/constants/roles";
import { BookingStatus } from "../src/constants/statuses";
import { BookingModel } from "../src/models";
import { runDeterministicSeed } from "../src/scripts/seed";
import { clearInMemoryDatabase, startInMemoryReplicaSet, stopInMemoryReplicaSet } from "./helpers/dbTestHelper";

function dayOffset(days: number): string {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + days)).toISOString().slice(0, 10);
}

describe("Epica 5.1 — Pubblicazione & Aggiornamento Scheda Pop-Up Store", () => {
  const app = createApp();
  const manciSpaceId = "661000000000000000000002";
  let ownerToken = "";
  let otherToken = "";

  beforeAll(async () => { await startInMemoryReplicaSet(); });
  beforeEach(async () => {
    await clearInMemoryDatabase();
    await runDeterministicSeed();
    const r1 = await request(app).post("/api/v1/auth/register").send({ email: "pop.owner@trentoviva.it", password: "Password123!", fullName: "Giulia PopUp", role: UserRole.CREATOR });
    ownerToken = r1.body.accessToken;
    const r2 = await request(app).post("/api/v1/auth/register").send({ email: "pop.other@trentoviva.it", password: "Password123!", fullName: "Marco Altro", role: UserRole.CREATOR });
    otherToken = r2.body.accessToken;
  });
  afterAll(async () => { await stopInMemoryReplicaSet(); });

  it("blocca pubblicazione prima della conferma o per altro utente, pubblica con date vincolate e consente PATCH al titolare", async () => {
    const startDate = dayOffset(5);
    const endDate = dayOffset(8);
    const bRes = await request(app).post("/api/v1/bookings").set("Authorization", `Bearer ${ownerToken}`).send({ spaceId: manciSpaceId, startDate, endDate });
    const bookingId = bRes.body.id;

    const preRes = await request(app).post(`/api/v1/bookings/${bookingId}/popup`).set("Authorization", `Bearer ${ownerToken}`).send({ title: "Temporary Art", description: "Esposizione in centro", category: "Arte", openingHours: "10:00 - 19:00" });
    expect(preRes.status).toBe(409);

    await request(app).post(`/api/v1/bookings/${bookingId}/accept`).set("Authorization", `Bearer ${ownerToken}`).send({ accepted: true });
    await request(app).post("/api/v1/payments/checkout").set("Authorization", `Bearer ${ownerToken}`).send({ bookingId, simulatedOutcome: "PAID" });

    const forbRes = await request(app).post(`/api/v1/bookings/${bookingId}/popup`).set("Authorization", `Bearer ${otherToken}`).send({ title: "Altro", description: "Non autorizzato", category: "Moda", openingHours: "10:00 - 18:00" });
    expect(forbRes.status).toBe(403);

    const pubRes = await request(app).post(`/api/v1/bookings/${bookingId}/popup`).set("Authorization", `Bearer ${ownerToken}`).send({ title: "Temporary Art", description: "Esposizione in centro", category: "Arte", openingHours: "10:00 - 19:00", startDate: dayOffset(1), endDate: dayOffset(29) });
    expect(pubRes.status).toBe(201);
    expect(pubRes.body.startDate).toBe(startDate);
    expect(pubRes.body.endDate).toBe(endDate);

    const dupRes = await request(app).post(`/api/v1/bookings/${bookingId}/popup`).set("Authorization", `Bearer ${ownerToken}`).send({ title: "PopUp Duplicato", description: "Descrizione valida per secondo tentativo", category: "Arte", openingHours: "10:00 - 19:00" });
    expect(dupRes.status).toBe(409);

    await BookingModel.findByIdAndUpdate(bookingId, { status: BookingStatus.ACTIVE }).exec();
    const patchOk = await request(app).patch(`/api/v1/bookings/${bookingId}/popup`).set("Authorization", `Bearer ${ownerToken}`).send({ description: "Descrizione aggiornata", openingHours: "10:30 - 20:30" });
    expect(patchOk.status).toBe(200);
    expect(patchOk.body.openingHours).toBe("10:30 - 20:30");
  });
});
