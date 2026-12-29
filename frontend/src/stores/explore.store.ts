import { formatDate, formatDateRange } from "@/utils/dateFormatter";
import { defineStore } from "pinia";
import { computed, ref, watch } from "vue";
import { useToastStore } from "@/stores/toast.store";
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

export type QuickKindFilter = "EVENT" | "SPACE";

export const RNF06_MAP_RESPONSE_TARGET_MS = 250;

export const useExploreStore = defineStore("explore", () => {
  const authStore = useAuthStore();

  const canViewSpaces = computed<boolean>(() => authStore.canExploreSpaces);

  const events = ref<EventSummary[]>([]);
  const spaces = ref<SpaceSummary[]>([]);
  const loading = ref<boolean>(false);
  const errorMessage = ref<string | null>(null);
  const toastStore = useToastStore();
  watch(errorMessage, (msg) => {
    if (msg) toastStore.error(msg);
  });
  const lastFetchDurationMs = ref<number | null>(null);
  const selectedPin = ref<MapPinItem | null>(null);
  const searchQuery = ref<string>("");
  const quickKind = ref<QuickKindFilter>("EVENT");
  let activeAbortController: AbortController | null = null;

  const filters = ref<ExploreFilters>({
    category: "",
    district: "",
    todayOnly: false,
    minArea: "",
    maxPrice: ""
  });

  const activeFilterCount = computed<number>(() => {
    let count = 0;
    if (filters.value.district) count += 1;
    if (quickKind.value === "EVENT") {
      if (filters.value.category) count += 1;
      if (filters.value.todayOnly) count += 1;
    } else {
      if (filters.value.minArea) count += 1;
      if (filters.value.maxPrice) count += 1;
    }
    return count;
  });

  const isWithinRnf06Threshold = computed<boolean>(() => {
    if (lastFetchDurationMs.value === null) {
      return true;
    }
    return lastFetchDurationMs.value <= RNF06_MAP_RESPONSE_TARGET_MS;
  });

  function resetFilters(): void {
    filters.value = {
      category: "",
      district: "",
      todayOnly: false,
      minArea: "",
      maxPrice: ""
    };
    searchQuery.value = "";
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
      badgeText: ev.isActiveToday ? "Attivo oggi" : `Dal ${formatDate(ev.startDate)}`,
      coverImageUrl: ev.coverImageUrl,
      detailRoute: `/events/${ev.id}`,
      metaPrimary: formatDateRange(ev.startDate, ev.endDate),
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

  const filteredPins = computed<MapPinItem[]>(() => {
    const q = searchQuery.value.trim().toLowerCase();
    return mapPins.value.filter((pin) => {
      const effectiveKind = canViewSpaces.value ? quickKind.value : "EVENT";
      if (pin.kind !== effectiveKind) {
        return false;
      }
      if (!q) return true;
      return (
        pin.title.toLowerCase().includes(q) ||
        pin.address.toLowerCase().includes(q) ||
        pin.district.toLowerCase().includes(q) ||
        pin.category.toLowerCase().includes(q)
      );
    });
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
      const eventPromise = httpClient.get<PaginatedResponse<EventSummary>>("/api/v1/events", {
        signal: controller.signal,
        query: {
          limit: 50,
          category: filters.value.category || undefined,
          district: filters.value.district || undefined,
          todayOnly: filters.value.todayOnly ? "true" : undefined
        }
      });

      let spacesPromise: Promise<PaginatedResponse<SpaceSummary> | null> = Promise.resolve(null);
      if (canViewSpaces.value) {
        spacesPromise = httpClient.get<PaginatedResponse<SpaceSummary>>("/api/v1/spaces", {
          signal: controller.signal,
          query: {
            limit: 50,
            district: filters.value.district || undefined,
            minArea: filters.value.minArea || undefined,
            maxPrice: filters.value.maxPrice || undefined
          }
        });
      }

      const [eventsResponse, spacesResponse] = await Promise.all([eventPromise, spacesPromise]);

      events.value = eventsResponse.data;
      spaces.value = spacesResponse ? spacesResponse.data : [];

      if (selectedPin.value) {
        const stillPresent = mapPins.value.find(
          (p) => p.id === selectedPin.value?.id && p.kind === selectedPin.value?.kind
        );
        selectedPin.value = stillPresent ?? null;
      }

      lastFetchDurationMs.value = Math.round(performance.now() - t0);
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        return;
      }
      if (err instanceof HttpClientError) {
        errorMessage.value = err.message;
      } else {
        errorMessage.value = "Errore imprevisto durante il caricamento dei dati di Trento.";
      }
    } finally {
      if (activeAbortController === controller) {
        loading.value = false;
      }
    }
  }

  return {
    canViewSpaces,
    events,
    spaces,
    loading,
    errorMessage,
    lastFetchDurationMs,
    isWithinRnf06Threshold,
    selectedPin,
    searchQuery,
    quickKind,
    filters,
    activeFilterCount,
    mapPins,
    filteredPins,
    resetFilters,
    selectPin,
    fetchExploreData
  };
});