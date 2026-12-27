<script setup lang="ts">
import { formatDate } from "@/utils/dateFormatter";
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import ExploreFilterBar from "@/components/explore/ExploreFilterBar.vue";
import { httpClient } from "@/services/httpClient";
import { useAuthStore } from "@/stores/auth.store";
import { useExploreStore } from "@/stores/explore.store";
import type { EventSummary, RecommendedEventsResponse } from "@/types/api.types";

const store = useExploreStore();
const authStore = useAuthStore();

const showFiltersDrawer = ref<boolean>(false);
const recommendedEvents = ref<EventSummary[]>([]);
const isPersonalizedRecs = ref<boolean>(false);
const matchedCategories = ref<string[]>([]);

const categoryChips = [
  { value: "", label: "Tutte", icon: "bi-stars" },
  { value: "ARTIGIANATO", label: "Artigianato", icon: "bi-hammer" },
  { value: "DESIGN", label: "Design", icon: "bi-palette" },
  { value: "CULTURA", label: "Cultura", icon: "bi-book" },
  { value: "FOOD", label: "Food", icon: "bi-cup-hot" },
  { value: "RETAIL", label: "Retail", icon: "bi-bag" }
];

const visibleItems = computed(() => store.filteredPins);

async function loadRecommendations(): Promise<void> {
  try {
    const resp = await httpClient.get<RecommendedEventsResponse>("/api/v1/events/recommended", {
      query: { limit: 3 }
    });
    recommendedEvents.value = resp.data;
    isPersonalizedRecs.value = resp.meta.personalized;
    matchedCategories.value = resp.meta.matchedCategories;
  } catch {
    recommendedEvents.value = [];
  }
}

async function onToggleFavorite(eventId: string): Promise<void> {
  if (!authStore.isAuthenticated) return;
  await authStore.toggleFavoriteEvent(eventId);
  await loadRecommendations();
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

onMounted(async () => {
  if (store.events.length === 0 && !store.loading) {
    await store.fetchExploreData();
  }
  await loadRecommendations();
});
</script>

<template>
  <div class="tv-explore-layout" data-testid="explore-list-page">
    <!-- Same Sticky Horizontal Category, Filter & View Switch Strip as Map -->
    <div class="tv-explore-chips bg-white border-bottom px-2 px-sm-3 px-lg-4 py-2">
      <div class="d-flex align-items-center gap-2 overflow-auto tv-no-scrollbar flex-grow-1">
        <div class="d-inline-flex align-items-center bg-light rounded-pill p-1 flex-shrink-0">
          <button
            type="button"
            class="btn btn-sm rounded-pill px-2 px-sm-3 py-1 tv-chip-seg"
            :class="store.quickKind === 'ALL' ? 'btn-dark fw-semibold' : 'btn-light text-secondary border-0'"
            @click="store.quickKind = 'ALL'"
          >
            Tutti ({{ store.mapPins.length }})
          </button>
          <button
            type="button"
            class="btn btn-sm rounded-pill px-2 px-sm-3 py-1 tv-chip-seg"
            :class="store.quickKind === 'EVENT' ? 'btn-dark fw-semibold' : 'btn-light text-secondary border-0'"
            @click="store.quickKind = 'EVENT'"
          >
            Eventi ({{ store.events.length }})
          </button>
          <button
            v-if="store.canViewSpaces"
            type="button"
            class="btn btn-sm rounded-pill px-2 px-sm-3 py-1 tv-chip-seg"
            :class="store.quickKind === 'SPACE' ? 'btn-dark fw-semibold' : 'btn-light text-secondary border-0'"
            @click="store.quickKind = 'SPACE'"
          >
            Locali ({{ store.spaces.length }})
          </button>
        </div>

        <div class="vr mx-1 flex-shrink-0 d-none d-sm-block" />

        <button
          type="button"
          class="tv-pill-filter btn-sm flex-shrink-0"
          :class="{ active: store.filters.todayOnly }"
          data-testid="today-only-checkbox"
          @click="toggleTodayQuick"
        >
          <i class="bi bi-calendar-event me-1" aria-hidden="true" /> Oggi
        </button>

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

        <div
          class="d-none d-lg-inline-flex align-items-center bg-light border rounded-pill p-1"
          role="group"
          aria-label="Modalità di visualizzazione"
        >
          <RouterLink
            to="/"
            class="btn btn-sm btn-light border-0 text-secondary rounded-pill px-3 py-1 d-inline-flex align-items-center gap-1"
          >
            <i class="bi bi-map" aria-hidden="true" /> Mappa
          </RouterLink>
          <span class="btn btn-sm btn-dark rounded-pill px-3 py-1 fw-semibold d-inline-flex align-items-center gap-1">
            <i class="bi bi-grid" aria-hidden="true" /> Griglia
          </span>
        </div>
      </div>
    </div>

    <!-- Collapsible Advanced Filter Bar -->
    <div v-if="showFiltersDrawer" class="bg-light border-bottom px-3 px-lg-4 pt-3 tv-filters-collapse tv-scroll-stable">
      <div class="container px-0">
        <ExploreFilterBar />
      </div>
    </div>

    <div class="flex-grow-1 min-h-0 tv-scroll-stable"><div class="container py-3 py-md-4 pb-5">
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <h1 class="h4 h3-md fw-bold mb-1">Catalogo Eventi{{ store.canViewSpaces ? " e Locali" : "" }}</h1>
          <p class="text-secondary small mb-0">
            {{ visibleItems.length }} {{ visibleItems.length === 1 ? "risultato trovato" : "risultati trovati" }} a Trento
          </p>
        </div>

        <button
          v-if="store.activeFilterCount > 0 || store.searchQuery || store.quickKind !== 'ALL'"
          type="button"
          class="btn btn-outline-secondary btn-sm rounded-pill px-3"
          @click="handleResetAll"
        >
          Reset filtri
        </button>
      </div>

      <section
        v-if="recommendedEvents.length > 0 && !store.searchQuery && store.quickKind !== 'SPACE'"
        class="tv-card p-3 p-md-4 mb-4 border border-primary-subtle bg-primary-subtle bg-opacity-10"
        data-testid="recommended-events-section"
      >
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div>
            <h2 class="h6 fw-bold mb-0 text-primary">
              <i class="bi bi-stars me-1" aria-hidden="true" />
              {{ isPersonalizedRecs ? "Consigliati per te" : "Pop-Up Store in evidenza a Trento" }}
            </h2>
            <p v-if="isPersonalizedRecs && matchedCategories.length > 0" class="small text-secondary mb-0">
              Basati sui tuoi interessi: <strong>{{ matchedCategories.join(", ") }}</strong>
            </p>
          </div>
          <RouterLink v-if="authStore.isAuthenticated" to="/profile" class="btn btn-sm btn-outline-primary rounded-pill">
            Personalizza interessi
          </RouterLink>
        </div>

        <div class="row g-3">
          <div v-for="rec in recommendedEvents" :key="rec.id" class="col-12 col-md-4">
            <div class="bg-white rounded-3 p-3 border h-100 d-flex flex-column justify-content-between">
              <div>
                <div class="d-flex justify-content-between align-items-center gap-2 mb-1">
                  <span class="badge bg-warning-subtle text-warning-emphasis">{{ rec.category }}</span>
                  <button
                    v-if="authStore.isAuthenticated"
                    type="button"
                    class="btn btn-sm btn-link p-0 text-danger"
                    :aria-label="authStore.isFavoriteEvent(rec.id) ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti'"
                    @click="onToggleFavorite(rec.id)"
                  >
                    <i class="bi" :class="authStore.isFavoriteEvent(rec.id) ? 'bi-heart-fill' : 'bi-heart'" />
                  </button>
                </div>
                <div class="fw-bold">{{ rec.title }}</div>
                <div class="small text-secondary">{{ rec.district }} • {{ rec.openingHours }}</div>
              </div>
              <div class="mt-2 pt-2 border-top d-flex justify-content-between align-items-center small">
                <span class="text-success fw-semibold">{{ rec.isActiveToday ? "Attivo oggi" : `Dal ${formatDate(rec.startDate)}` }}</span>
                <RouterLink :to="`/events/${rec.id}`" class="text-decoration-none fw-semibold">Scopri →</RouterLink>
              </div>
            </div>
          </div>
        </div>
      </section>

      <div v-if="store.errorMessage" class="alert alert-danger" role="alert">
        {{ store.errorMessage }}
      </div>

      <div v-if="store.loading" class="tv-card p-5 text-center text-secondary">
        <div class="spinner-border text-primary mb-2" role="status" />
        <div>Caricamento catalogo in corso...</div>
      </div>

      <div v-else-if="visibleItems.length === 0" class="tv-card p-5 text-center">
        <i class="bi bi-search fs-1 text-secondary opacity-50 d-block mb-2" aria-hidden="true" />
        <h2 class="h5 fw-bold">Nessun risultato trovato</h2>
        <p class="text-secondary mb-3">
          Prova a modificare o resettare i filtri di ricerca.
        </p>
        <button type="button" class="btn btn-outline-primary btn-sm rounded-pill px-3" @click="handleResetAll">
          Mostra tutto
        </button>
      </div>

      <div v-else class="row g-3 g-md-4">
        <div
          v-for="item in visibleItems"
          :key="`${item.kind}-${item.id}`"
          class="col-12 col-sm-6 col-xl-4"
        >
          <article
            class="tv-card h-100 d-flex flex-column overflow-hidden"
            :data-testid="`explore-card-${item.kind.toLowerCase()}`"
          >
            <div
              class="bg-light d-flex align-items-center justify-content-center overflow-hidden position-relative"
              style="height: 175px"
            >
              <img
                v-if="item.coverImageUrl"
                :src="item.coverImageUrl"
                :alt="item.title"
                class="w-100 h-100 object-fit-cover"
                loading="lazy"
              />
              <i
                v-else
                class="bi fs-1 opacity-50"
                :class="item.kind === 'EVENT' ? 'bi-shop-window text-primary' : 'bi-building text-success'"
                aria-hidden="true"
              />

              <button
                v-if="item.kind === 'EVENT' && authStore.isAuthenticated"
                type="button"
                class="tv-fav-btn"
                :aria-label="authStore.isFavoriteEvent(item.id) ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti'"
                @click="onToggleFavorite(item.id)"
              >
                <i
                  class="bi"
                  :class="authStore.isFavoriteEvent(item.id) ? 'bi-heart-fill text-danger' : 'bi-heart text-dark'"
                  aria-hidden="true"
                />
              </button>
            </div>

            <div class="p-3 p-md-4 d-flex flex-column flex-grow-1">
              <div class="d-flex justify-content-between align-items-center gap-2 mb-2">
                <span
                  class="badge"
                  :class="
                    item.kind === 'EVENT'
                      ? 'bg-primary text-white'
                      : 'bg-success-subtle text-success'
                  "
                >
                  {{ item.kind === "EVENT" ? "Pop-Up / Evento" : "Locale Sfitto" }}
                </span>
                <span class="small text-secondary fw-semibold text-uppercase">
                  {{ item.category }}
                </span>
              </div>

              <h2 class="h5 fw-bold mb-1">{{ item.title }}</h2>
              <p class="small text-secondary mb-3">
                <i class="bi bi-geo-alt me-1 text-primary" aria-hidden="true" />
                {{ item.address }} ({{ item.district }})
              </p>

              <div class="bg-light rounded-3 p-2 px-3 d-flex justify-content-between small mb-3">
                <span class="fw-semibold text-dark">{{ item.metaPrimary }}</span>
                <span class="text-secondary">{{ item.metaSecondary }}</span>
              </div>

              <div class="mt-auto pt-2 border-top d-flex justify-content-between align-items-center">
                <span class="small fw-semibold text-success">{{ item.badgeText }}</span>
                <RouterLink :to="item.detailRoute" class="btn btn-outline-primary btn-sm rounded-pill px-3">
                  Vedi scheda
                </RouterLink>
              </div>
            </div>
          </article>
        </div>
      </div>
    </div>

    </div>

    <!-- Floating "Mostra mappa" Pill (Airbnb style, Desktop + Mobile) -->
    <RouterLink
      to="/"
      class="tv-floating-view-toggle btn btn-dark rounded-pill shadow-lg px-4 py-2 d-inline-flex align-items-center gap-2 text-decoration-none"
    >
      <i class="bi bi-map" aria-hidden="true" />
      <span>Mostra mappa</span>
    </RouterLink>
  </div>
</template>