<script setup lang="ts">
import { computed, onMounted } from "vue";
import { RouterLink } from "vue-router";
import ExploreActionBar from "@/components/explore/ExploreActionBar.vue";
import MapPreviewCard from "@/components/map/MapPreviewCard.vue";
import TrentoMap from "@/components/map/TrentoMap.vue";
import { useAuthStore } from "@/stores/auth.store";
import { useExploreStore } from "@/stores/explore.store";
import type { MapPinItem } from "@/types/api.types";

const store = useExploreStore();
const authStore = useAuthStore();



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
    <ExploreActionBar mode="map" />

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
            v-if="store.activeFilterCount > 0 || store.searchQuery"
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

          <RouterLink
            v-for="pin in visiblePins"
            :key="`${pin.kind}-${pin.id}`"
            :to="pin.detailRoute"
            class="tv-explore-card p-2 rounded-4 border text-decoration-none text-reset d-block overflow-hidden flex-shrink-0"
            :class="{ 'tv-explore-card-selected': store.selectedPin?.id === pin.id && store.selectedPin?.kind === pin.kind }"
            @mouseenter="handleSelectPin(pin)"
            @focus="handleSelectPin(pin)"
          >
            <div class="d-flex gap-3 align-items-center min-w-0">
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
                  @click.prevent="handleToggleFavorite($event, pin)"
                >
                  <i
                    class="bi"
                    :class="authStore.isFavoriteEvent(pin.id) ? 'bi-heart-fill text-danger' : 'bi-heart text-dark'"
                    aria-hidden="true"
                  />
                </button>
              </div>

              <div class="flex-grow-1 min-w-0 overflow-hidden d-flex flex-column gap-1">
                <div class="d-flex align-items-center justify-content-between gap-2 min-w-0">
                  <span
                    class="badge text-uppercase text-truncate"
                    :class="
                      pin.kind === 'EVENT'
                        ? 'bg-primary-subtle text-primary'
                        : 'bg-success-subtle text-success'
                    "
                    style="font-size: 0.65rem; max-width: 65%"
                  >
                    {{ pin.kind === "EVENT" ? pin.category : "Locale sfitto" }}
                  </span>
                  <span class="small text-secondary text-truncate flex-shrink-1" style="font-size: 0.72rem">
                    {{ pin.district }}
                  </span>
                </div>

                <h3 class="h6 fw-bold mb-0 text-truncate" :title="pin.title">{{ pin.title }}</h3>
                <p class="text-secondary small mb-0 text-truncate" :title="pin.address">{{ pin.address }}</p>
                <span class="small fw-semibold text-dark text-truncate">
                  {{ pin.metaPrimary }}
                </span>
              </div>
            </div>
          </RouterLink>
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