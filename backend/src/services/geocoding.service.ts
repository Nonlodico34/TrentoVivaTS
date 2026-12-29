import crypto from "node:crypto";
import { env } from "../config/env";
import { ApiError } from "../errors/ApiError";
import { ErrorCode } from "../errors/errorCodes";

export interface GeocodedLocation {
  location: {
    type: "Point";
    coordinates: [number, number]; // [longitude, latitude]
  };
  displayName: string;
  resolvedAddress: string;
  source: "NOMINATIM" | "FALLBACK_TEST";
}

export interface GeocodingServiceOptions {
  baseUrl?: string;
  userAgent?: string;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  minIntervalMs?: number;
  cacheTtlMs?: number;
  useTestFallback?: boolean;
}

interface NominatimAddress {
  road?: string;
  pedestrian?: string;
  square?: string;
  house_number?: string;
  postcode?: string;
  city?: string;
  town?: string;
  village?: string;
  suburb?: string;
}

interface NominatimSearchResult {
  lat: string;
  lon: string;
  display_name?: string;
  address?: NominatimAddress;
}

interface CacheEntry {
  value: GeocodedLocation;
  expiresAt: number;
}

// Bounding box area urbana e frazioni del Comune di Trento (left, top, right, bottom)
const TRENTO_VIEWBOX = {
  west: 11.02,
  north: 46.15,
  east: 11.22,
  south: 45.98
};

// Margine di sicurezza per respingere risultati finiti fuori dal territorio di Trento
const TRENTO_STRICT_BOUNDS = {
  minLon: 10.9,
  maxLon: 11.35,
  minLat: 45.9,
  maxLat: 46.25
};

const MAX_CACHE_ENTRIES = 500;

const KNOWN_TEST_ADDRESS_COORDS: Array<{ keyword: string; coords: [number, number] }> = [
  { keyword: "belenzani", coords: [11.1213, 46.068] },
  { keyword: "oss mazzurana", coords: [11.1219, 46.0684] },
  { keyword: "oriola", coords: [11.1225, 46.0675] },
  { keyword: "duomo", coords: [11.1211, 46.0679] },
  { keyword: "calepina", coords: [11.1235, 46.0668] },
  { keyword: "manci", coords: [11.1228, 46.0702] },
  { keyword: "garibaldi", coords: [11.1222, 46.0645] },
  { keyword: "grazioli", coords: [11.1246, 46.0658] },
  { keyword: "san martino", coords: [11.1235, 46.0734] },
  { keyword: "piedicastello", coords: [11.1142, 46.0627] },
  { keyword: "cristo re", coords: [11.1135, 46.0715] },
  { keyword: "bolghera", coords: [11.1304, 46.0598] },
  { keyword: "solteri", coords: [11.1168, 46.0772] }
];

export function normalizeAddressKey(address: string, district?: string): string {
  const cleanAddr = address.trim().replace(/\s+/g, " ").toLowerCase();
  const cleanDistrict = (district ?? "").trim().replace(/\s+/g, " ").toLowerCase();
  return cleanDistrict ? `${cleanAddr}|${cleanDistrict}` : cleanAddr;
}

function buildSearchQuery(address: string): string {
  const trimmed = address.trim().replace(/\s+/g, " ");
  if (/\btrento\b/i.test(trimmed)) {
    return trimmed;
  }
  return `${trimmed}, Trento, Italia`;
}

function buildResolvedAddress(fallbackInput: string, item: NominatimSearchResult): string {
  const addr = item.address;
  if (!addr) {
    return item.display_name?.trim() || fallbackInput;
  }
  const street = addr.road || addr.pedestrian || addr.square;
  const streetLine = street
    ? `${street}${addr.house_number ? ` ${addr.house_number}` : ""}`
    : "";
  const city = addr.city || addr.town || addr.village || "Trento";
  const locality = [addr.postcode, city].filter(Boolean).join(" ");
  const parts = [streetLine, locality].filter(Boolean);
  return parts.length > 0 ? parts.join(", ") : item.display_name?.trim() || fallbackInput;
}

function isWithinTrentoBounds(lon: number, lat: number): boolean {
  return (
    lon >= TRENTO_STRICT_BOUNDS.minLon &&
    lon <= TRENTO_STRICT_BOUNDS.maxLon &&
    lat >= TRENTO_STRICT_BOUNDS.minLat &&
    lat <= TRENTO_STRICT_BOUNDS.maxLat
  );
}

function buildDeterministicTestResult(address: string, district?: string): GeocodedLocation {
  const normalized = `${address} ${district ?? ""}`.trim().replace(/\s+/g, " ").toLowerCase();
  const matched = KNOWN_TEST_ADDRESS_COORDS.find((entry) => normalized.includes(entry.keyword));

  let lon: number;
  let lat: number;
  if (matched) {
    const hash = crypto.createHash("sha256").update(address.trim().toLowerCase()).digest();
    // Piccola variazione deterministica basata sul civico/stringa completa così cambi di indirizzo variano le coordinate
    const dLon = ((hash[0] ?? 128) - 128) * 0.00001;
    const dLat = ((hash[1] ?? 128) - 128) * 0.00001;
    lon = Number((matched.coords[0] + dLon).toFixed(6));
    lat = Number((matched.coords[1] + dLat).toFixed(6));
  } else {
    const hash = crypto.createHash("sha256").update(normalized).digest();
    const lonOffset = ((hash[0] ?? 0) / 255) * 0.015;
    const latOffset = ((hash[1] ?? 0) / 255) * 0.015;
    lon = Number((11.1135 + lonOffset).toFixed(6));
    lat = Number((46.0605 + latOffset).toFixed(6));
  }

  const cleanAddress = address.trim().replace(/\s+/g, " ");
  const hasTrento = /\btrento\b/i.test(cleanAddress);
  const displayName = hasTrento ? cleanAddress : `${cleanAddress}, Trento TN, Italia`;

  return {
    location: {
      type: "Point",
      coordinates: [lon, lat]
    },
    displayName,
    resolvedAddress: cleanAddress,
    source: "FALLBACK_TEST"
  };
}

export class GeocodingService {
  private readonly baseUrl: string;
  private readonly userAgent: string;
  private readonly fetchFn: typeof fetch;
  private readonly timeoutMs: number;
  private readonly minIntervalMs: number;
  private readonly cacheTtlMs: number;
  private readonly useTestFallback: boolean;
  private readonly cache = new Map<string, CacheEntry>();
  private rateLimitQueue: Promise<void> = Promise.resolve();
  private lastRequestAt = 0;

  constructor(options: GeocodingServiceOptions = {}) {
    this.baseUrl = (options.baseUrl ?? env.geocodingBaseUrl).replace(/\/+$/, "");
    this.userAgent = options.userAgent ?? env.geocodingUserAgent;
    this.fetchFn = options.fetchFn ?? globalThis.fetch;
    this.timeoutMs = options.timeoutMs ?? 6000;
    this.minIntervalMs = options.minIntervalMs ?? 1100;
    this.cacheTtlMs = options.cacheTtlMs ?? 24 * 60 * 60 * 1000;
    this.useTestFallback =
      options.useTestFallback ?? (!options.fetchFn && process.env.NODE_ENV === "test");
  }

  async geocodeAddress(address: string, district?: string): Promise<GeocodedLocation> {
    const cleanAddress = address.trim().replace(/\s+/g, " ");
    if (cleanAddress.length < 5) {
      throw ApiError.badRequest("Inserisci un indirizzo completo di almeno 5 caratteri.", [
        { field: "address", message: "Indirizzo non valido o troppo breve" }
      ]);
    }

    const cacheKey = normalizeAddressKey(cleanAddress, district);
    const cached = this.getFromCache(cacheKey);
    if (cached) {
      return cached;
    }

    if (this.useTestFallback) {
      const testResult = buildDeterministicTestResult(cleanAddress, district);
      this.setInCache(cacheKey, testResult);
      return testResult;
    }

    const query = buildSearchQuery(cleanAddress);
    const result = await this.enqueueRateLimited(() => this.fetchFromNominatim(cleanAddress, query));
    this.setInCache(cacheKey, result);
    return result;
  }

  clearCache(): void {
    this.cache.clear();
  }

  private getFromCache(key: string): GeocodedLocation | null {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.cache.delete(key);
      return null;
    }
    return entry.value;
  }

  private setInCache(key: string, value: GeocodedLocation): void {
    if (this.cache.size >= MAX_CACHE_ENTRIES) {
      const oldestKey = this.cache.keys().next().value;
      if (oldestKey !== undefined) {
        this.cache.delete(oldestKey);
      }
    }
    this.cache.set(key, {
      value,
      expiresAt: Date.now() + this.cacheTtlMs
    });
  }

  private enqueueRateLimited<T>(task: () => Promise<T>): Promise<T> {
    const run = async (): Promise<T> => {
      if (this.minIntervalMs > 0) {
        const elapsed = Date.now() - this.lastRequestAt;
        const waitMs = this.minIntervalMs - elapsed;
        if (waitMs > 0) {
          await new Promise<void>((resolve) => setTimeout(resolve, waitMs));
        }
      }
      this.lastRequestAt = Date.now();
      return task();
    };

    const next = this.rateLimitQueue.then(run, run);
    this.rateLimitQueue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  private async fetchFromNominatim(
    originalAddress: string,
    query: string
  ): Promise<GeocodedLocation> {
    const params = new URLSearchParams({
      q: query,
      format: "jsonv2",
      limit: "1",
      addressdetails: "1",
      countrycodes: "it",
      viewbox: `${TRENTO_VIEWBOX.west},${TRENTO_VIEWBOX.north},${TRENTO_VIEWBOX.east},${TRENTO_VIEWBOX.south}`,
      bounded: "1",
      "accept-language": "it"
    });

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeoutMs);

    let response: Response;
    try {
      response = await this.fetchFn(`${this.baseUrl}/search?${params.toString()}`, {
        method: "GET",
        headers: {
          Accept: "application/json",
          "User-Agent": this.userAgent
        },
        signal: controller.signal
      });
    } catch {
      throw new ApiError(
        503,
        ErrorCode.INTERNAL_SERVER_ERROR,
        "Servizio di geolocalizzazione temporaneamente non disponibile. Riprova tra qualche istante.",
        [{ field: "address", message: "Impossibile contattare il servizio di geocodifica" }]
      );
    } finally {
      clearTimeout(timer);
    }

    if (!response.ok) {
      throw new ApiError(
        503,
        ErrorCode.INTERNAL_SERVER_ERROR,
        "Servizio di geolocalizzazione temporaneamente non disponibile. Riprova tra qualche istante.",
        [{ field: "address", message: `Risposta non valida dal provider (${response.status})` }]
      );
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new ApiError(
        503,
        ErrorCode.INTERNAL_SERVER_ERROR,
        "Servizio di geolocalizzazione temporaneamente non disponibile. Riprova tra qualche istante.",
        [{ field: "address", message: "Formato risposta non valido dal provider" }]
      );
    }

    if (!Array.isArray(payload) || payload.length === 0) {
      throw ApiError.badRequest(
        "Indirizzo non trovato nell'area di Trento. Verifica via, numero civico e CAP (es. Via Belenzani 18, 38122 Trento TN).",
        [{ field: "address", message: "Nessuna corrispondenza trovata per questo indirizzo a Trento" }]
      );
    }

    const first = payload[0] as NominatimSearchResult;
    const lat = Number(first.lat);
    const lon = Number(first.lon);

    if (
      !Number.isFinite(lat) ||
      !Number.isFinite(lon) ||
      lat < -90 ||
      lat > 90 ||
      lon < -180 ||
      lon > 180 ||
      !isWithinTrentoBounds(lon, lat)
    ) {
      throw ApiError.badRequest(
        "Indirizzo non trovato nell'area di Trento. Verifica via, numero civico e CAP (es. Via Belenzani 18, 38122 Trento TN).",
        [{ field: "address", message: "L'indirizzo indicato risulta fuori dal territorio di Trento" }]
      );
    }

    return {
      location: {
        type: "Point",
        coordinates: [Number(lon.toFixed(6)), Number(lat.toFixed(6))]
      },
      displayName: first.display_name?.trim() || originalAddress,
      resolvedAddress: buildResolvedAddress(originalAddress, first),
      source: "NOMINATIM"
    };
  }
}

export const defaultGeocodingService = new GeocodingService();