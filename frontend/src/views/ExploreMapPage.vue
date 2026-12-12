<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import ExploreFilterBar from "@/components/explore/ExploreFilterBar.vue";
import MapPreviewCard from "@/components/map/MapPreviewCard.vue";
import TrentoMap from "@/components/map/TrentoMap.vue";
import { useExploreStore } from "@/stores/explore.store";
import type { MapPinItem } from "@/types/api.types";

type QuickKindFilter = "ALL" | "EVENT" | "SPACE";

const store = useExploreStore();
const searchQuery = ref<string>("");
const quickKind = ref<QuickKindFilter>("ALL");
const showAdvancedFilters = ref<boolean>(false);

onMounted(() => {
  if (store.events.length === 0 && !store.loading) {
    void store.fetchExploreData();
  }
});

const visiblePins = computed<MapPinItem[]>(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return store.mapPins.filter((pin) => {
    if (quickKind.value !== "ALL" && pin.kind !== quickKind.value) {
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

function handleSelectPin(pin: MapPinItem): void {
  store.selectPin(pin);
}

function handleClearSelection(): void {
  store.selectPin(null);
}

function toggleTodayQuick(): void {
  store.filters.todayOnly = !store.filters.todayOnly;
  void store.fetchExploreData();
}

function toggleCreatorDemoQuick(event: Event): void {
  const checked = (event.target as HTMLInputElement).checked;
  store.setCreatorDemoMode(checked);
  if (!checked && quickKind.value === "SPACE") {
    quickKind.value = "ALL";
  }
  void store.fetchExploreData();
}
</script>

<template>
  <div class="tv-map-shell" data-testid="explore-map-page">
    <!-- Floating Search & Quick Pill Filters Overlay -->
    <div class="tv-map-overlay-top">
      <div class="input-group shadow rounded-pill bg-white overflow-hidden mb-2 px-2 py-1">
        <span class="input-group-text bg-transparent border-0 text-secondary">
          <i class="bi bi-search" aria-hidden="true" />
        </span>
        <input
          v-model="searchQuery"
          type="text"
          class="form-control border-0 shadow-none"
          placeholder="Cerca a Trento (via, evento, pop-up, locale sfitto)..."
          aria-label="Cerca sulla mappa di Trento"
        />
        <button
          v-if="searchQuery"
          type="button"
          class="btn btn-link text-secondary text-decoration-none"
          aria-label="Cancella ricerca"
          @click="searchQuery = ''"
        >
          <i class="bi bi-x-lg" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="btn btn-link text-primary text-decoration-none"
          title="Filtri avanzati"
          @click="showAdvancedFilters = !showAdvancedFilters"
        >
          <i class="bi bi-sliders" aria-hidden="true" />
        </button>
      </div>

      <div class="d-flex align-items-center gap-2 overflow-auto pb-1">
        <button
          type="button"
          class="tv-pill-filter btn-sm"
          :class="{ active: quickKind === 'ALL' }"
          @click="
            quickKind = 'ALL';
            handleClearSelection();
          "
        >
          Tutti ({{ store.mapPins.length }})
        </button>

        <button
          type="button"
          class="tv-pill-filter btn-sm"
          :class="{ active: quickKind === 'EVENT' }"
          @click="
            quickKind = 'EVENT';
            handleClearSelection();
          "
        >
          Pop-up & Eventi ({{ store.events.length }})
        </button>

        <button
          v-if="store.canViewSpaces"
          type="button"
          class="tv-pill-filter btn-sm"
          :class="{ active: quickKind === 'SPACE' }"
          @click="
            quickKind = 'SPACE';
            handleClearSelection();
          "
        >
          Locali sfitti ({{ store.spaces.length }})
        </button>

        <button
          type="button"
          class="tv-pill-filter btn-sm"
          :class="{ active: store.filters.todayOnly }"
          data-testid="today-only-checkbox"
          @click="toggleTodayQuick"
        >
          <i class="bi bi-calendar-event me-1" aria-hidden="true" /> Oggi
        </button>

        <label
          v-if="store.isDevEnvironment"
          class="tv-pill-filter btn-sm d-inline-flex align-items-center gap-1 mb-0"
          :class="{ active: store.creatorDemoMode }"
          style="cursor: pointer"
        >
          <input
            type="checkbox"
            class="form-check-input mt-0"
            :checked="store.creatorDemoMode"
            data-testid="creator-demo-toggle"
            @change="toggleCreatorDemoQuick"
          />
          <span>Demo Creatore</span>
        </label>
      </div>

      <div v-if="showAdvancedFilters" class="mt-2">
        <ExploreFilterBar />
      </div>

      <div v-if="store.errorMessage" class="alert alert-danger py-2 px-3 small mt-2 shadow-sm" role="alert">
        {{ store.errorMessage }}
      </div>
    </div>

    <!-- Full-Viewport Interactive Map -->
    <div v-if="store.loading && store.mapPins.length === 0" class="h-100 d-flex justify-content-center align-items-center">
      <div class="spinner-border text-primary" role="status" aria-label="Caricamento mappa" />
    </div>

    <TrentoMap
      v-else
      :pins="visiblePins"
      :selected-pin-id="store.selectedPin?.id ?? null"
      :show-spaces-legend="store.canViewSpaces"
      @select-pin="handleSelectPin"
      @clear-selection="handleClearSelection"
    />

    <!-- Empty Filter Notice -->
    <div
      v-if="!store.loading && visiblePins.length === 0 && !store.selectedPin"
      class="tv-card p-3 tv-map-preview-card text-center shadow"
    >
      <p class="fw-semibold mb-1">Nessun risultato trovato</p>
      <p class="text-secondary small mb-0">
        Prova a modificare i filtri o la chiave di ricerca su Trento.
      </p>
    </div>

    <!-- Bottom Selected Pin Preview Card -->
    <MapPreviewCard
      v-if="store.selectedPin"
      :pin="store.selectedPin"
      @close="handleClearSelection"
    />
  </div>
</template>
