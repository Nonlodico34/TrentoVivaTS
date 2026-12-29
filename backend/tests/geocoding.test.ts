import request from "supertest";
import { createApp } from "../src/app";
import { UserRole } from "../src/constants/roles";
import { SpaceModel } from "../src/models";
import { GeocodingService } from "../src/services/geocoding.service";
import { runDeterministicSeed } from "../src/scripts/seed";
import {
  clearInMemoryDatabase,
  startInMemoryReplicaSet,
  stopInMemoryReplicaSet
} from "./helpers/dbTestHelper";

describe("GeocodingService (Nominatim unit tests)", () => {
  it("risolve un indirizzo di Trento, applica User-Agent/parametri OSM e mette in cache il risultato", async () => {
    const fetchMock = jest.fn(async (input: string | URL | Request, init?: RequestInit) => {
      const url = String(input);
      expect(url).toContain("countrycodes=it");
      expect(url).toContain("bounded=1");
      expect(url).toContain("Trento");
      expect((init?.headers as Record<string, string>)["User-Agent"]).toBe("TrentoVivaTest/1.0");
      return new Response(
        JSON.stringify([
          {
            lat: "46.068012",
            lon: "11.121345",
            display_name: "Via Rodolfo Belenzani, Centro Storico, Trento, Italia",
            address: {
              road: "Via Rodolfo Belenzani",
              house_number: "18",
              postcode: "38122",
              city: "Trento"
            }
          }
        ]),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    const service = new GeocodingService({
      baseUrl: "https://nominatim.test",
      userAgent: "TrentoVivaTest/1.0",
      fetchFn: fetchMock as unknown as typeof fetch,
      minIntervalMs: 0
    });

    const first = await service.geocodeAddress("Via Rodolfo Belenzani 18", "Centro Storico");
    const second = await service.geocodeAddress("  via rodolfo   belenzani 18 ", "Centro Storico");

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(first.location).toEqual({
      type: "Point",
      coordinates: [11.121345, 46.068012]
    });
    expect(first.resolvedAddress).toBe("Via Rodolfo Belenzani 18, 38122 Trento");
    expect(first.source).toBe("NOMINATIM");
    expect(second.location.coordinates).toEqual(first.location.coordinates);
  });

  it("rispetta l'intervallo minimo tra richieste distinte (rate limit)", async () => {
    const timestamps: number[] = [];
    const fetchMock = jest.fn(async () => {
      timestamps.push(Date.now());
      return new Response(
        JSON.stringify([
          {
            lat: "46.0679",
            lon: "11.1211",
            display_name: "Trento, Italia"
          }
        ]),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    const service = new GeocodingService({
      fetchFn: fetchMock as unknown as typeof fetch,
      minIntervalMs: 80
    });

    await Promise.all([
      service.geocodeAddress("Via Calepina 10, Trento"),
      service.geocodeAddress("Via Manci 20, Trento")
    ]);

    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(timestamps[1] - timestamps[0]).toBeGreaterThanOrEqual(65);
  });

  it("restituisce 400 se l'indirizzo non è trovato o è fuori da Trento", async () => {
    const emptyMock = jest.fn(async () => new Response(JSON.stringify([]), { status: 200 }));
    const emptySvc = new GeocodingService({
      fetchFn: emptyMock as unknown as typeof fetch,
      minIntervalMs: 0
    });
    await expect(emptySvc.geocodeAddress("Via Inesistente 999, Trento")).rejects.toMatchObject({
      statusCode: 400
    });

    const outsideMock = jest.fn(
      async () =>
        new Response(
          JSON.stringify([
            { lat: "45.4642", lon: "9.1900", display_name: "Milano, Italia" }
          ]),
          { status: 200 }
        )
    );
    const outsideSvc = new GeocodingService({
      fetchFn: outsideMock as unknown as typeof fetch,
      minIntervalMs: 0
    });
    await expect(outsideSvc.geocodeAddress("Piazza Duomo 1, Milano")).rejects.toMatchObject({
      statusCode: 400
    });
  });

  it("restituisce 503 se il provider esterno fallisce", async () => {
    const failingMock = jest.fn(async () => new Response("error", { status: 503 }));
    const service = new GeocodingService({
      fetchFn: failingMock as unknown as typeof fetch,
      minIntervalMs: 0
    });

    await expect(service.geocodeAddress("Via Belenzani 1, Trento")).rejects.toMatchObject({
      statusCode: 503
    });
  });
});

describe("Geocodifica automatica nelle API Landlord Spaces (integrazione)", () => {
  const app = createApp();

  async function registerLandlord(): Promise<string> {
    const res = await request(app).post("/api/v1/auth/register").send({
      email: "geo.landlord@trentoviva.it",
      password: "PasswordSicura2026!",
      fullName: "Elena Roat",
      role: UserRole.LANDLORD,
      phone: "+39 0461 112233",
      vatOrTaxCode: "02655440229"
    });
    expect(res.status).toBe(201);
    return res.body.accessToken as string;
  }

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

  it("protegge POST /api/v1/landlord/spaces/geocode e restituisce coordinate GeoJSON valide su Trento", async () => {
    await request(app)
      .post("/api/v1/landlord/spaces/geocode")
      .send({ address: "Via Belenzani 18, Trento" })
      .expect(401);

    const token = await registerLandlord();
    await request(app)
      .post("/api/v1/landlord/spaces/geocode")
      .set("Authorization", `Bearer ${token}`)
      .send({ address: "Via" })
      .expect(400);

    const res = await request(app)
      .post("/api/v1/landlord/spaces/geocode")
      .set("Authorization", `Bearer ${token}`)
      .send({ address: "Via Belenzani 18, 38122 Trento TN", district: "Centro Storico" })
      .expect(200);

    expect(res.body.location.type).toBe("Point");
    expect(res.body.location.coordinates).toHaveLength(2);
    const [lon, lat] = res.body.location.coordinates as [number, number];
    expect(lon).toBeGreaterThan(11.0);
    expect(lon).toBeLessThan(11.3);
    expect(lat).toBeGreaterThan(45.95);
    expect(lat).toBeLessThan(46.2);
    expect(typeof res.body.displayName).toBe("string");
  });

  it("crea un locale senza passare location, salva coordinate calcolate e le ricalcola solo quando cambia l'indirizzo", async () => {
    const token = await registerLandlord();

    const createRes = await request(app)
      .post("/api/v1/landlord/spaces")
      .set("Authorization", `Bearer ${token}`)
      .send({
        title: "Negozio Solo Indirizzo Belenzani",
        description: "Locale creato fornendo unicamente l'indirizzo civico senza latitudine né longitudine.",
        category: "Negozio / Retail",
        address: "Via Rodolfo Belenzani 18, 38122 Trento TN",
        district: "Centro Storico",
        areaSqm: 60,
        dailyRateEur: 110,
        amenities: ["Wi-Fi Fibra"]
      })
      .expect(201);

    const spaceId = createRes.body.id as string;
    const initialCoords = createRes.body.location.coordinates as [number, number];
    expect(initialCoords).toHaveLength(2);

    const stored = await SpaceModel.findById(spaceId).lean();
    expect(stored?.location.coordinates).toEqual(initialCoords);

    // Modifica solo titolo -> le coordinate devono restare invariate
    const titleOnlyRes = await request(app)
      .patch(`/api/v1/landlord/spaces/${spaceId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "Negozio Solo Indirizzo Aggiornato" })
      .expect(200);
    expect(titleOnlyRes.body.location.coordinates).toEqual(initialCoords);

    // Modifica indirizzo -> le coordinate vengono ricalcolate automaticamente
    const addressChangedRes = await request(app)
      .patch(`/api/v1/landlord/spaces/${spaceId}`)
      .set("Authorization", `Bearer ${token}`)
      .send({
        address: "Via San Martino 45, 38122 Trento TN",
        district: "San Martino"
      })
      .expect(200);
    const updatedCoords = addressChangedRes.body.location.coordinates as [number, number];
    expect(updatedCoords).toHaveLength(2);
    expect(updatedCoords).not.toEqual(initialCoords);
  });
});