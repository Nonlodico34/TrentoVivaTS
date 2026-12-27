<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import ExploreFilterBar from "@/components/explore/ExploreFilterBar.vue";
import MapPreviewCard from "@/components/map/MapPreviewCard.vue";
import TrentoMap from "@/components/map/TrentoMap.vue";
import { useAuthStore } from "@/stores/auth.store";
import { useExploreStore } from "@/stores/explore.store";
import type { MapPinItem } from "@/types/api.types";

const store = useExploreStore();
const authStore = useAuthStore();

const showFiltersDrawer = ref<boolean>(false);

const categoryChips = [
  { value: "", label: "Tutte", icon: "bi-stars" },
  { value: "ARTIGIANATO", label: "Artigianato", icon: "bi-hammer" },
  { value: "DESIGN", label: "Design", icon: "bi-palette" },
  { value: "CULTURA", label: "Cultura", icon: "bi-book" },
  { value: "FOOD", label: "Food", icon: "bi-cup-hot" },
  { value: "RETAIL", label: "Retail", icon: "bi-bag" }
];

onMounted(() => {
  if (store.events.length === 0 && !store.loading) {
    void store.fetchExploreData();
  }
});

const visiblePins = computed<MapPinItem[]>(() => store.filteredPins);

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

function selectCategoryChip(category: string): void {
  store.filters.category = store.filters.category === category ? "" : category;
  void store.fetchExploreData();
}

function handleResetAll(): void {
  store.resetFilters();
  void store.fetchExploreData();
}

async function handleToggleFavorite(event: MouseEvent, pin: MapPinItem): Promise<void> {
  event.stopPropagation();
  if (pin.kind !== "EVENT" || !authStore.isAuthenticated) return;
  await authStore.toggleFavoriteEvent(pin.id);
}
</script>

<template>
  <div class="tv-explore-layout" data-testid="explore-map-page">
    <!-- Horizontal Airbnb-style Category, Filter & View Switch Strip -->
    <div class="tv-explore-chips bg-white border-bottom px-2 px-sm-3 px-lg-4 py-2">
      <div class="d-flex align-items-center gap-2 overflow-auto tv-no-scrollbar flex-grow-1">
        <!-- Kind Switcher -->
        <div class="d-inline-flex align-items-center bg-light rounded-pill p-1 flex-shrink-0">
          <button
            type="button"
            class="btn btn-sm rounded-pill px-2 px-sm-3 py-1 tv-chip-seg"
            :class="store.quickKind === 'ALL' ? 'btn-dark fw-semibold' : 'btn-light text-secondary border-0'"
            @click="
              store.quickKind = 'ALL';
              handleClearSelection();
            "
          >
            Tutti ({{ store.mapPins.length }})
          </button>
          <button
            type="button"
            class="btn btn-sm rounded-pill px-2 px-sm-3 py-1 tv-chip-seg"
            :class="store.quickKind === 'EVENT' ? 'btn-dark fw-semibold' : 'btn-light text-secondary border-0'"
            @click="
              store.quickKind = 'EVENT';
              handleClearSelection();
            "
          >
            Eventi ({{ store.events.length }})
          </button>
          <button
            v-if="store.canViewSpaces"
            type="button"
            class="btn btn-sm rounded-pill px-2 px-sm-3 py-1 tv-chip-seg"
            :class="store.quickKind === 'SPACE' ? 'btn-dark fw-semibold' : 'btn-light text-secondary border-0'"
            @click="
              store.quickKind = 'SPACE';
              handleClearSelection();
            "
          >
            Locali ({{ store.spaces.length }})
          </button>
        </div>

        <div class="vr mx-1 flex-shrink-0 d-none d-sm-block" />

        <!-- Today Quick Chip -->
        <button
          type="button"
          class="tv-pill-filter btn-sm flex-shrink-0"
          :class="{ active: store.filters.todayOnly }"
          data-testid="today-only-checkbox"
          @click="toggleTodayQuick"
        >
          <i class="bi bi-calendar-event me-1" aria-hidden="true" /> Oggi
        </button>

        <!-- Category Chips -->
        <button
          v-for="chip in categoryChips"
          :key="chip.value"
          type="button"
          class="tv-pill-filter btn-sm flex-shrink-0"
          :class="{ active: store.filters.category === chip.value }"
          @click="selectCategoryChip(chip.value)"
        >
          <i class="bi me-1" :class="chip.icon" aria-hidden="true" />
          {{ chip.label }}
        </button>
      </div>

      <!-- Right Controls: Filters + Unified Mappa/Griglia Switch (Desktop) -->
      <div class="d-flex align-items-center gap-2 flex-shrink-0 ms-2 ps-2 border-start">
        <button
          type="button"
          class="btn btn-sm rounded-pill d-inline-flex align-items-center gap-1 px-2 px-sm-3"
          :class="showFiltersDrawer || store.activeFilterCount > 0 ? 'btn-primary' : 'btn-outline-secondary'"
          aria-label="Filtri avanzati"
          @click="showFiltersDrawer = !showFiltersDrawer"
        >
          <i class="bi bi-sliders" aria-hidden="true" />
          <span class="d-none d-sm-inline">Filtri</span>
          <span
            v-if="store.activeFilterCount > 0"
            class="badge rounded-pill bg-white text-primary"
          >
            {{ store.activeFilterCount }}
          </span>
        </button>

        <!-- Unified Mappa <-> Griglia Segmented Switch (Desktop) -->
        <div
          class="d-none d-lg-inline-flex align-items-center bg-light border rounded-pill p-1"
          role="group"
          aria-label="Modalità di visualizzazione"
        >
          <span class="btn btn-sm btn-dark rounded-pill px-3 py-1 fw-semibold d-inline-flex align-items-center gap-1">
            <i class="bi bi-map" aria-hidden="true" /> Mappa
          </span>
          <RouterLink
            to="/explore"
            class="btn btn-sm btn-light border-0 text-secondary rounded-pill px-3 py-1 d-inline-flex align-items-center gap-1"
          >
            <i class="bi bi-grid" aria-hidden="true" /> Griglia
          </RouterLink>
        </div>
      </div>
    </div>

    <!-- Collapsible Advanced Filter Bar -->
    <div v-if="showFiltersDrawer" class="bg-light border-bottom px-3 px-lg-4 pt-3 tv-filters-collapse tv-scroll-stable">
      <ExploreFilterBar />
    </div>

    <div
      v-if="store.errorMessage"
      class="alert alert-danger rounded-0 mb-0 py-2 px-4 small"
      role="alert"
    >
      {{ store.errorMessage }}
    </div>

    <!-- Split View on Desktop (List + Map) / Full-Screen Map on Mobile -->
    <div class="tv-explore-split flex-grow-1 position-relative">
      <!-- Desktop Left List Pane -->
      <aside
        class="tv-explore-list-pane bg-white border-end d-none d-lg-flex"
        aria-label="Risultati su Trento"
      >
        <div class="px-3 py-2 border-bottom d-flex justify-content-between align-items-center bg-white sticky-top">
          <span class="small fw-semibold text-dark">
            {{ visiblePins.length }}
            {{ visiblePins.length === 1 ? "risultato" : "risultati" }} a Trento
          </span>
          <button
            v-if="store.activeFilterCount > 0 || store.searchQuery || store.quickKind !== 'ALL'"
            type="button"
            class="btn btn-link btn-sm p-0 text-decoration-none small"
            @click="handleResetAll"
          >
            Reset filtri
          </button>
        </div>

        <div class="p-3 d-flex flex-column gap-3 tv-scroll-stable flex-grow-1">
          <div v-if="store.loading && visiblePins.length === 0" class="text-center py-5">
            <div class="spinner-border text-primary" role="status" aria-label="Caricamento risultati" />
          </div>

          <div v-else-if="visiblePins.length === 0" class="text-center py-5 px-3">
            <i class="bi bi-geo-alt fs-1 text-secondary opacity-50 d-block mb-2" aria-hidden="true" />
            <p class="fw-semibold mb-1">Nessun risultato trovato</p>
            <p class="text-secondary small mb-3">
              Prova a rimuovere qualche filtro o a cercare un altro quartiere di Trento.
            </p>
            <button type="button" class="btn btn-outline-primary btn-sm rounded-pill px-3" @click="handleResetAll">
              Mostra tutto
            </button>
          </div>

          <article
            v-for="pin in visiblePins"
            :key="`${pin.kind}-${pin.id}`"
            class="tv-explore-card p-2 rounded-4 border"
            :class="{ 'tv-explore-card-selected': store.selectedPin?.id === pin.id && store.selectedPin?.kind === pin.kind }"
            @click="handleSelectPin(pin)"
          >
            <div class="d-flex gap-3 align-items-stretch">
              <div class="tv-explore-card-thumb rounded-3 bg-light flex-shrink-0 position-relative overflow-hidden">
                <img
                  v-if="pin.coverImageUrl"
                  :src="pin.coverImageUrl"
                  :alt="pin.title"
                  class="w-100 h-100 object-fit-cover"
                  loading="lazy"
                />
                <div v-else class="w-100 h-100 d-flex align-items-center justify-content-center">
                  <i
                    class="bi fs-3"
                    :class="pin.kind === 'EVENT' ? 'bi-shop-window text-primary' : 'bi-building text-success'"
                    aria-hidden="true"
                  />
                </div>

                <button
                  v-if="pin.kind === 'EVENT' && authStore.isAuthenticated"
                  type="button"
                  class="tv-fav-btn"
                  :aria-label="authStore.isFavoriteEvent(pin.id) ? 'Rimuovi dai preferiti' : 'Salva nei preferiti'"
                  @click="handleToggleFavorite($event, pin)"
                >
                  <i
                    class="bi"
                    :class="authStore.isFavoriteEvent(pin.id) ? 'bi-heart-fill text-danger' : 'bi-heart text-dark'"
                    aria-hidden="true"
                  />
                </button>
              </div>

              <div class="flex-grow-1 min-w-0 d-flex flex-column justify-content-between py-1">
                <div>
                  <div class="d-flex align-items-center justify-content-between gap-2 mb-1">
                    <span
                      class="badge text-uppercase"
                      :class="
                        pin.kind === 'EVENT'
                          ? 'bg-primary-subtle text-primary'
                          : 'bg-success-subtle text-success'
                      "
                      style="font-size: 0.65rem"
                    >
                      {{ pin.kind === "EVENT" ? pin.category : "Locale sfitto" }}
                    </span>
                    <span class="small text-secondary text-truncate" style="font-size: 0.75rem">
                      {{ pin.district }}
                    </span>
                  </div>

                  <h3 class="h6 fw-bold mb-1 text-truncate">{{ pin.title }}</h3>
                  <p class="text-secondary small mb-1 text-truncate">{{ pin.address }}</p>
                </div>

                <div class="d-flex align-items-center justify-content-between gap-2 mt-1">
                  <span class="small fw-semibold text-dark text-truncate">
                    {{ pin.metaPrimary }}
                  </span>
                  <RouterLink
                    :to="pin.detailRoute"
                    class="btn btn-outline-primary btn-sm rounded-pill px-2 py-0 flex-shrink-0"
                    style="font-size: 0.78rem"
                    @click.stop
                  >
                    Dettagli
                  </RouterLink>
                </div>
              </div>
            </div>
          </article>
        </div>
      </aside>

      <!-- Map Pane (Right on Desktop, Full-Screen on Mobile) -->
      <section
        class="tv-explore-map-pane flex-grow-1 position-relative"
        aria-label="Mappa interattiva di Trento"
      >
        <div
          v-if="store.loading && store.mapPins.length === 0"
          class="h-100 d-flex justify-content-center align-items-center"
        >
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

        <!-- Selected Pin Preview Card -->
        <MapPreviewCard
          v-if="store.selectedPin"
          :pin="store.selectedPin"
          @close="handleClearSelection"
        />
      </section>

      <!-- Mobile Floating Toggle to Grid View (hidden while preview card is open) -->
      <RouterLink
        v-if="!store.selectedPin"
        to="/explore"
        class="tv-floating-view-toggle d-lg-none btn btn-dark rounded-pill shadow-lg px-4 py-2 d-inline-flex align-items-center gap-2 text-decoration-none"
      >
        <i class="bi bi-grid" aria-hidden="true" />
        <span>Elenco ({{ visiblePins.length }})</span>
      </RouterLink>
    </div>
  </div>
</template>