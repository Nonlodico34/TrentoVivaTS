import { defineStore } from "pinia";
import { computed, ref } from "vue";
import { HttpClientError, httpClient } from "@/services/httpClient";
import { useAuthStore } from "@/stores/auth.store";
import type {
  EventSummary,
  MapPinItem,
  PaginatedResponse,
  SpaceSummary
} from "@/types/api.types";

export interface ExploreFilters {
  category: string;
  district: string;
  todayOnly: boolean;
  minArea: string;
  maxPrice: string;
}

export const RNF06_MAP_RESPONSE_TARGET_MS = 250;

export const useExploreStore = defineStore("explore", () => {
  const authStore = useAuthStore();
  const isDevEnvironment = Boolean(import.meta.env.DEV);
  const creatorDemoMode = ref<boolean>(false);

  const canViewSpaces = computed<boolean>(() => {
    if (authStore.canExploreSpaces) {
      return true;
    }
    return isDevEnvironment && creatorDemoMode.value;
  });

  const events = ref<EventSummary[]>([]);
  const spaces = ref<SpaceSummary[]>([]);
  const loading = ref<boolean>(false);
  const errorMessage = ref<string | null>(null);
  const lastFetchDurationMs = ref<number | null>(null);
  const selectedPin = ref<MapPinItem | null>(null);
  let activeAbortController: AbortController | null = null;

  const filters = ref<ExploreFilters>({
    category: "",
    district: "",
    todayOnly: false,
    minArea: "",
    maxPrice: ""
  });

  const isWithinRnf06Threshold = computed<boolean>(() => {
    if (lastFetchDurationMs.value === null) {
      return true;
    }
    return lastFetchDurationMs.value <= RNF06_MAP_RESPONSE_TARGET_MS;
  });

  function setCreatorDemoMode(enabled: boolean): void {
    if (!isDevEnvironment) {
      creatorDemoMode.value = false;
      return;
    }
    creatorDemoMode.value = enabled;
    if (!enabled && !authStore.canExploreSpaces) {
      spaces.value = [];
      if (selectedPin.value?.kind === "SPACE") {
        selectedPin.value = null;
      }
    }
  }

  function resetFilters(): void {
    filters.value = {
      category: "",
      district: "",
      todayOnly: false,
      minArea: "",
      maxPrice: ""
    };
  }

  function selectPin(pin: MapPinItem | null): void {
    selectedPin.value = pin;
  }

  const mapPins = computed<MapPinItem[]>(() => {
    const eventPins: MapPinItem[] = events.value.map((ev) => ({
      id: ev.id,
      kind: "EVENT",
      title: ev.title,
      subtitle: `${ev.openingHours} · ${ev.district}`,
      category: ev.category,
      address: ev.address,
      district: ev.district,
      latitude: ev.location.coordinates[1],
      longitude: ev.location.coordinates[0],
      badgeText: ev.isActiveToday ? "Attivo oggi" : `Dal ${ev.startDate}`,
      coverImageUrl: ev.coverImageUrl,
      detailRoute: `/events/${ev.id}`,
      metaPrimary: `${ev.startDate} -> ${ev.endDate}`,
      metaSecondary: ev.openingHours
    }));

    if (!canViewSpaces.value) {
      return eventPins;
    }

    const spacePins: MapPinItem[] = spaces.value.map((sp) => ({
      id: sp.id,
      kind: "SPACE",
      title: sp.title,
      subtitle: `${sp.areaSqm} m² · €${sp.dailyRateEur}/giorno`,
      category: sp.category,
      address: sp.address,
      district: sp.district,
      latitude: sp.location.coordinates[1],
      longitude: sp.location.coordinates[0],
      badgeText: "Locale sfitto (FREE)",
      coverImageUrl: sp.coverPhotoUrl,
      detailRoute: `/spaces/${sp.id}`,
      metaPrimary: `€${sp.dailyRateEur}/giorno`,
      metaSecondary: `${sp.areaSqm} m² · ${sp.district}`
    }));

    return [...eventPins, ...spacePins];
  });

  async function fetchExploreData(): Promise<void> {
    if (activeAbortController) {
      activeAbortController.abort();
    }
    const controller = new AbortController();
    activeAbortController = controller;

    loading.value = true;
    errorMessage.value = null;
    const t0 = performance.now();

    try {
      const eventQuery = {
        limit: 50,
        ...(filters.value.category ? { category: filters.value.category } : {}),
        ...(filters.value.district ? { district: filters.value.district } : {}),
        ...(filters.value.todayOnly ? { todayOnly: true } : {})
      };

      const eventsPromise = httpClient.get<PaginatedResponse<EventSummary>>(
        "/api/v1/events",
        { query: eventQuery, signal: controller.signal }
      );

      if (canViewSpaces.value) {
        const spaceQuery = {
          limit: 50,
          ...(filters.value.category ? { category: filters.value.category } : {}),
          ...(filters.value.district ? { district: filters.value.district } : {}),
          ...(filters.value.minArea ? { minArea: Number(filters.value.minArea) } : {}),
          ...(filters.value.maxPrice ? { maxPrice: Number(filters.value.maxPrice) } : {})
        };

        const headers: Record<string, string> = {};
        if (!authStore.isAuthenticated && isDevEnvironment && creatorDemoMode.value) {
          headers["X-Dev-Role"] = "CREATOR";
        }

        const spacesPromise = httpClient.get<PaginatedResponse<SpaceSummary>>(
          "/api/v1/spaces",
          {
            query: spaceQuery,
            headers,
            signal: controller.signal
          }
        );

        const [evRes, spRes] = await Promise.all([eventsPromise, spacesPromise]);
        events.value = evRes.data;
        spaces.value = spRes.data;
      } else {
        const evRes = await eventsPromise;
        events.value = evRes.data;
        spaces.value = [];
      }

      if (
        selectedPin.value &&
        !mapPins.value.some(
          (p) => p.id === selectedPin.value?.id && p.kind === selectedPin.value?.kind
        )
      ) {
        selectedPin.value = null;
      }
      lastFetchDurationMs.value = Math.round(performance.now() - t0);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      if (err instanceof HttpClientError) {
        errorMessage.value = err.message;
      } else {
        errorMessage.value = "Errore imprevisto durante il caricamento dei dati di esplorazione.";
      }
    } finally {
      if (activeAbortController === controller) {
        loading.value = false;
        activeAbortController = null;
      }
    }
  }

  return {
    isDevEnvironment,
    creatorDemoMode,
    canViewSpaces,
    events,
    spaces,
    loading,
    errorMessage,
    lastFetchDurationMs,
    isWithinRnf06Threshold,
    selectedPin,
    filters,
    mapPins,
    setCreatorDemoMode,
    resetFilters,
    selectPin,
    fetchExploreData
  };
});