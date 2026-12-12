import fs from "fs";
import path from "path";
import request from "supertest";
import { createApp } from "../src/app";
import { UserRole } from "../src/constants/roles";
import { runDeterministicSeed } from "../src/scripts/seed";
import {
  clearInMemoryDatabase,
  startInMemoryReplicaSet,
  stopInMemoryReplicaSet
} from "./helpers/dbTestHelper";

describe("E2E Esplorazione Mappa & Cataloghi Trento Viva (Epica 1.3)", () => {
  const app = createApp();
  let creatorToken = "";

  beforeAll(async () => {
    await startInMemoryReplicaSet();
  });

  beforeEach(async () => {
    await clearInMemoryDatabase();
    await runDeterministicSeed();

    const creatorReg = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "creatore.explore@trentoviva.it",
        password: "Password123!",
        fullName: "Elena Creatrice",
        role: UserRole.CREATOR
      });
    expect(creatorReg.status).toBe(201);
    creatorToken = creatorReg.body.accessToken;
  });

  afterAll(async () => {
    await stopInMemoryReplicaSet();
  });

  it("Flusso Guest: carica mappa/eventi attivi oggi (< 250ms RNF-06) -> apre dettaglio evento -> nega accesso ai locali sfitti", async () => {
    const eventsRes = await request(app)
      .get("/api/v1/events")
      .query({ todayOnly: "true", limit: 50 });

    expect(eventsRes.status).toBe(200);
    expect(eventsRes.body.data).toHaveLength(1);

    const serverLatencyHeader = eventsRes.headers["x-response-time-ms"];
    expect(serverLatencyHeader).toBeDefined();
    expect(Number(serverLatencyHeader)).toBeLessThan(250);

    const selectedPinEvent = eventsRes.body.data[0];
    expect(selectedPinEvent.location.type).toBe("Point");
    expect(selectedPinEvent.location.coordinates).toHaveLength(2);
    expect(selectedPinEvent.isActiveToday).toBe(true);

    const detailRes = await request(app).get(`/api/v1/events/${selectedPinEvent.id}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.id).toBe(selectedPinEvent.id);
    expect(detailRes.body.openingHours).toBe("10:00 - 19:30");
    expect(detailRes.body.creator.fullName).toBe("Chiara Zanella");
    expect(detailRes.body.space.title).toBe("Bottega Storica Via Belenzani");

    const guestSpacesRes = await request(app).get("/api/v1/spaces");
    expect(guestSpacesRes.status).toBe(403);
    expect(guestSpacesRes.body.code).toBe("FORBIDDEN");

    const guestSpaceDetailRes = await request(app).get(
      `/api/v1/spaces/${selectedPinEvent.spaceId}`
    );
    expect(guestSpaceDetailRes.status).toBe(403);
    expect(guestSpaceDetailRes.body.code).toBe("FORBIDDEN");
  });

  it("Flusso Creatore JWT: esplora locali sfitti con filtri sincronizzati -> apre SpaceDetailPage con disponibilità", async () => {
    const spacesRes = await request(app)
      .get("/api/v1/spaces")
      .set("Authorization", `Bearer ${creatorToken}`)
      .query({ minArea: 40, maxPrice: 160, district: "Centro Storico" });

    expect(spacesRes.status).toBe(200);
    expect(spacesRes.body.data.length).toBeGreaterThanOrEqual(2);
    expect(spacesRes.headers["x-response-time-ms"]).toBeDefined();

    const chosenSpace = spacesRes.body.data[0];

    const spaceDetailRes = await request(app)
      .get(`/api/v1/spaces/${chosenSpace.id}`)
      .set("Authorization", `Bearer ${creatorToken}`);

    expect(spaceDetailRes.status).toBe(200);
    expect(spaceDetailRes.body.id).toBe(chosenSpace.id);
    expect(Array.isArray(spaceDetailRes.body.media)).toBe(true);
    expect(Array.isArray(spaceDetailRes.body.bookedRanges)).toBe(true);
    expect(typeof spaceDetailRes.body.areaSqm).toBe("number");
    expect(typeof spaceDetailRes.body.dailyRateEur).toBe("number");
  });

  it("Sicurezza & artefatti SPA compilati: nega header simulato X-Dev-Role senza JWT e verifica bundle frontend/dist", async () => {
    const legacyHeaderRes = await request(app)
      .get("/api/v1/spaces")
      .set("X-Dev-Role", "CREATOR");
    expect(legacyHeaderRes.status).toBe(403);
    expect(legacyHeaderRes.body.code).toBe("FORBIDDEN");

    const distIndexPath = path.resolve(__dirname, "../../frontend/dist/index.html");
    expect(fs.existsSync(distIndexPath)).toBe(true);
    const indexHtml = fs.readFileSync(distIndexPath, "utf8");
    expect(indexHtml).toContain("Trento Viva");
  });
});
