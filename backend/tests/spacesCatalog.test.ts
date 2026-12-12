import request from "supertest";
import { createApp } from "../src/app";
import { UserRole } from "../src/constants/roles";
import { SpaceStatus } from "../src/constants/statuses";
import { SpaceModel } from "../src/models";
import { runDeterministicSeed } from "../src/scripts/seed";
import {
  clearInMemoryDatabase,
  startInMemoryReplicaSet,
  stopInMemoryReplicaSet
} from "./helpers/dbTestHelper";

describe("Catalogo Locali Sfitti per Creatori — GET /api/v1/spaces (Epica 1.1)", () => {
  const app = createApp();
  let creatorToken = "";
  let citizenToken = "";

  beforeAll(async () => {
    await startInMemoryReplicaSet();
  });

  beforeEach(async () => {
    await clearInMemoryDatabase();
    await runDeterministicSeed();

    const creatorReg = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "creatore.catalogo@trentoviva.it",
        password: "Password123!",
        fullName: "Elena Creatrice",
        role: UserRole.CREATOR
      });
    expect(creatorReg.status).toBe(201);
    creatorToken = creatorReg.body.accessToken;

    const citizenReg = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "cittadino.catalogo@trentoviva.it",
        password: "Password123!",
        fullName: "Marco Cittadino",
        role: UserRole.CITIZEN
      });
    expect(citizenReg.status).toBe(201);
    citizenToken = citizenReg.body.accessToken;
  });

  afterAll(async () => {
    await stopInMemoryReplicaSet();
  });

  describe("Controllo accessi RBAC (D1 V1.6)", () => {
    it("nega l'accesso (403 FORBIDDEN) a un visitatore Guest non autenticato", async () => {
      const res = await request(app).get("/api/v1/spaces");

      expect(res.status).toBe(403);
      expect(res.body.code).toBe("FORBIDDEN");
    });

    it("nega l'accesso (403 FORBIDDEN) a un utente autenticato con ruolo diverso da CREATOR (es. CITIZEN)", async () => {
      const res = await request(app)
        .get("/api/v1/spaces")
        .set("Authorization", `Bearer ${citizenToken}`);

      expect(res.status).toBe(403);
      expect(res.body.code).toBe("FORBIDDEN");
    });

    it("ignora eventuali header legacy X-Dev-Role se privo di token JWT CREATOR", async () => {
      const res = await request(app)
        .get("/api/v1/spaces")
        .set("X-Dev-Role", "CREATOR");

      expect(res.status).toBe(403);
      expect(res.body.code).toBe("FORBIDDEN");
    });
  });

  describe("Ricerca e filtri locali validati (status === FREE)", () => {
    it("restituisce solo i locali in stato FREE escludendo PENDING_VALIDATION, SUSPENDED e REJECTED", async () => {
      const res = await request(app)
        .get("/api/v1/spaces")
        .set("Authorization", `Bearer ${creatorToken}`);

      expect(res.status).toBe(200);
      expect(Array.isArray(res.body.data)).toBe(true);
      expect(res.body.data).toHaveLength(2);
      expect(res.body.meta.totalItems).toBe(2);
      expect(
        res.body.data.every((space: { status: string }) => space.status === SpaceStatus.FREE)
      ).toBe(true);
    });

    it("filtra per metratura (minArea, maxArea), tariffa massima (maxPrice) e categoria", async () => {
      const res = await request(app)
        .get("/api/v1/spaces")
        .set("Authorization", `Bearer ${creatorToken}`)
        .query({
          minArea: 50,
          maxArea: 60,
          maxPrice: 100,
          category: "RETAIL"
        });

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].title).toBe("Bottega Storica Via Belenzani");
      expect(res.body.data[0].areaSqm).toBe(52);
      expect(res.body.data[0].dailyRateEur).toBe(95);
    });

    it("esclude i locali che hanno prenotazioni confermate sovrapposte all'intervallo richiesto", async () => {
      const today = new Date();
      const tomorrow = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 1));
      const inThreeDays = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 3));

      const startDate = tomorrow.toISOString().slice(0, 10);
      const endDate = inThreeDays.toISOString().slice(0, 10);

      const res = await request(app)
        .get("/api/v1/spaces")
        .set("Authorization", `Bearer ${creatorToken}`)
        .query({ startDate, endDate });

      expect(res.status).toBe(200);
      expect(res.body.data).toHaveLength(1);
      expect(res.body.data[0].title).toBe("Spazio Espositivo Via Manci");
    });

    it("restituisce lista vuota 200 OK quando nessun locale soddisfa i filtri", async () => {
      const res = await request(app)
        .get("/api/v1/spaces")
        .set("Authorization", `Bearer ${creatorToken}`)
        .query({ minArea: 5000 });

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
      expect(res.body.meta.totalItems).toBe(0);
      expect(res.body.meta.totalPages).toBe(0);
    });

    it("restituisce 400 VALIDATION_ERROR per intervalli di filtro non validi (minArea > maxArea o startDate > endDate)", async () => {
      const resArea = await request(app)
        .get("/api/v1/spaces")
        .set("Authorization", `Bearer ${creatorToken}`)
        .query({ minArea: 120, maxArea: 40 });

      expect(resArea.status).toBe(400);
      expect(resArea.body.code).toBe("VALIDATION_ERROR");

      const resDate = await request(app)
        .get("/api/v1/spaces")
        .set("Authorization", `Bearer ${creatorToken}`)
        .query({ startDate: "2026-12-20", endDate: "2026-12-10" });

      expect(resDate.status).toBe(400);
      expect(resDate.body.code).toBe("VALIDATION_ERROR");

      const resPrice = await request(app)
        .get("/api/v1/spaces")
        .set("Authorization", `Bearer ${creatorToken}`)
        .query({ minPrice: 200, maxPrice: 50 });

      expect(resPrice.status).toBe(400);
      expect(resPrice.body.code).toBe("VALIDATION_ERROR");

      const resLimit = await request(app)
        .get("/api/v1/spaces")
        .set("Authorization", `Bearer ${creatorToken}`)
        .query({ limit: 500, page: 0 });

      expect(resLimit.status).toBe(400);
      expect(resLimit.body.code).toBe("VALIDATION_ERROR");
    });

    it("restituisce lista vuota 200 OK quando la categoria o il quartiere non hanno corrispondenze", async () => {
      const res = await request(app)
        .get("/api/v1/spaces")
        .set("Authorization", `Bearer ${creatorToken}`)
        .query({ category: "CATEGORIA_INESISTENTE", district: "Quartiere Fantasma" });

      expect(res.status).toBe(200);
      expect(res.body.data).toEqual([]);
      expect(res.body.meta).toEqual({
        page: 1,
        limit: 20,
        totalItems: 0,
        totalPages: 0
      });
    });
  });

  describe("Dettaglio singolo locale — GET /api/v1/spaces/:id", () => {
    it("restituisce il dettaglio completo con media e bookedRanges per un locale FREE", async () => {
      const belenzaniId = "661000000000000000000001";
      const res = await request(app)
        .get(`/api/v1/spaces/${belenzaniId}`)
        .set("Authorization", `Bearer ${creatorToken}`);

      expect(res.status).toBe(200);
      expect(res.body.id).toBe(belenzaniId);
      expect(res.body.title).toBe("Bottega Storica Via Belenzani");
      expect(Array.isArray(res.body.media)).toBe(true);
      expect(Array.isArray(res.body.bookedRanges)).toBe(true);
      expect(res.body.bookedRanges.length).toBeGreaterThanOrEqual(1);
    });

    it("restituisce 404 SPACE_NOT_FOUND per un locale ancora in stato PENDING_VALIDATION", async () => {
      const pendingSpace = await SpaceModel.findOne({ status: SpaceStatus.PENDING_VALIDATION });
      expect(pendingSpace).not.toBeNull();

      const res = await request(app)
        .get(`/api/v1/spaces/${pendingSpace!._id.toString()}`)
        .set("Authorization", `Bearer ${creatorToken}`);

      expect(res.status).toBe(404);
      expect(res.body.code).toBe("SPACE_NOT_FOUND");
    });

    it("restituisce 400 VALIDATION_ERROR se l'id non è un ObjectId valido", async () => {
      const res = await request(app)
        .get("/api/v1/spaces/not-a-valid-object-id")
        .set("Authorization", `Bearer ${creatorToken}`);

      expect(res.status).toBe(400);
      expect(res.body.code).toBe("VALIDATION_ERROR");
    });

    it("restituisce 404 SPACE_NOT_FOUND per un ObjectId valido ma inesistente", async () => {
      const res = await request(app)
        .get("/api/v1/spaces/661000000000000000009999")
        .set("Authorization", `Bearer ${creatorToken}`);

      expect(res.status).toBe(404);
      expect(res.body.code).toBe("SPACE_NOT_FOUND");
    });
  });
});
