import request from "supertest";
import { createApp } from "../src/app";
import { UserRole } from "../src/constants/roles";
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

describe("TODO 11 — Verbale di consegna e riconsegna (check-in / check-out) PDF", () => {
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
        email: "creatore.verbale@trentoviva.it",
        password: "Password123!",
        fullName: "Sara Verbali",
        organizationName: "Bottega Temporanea S.r.l.",
        role: UserRole.CREATOR
      });
    expect(creatorRes.status).toBe(201);
    creatorToken = creatorRes.body.accessToken;

    const outsiderRes = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "estraneo.verbale@trentoviva.it",
        password: "Password123!",
        fullName: "Luca Estraneo",
        role: UserRole.CREATOR
      });
    expect(outsiderRes.status).toBe(201);
    outsiderToken = outsiderRes.body.accessToken;
  });

  afterAll(async () => {
    await stopInMemoryReplicaSet();
  });

  it("genera il PDF del verbale solo per le parti autorizzate e blocca utenti estranei (403)", async () => {
    const createRes = await request(app)
      .post("/api/v1/bookings")
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({
        spaceId: manciSpaceId,
        startDate: formatUtcOffsetDays(10),
        endDate: formatUtcOffsetDays(12)
      });
    expect(createRes.status).toBe(201);
    const bookingId = createRes.body.id as string;

    const forbiddenRes = await request(app)
      .get(`/api/v1/bookings/${bookingId}/handover-report.pdf`)
      .set("Authorization", `Bearer ${outsiderToken}`);
    expect(forbiddenRes.status).toBe(403);

    const pdfRes = await request(app)
      .get(`/api/v1/bookings/${bookingId}/handover-report.pdf`)
      .set("Authorization", `Bearer ${creatorToken}`)
      .buffer(true)
      .parse((res, callback) => {
        const chunks: Buffer[] = [];
        res.on("data", (chunk: Buffer) => chunks.push(chunk));
        res.on("end", () => callback(null, Buffer.concat(chunks)));
      });

    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers["content-type"]).toContain("application/pdf");
    expect(pdfRes.headers["content-disposition"]).toContain("TV-VRB-");
    expect((pdfRes.body as Buffer).toString("utf8")).toContain("%PDF-1.4");
  });
});