import fs from "fs";
import path from "path";
import request from "supertest";
import { createApp } from "../src/app";
import { runDeterministicSeed } from "../src/scripts/seed";
import {
  clearInMemoryDatabase,
  startInMemoryReplicaSet,
  stopInMemoryReplicaSet
} from "./helpers/dbTestHelper";

describe("E2E Esplorazione Mappa & Cataloghi Trento Viva (Epica 1.3)", () => {
  const app = createApp();

  beforeAll(async () => {
    await startInMemoryReplicaSet();
  });

  beforeEach(async () => {
    await clearInMemoryDatabase();
    await runDeterministicSeed();
  });

  afterAll(async () => {
    await stopInMemoryReplicaSet();
  });

  it("Flusso Guest: carica mappa/eventi attivi oggi (< 250ms RNF-06) -> apre dettaglio evento -> nega accesso ai locali sfitti", async () => {
    // 1. Il Guest apre ExploreMapPage / ExploreListPage (GET /api/v1/events?todayOnly=true)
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

    // 2. Click sul pin -> MapPreviewCard -> navigazione verso EventDetailPage (/events/:id)
    const detailRes = await request(app).get(`/api/v1/events/${selectedPinEvent.id}`);
    expect(detailRes.status).toBe(200);
    expect(detailRes.body.id).toBe(selectedPinEvent.id);
    expect(detailRes.body.openingHours).toBe("10:00 - 19:30");
    expect(detailRes.body.creator.fullName).toBe("Chiara Zanella");
    expect(detailRes.body.space.title).toBe("Bottega Storica Via Belenzani");

    // 3. Il Guest tenta di accedere al catalogo locali sfitti -> 403 FORBIDDEN
    const guestSpacesRes = await request(app).get("/api/v1/spaces");
    expect(guestSpacesRes.status).toBe(403);
    expect(guestSpacesRes.body.code).toBe("FORBIDDEN");

    const guestSpaceDetailRes = await request(app).get(
      `/api/v1/spaces/${selectedPinEvent.spaceId}`
    );
    expect(guestSpaceDetailRes.status).toBe(403);
    expect(guestSpaceDetailRes.body.code).toBe("FORBIDDEN");
  });

  it("Flusso Creatore Demo Dev: esplora locali sfitti con filtri sincronizzati -> apre SpaceDetailPage con disponibilità", async () => {
    // 1. Il Creatore demo attiva il toggle dev e filtra per metratura e tariffa
    const spacesRes = await request(app)
      .get("/api/v1/spaces")
      .set("X-Dev-Role", "CREATOR")
      .query({ minArea: 40, maxPrice: 160, district: "Centro Storico" });

    expect(spacesRes.status).toBe(200);
    expect(spacesRes.body.data.length).toBeGreaterThanOrEqual(2);
    expect(spacesRes.headers["x-response-time-ms"]).toBeDefined();

    const chosenSpace = spacesRes.body.data[0];

    // 2. Click sul pin locale -> MapPreviewCard -> apertura SpaceDetailPage (/spaces/:id)
    const spaceDetailRes = await request(app)
      .get(`/api/v1/spaces/${chosenSpace.id}`)
      .set("X-Dev-Role", "CREATOR");

    expect(spaceDetailRes.status).toBe(200);
    expect(spaceDetailRes.body.id).toBe(chosenSpace.id);
    expect(Array.isArray(spaceDetailRes.body.media)).toBe(true);
    expect(Array.isArray(spaceDetailRes.body.bookedRanges)).toBe(true);
    expect(typeof spaceDetailRes.body.areaSqm).toBe("number");
    expect(typeof spaceDetailRes.body.dailyRateEur).toBe("number");
  });

  it("Sicurezza produzione & artefatti SPA compilati: nega demo dev in production e verifica bundle frontend/dist", async () => {
    const previousNodeEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = "production";
    try {
      const prodSpacesRes = await request(app)
        .get("/api/v1/spaces")
        .set("X-Dev-Role", "CREATOR");
      expect(prodSpacesRes.status).toBe(403);
      expect(prodSpacesRes.body.code).toBe("FORBIDDEN");
    } finally {
      process.env.NODE_ENV = previousNodeEnv;
    }

    const distIndexPath = path.resolve(__dirname, "../../frontend/dist/index.html");
    expect(fs.existsSync(distIndexPath)).toBe(true);
    const indexHtml = fs.readFileSync(distIndexPath, "utf8");
    expect(indexHtml).toContain("Trento Viva");
  });
});
