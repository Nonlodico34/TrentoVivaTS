<script setup lang="ts">
import { getCategoryLabel } from "@/utils/statusLabels";
import { formatDate } from "@/utils/dateFormatter";
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import ExploreActionBar from "@/components/explore/ExploreActionBar.vue";
import {  httpClient , resolveApiUrl } from "@/services/httpClient";
import { useAuthStore } from "@/stores/auth.store";
import { useExploreStore } from "@/stores/explore.store";
import type { EventSummary, RecommendedEventsResponse } from "@/types/api.types";

const store = useExploreStore();
const authStore = useAuthStore();

const recommendedEvents = ref<EventSummary[]>([]);
const isPersonalizedRecs = ref<boolean>(false);
const matchedCategories = ref<string[]>([]);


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
    <ExploreActionBar mode="list" />

    <div class="flex-grow-1 min-h-0 tv-scroll-stable"><div class="container py-3 py-md-4 pb-5">
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <h1 class="h4 h3-md fw-bold mb-1">{{ store.quickKind === "SPACE" && store.canViewSpaces ? "Locali Sfitti disponibili" : "Eventi e Pop-Up" }}</h1>
          <p class="text-secondary small mb-0">
            {{ visibleItems.length }} {{ visibleItems.length === 1 ? "risultato trovato" : "risultati trovati" }} a Trento
          </p>
        </div>

        <button
          v-if="store.activeFilterCount > 0 || store.searchQuery"
          type="button"
          class="btn btn-outline-secondary btn-sm px-3"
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
          <RouterLink v-if="authStore.isAuthenticated" to="/profile" class="btn btn-link btn-sm text-decoration-none fw-semibold px-2 py-1 d-inline-flex align-items-center gap-1">
            Personalizza interessi
          </RouterLink>
        </div>

        <div class="row g-3">
          <div v-for="rec in recommendedEvents" :key="rec.id" class="col-12 col-md-4">
            <RouterLink
              :to="`/events/${rec.id}`"
              class="tv-explore-card bg-white rounded-3 p-3 border h-100 d-flex flex-column justify-content-between text-decoration-none text-reset"
            >
              <div>
                <div class="d-flex justify-content-between align-items-center gap-2 mb-1">
                  <span class="tv-meta-tag tv-meta-tag--neutral text-uppercase">{{ getCategoryLabel(rec.category) }}</span>
                  <button
                    v-if="authStore.isAuthenticated"
                    type="button"
                    class="btn btn-sm btn-link p-0 text-danger"
                    :aria-label="authStore.isFavoriteEvent(rec.id) ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti'"
                    @click.prevent.stop="onToggleFavorite(rec.id)"
                  >
                    <i class="bi" :class="authStore.isFavoriteEvent(rec.id) ? 'bi-heart-fill' : 'bi-heart'" />
                  </button>
                </div>
                <div class="fw-bold text-dark text-truncate" :title="rec.title">{{ rec.title }}</div>
                <div class="small text-secondary text-truncate">{{ rec.district }} • {{ rec.openingHours }}</div>
              </div>
              <div class="mt-2 pt-2 border-top d-flex justify-content-between align-items-center small">
                <span class="d-inline-flex align-items-center gap-1 fw-semibold" :class="rec.isActiveToday ? 'text-success' : 'text-secondary'">
                  <span
                    class="rounded-circle d-inline-block"
                    :style="{ width: '6px', height: '6px', backgroundColor: 'currentColor' }"
                    aria-hidden="true"
                  />
                  {{ rec.isActiveToday ? "Attivo oggi" : `Dal ${formatDate(rec.startDate)}` }}
                </span>
              </div>
            </RouterLink>
          </div>
        </div>
      </section>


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
        <button type="button" class="btn btn-outline-primary btn-sm px-3" @click="handleResetAll">
          Mostra tutto
        </button>
      </div>

      <div v-else class="row g-3 g-md-4">
        <div
          v-for="item in visibleItems"
          :key="`${item.kind}-${item.id}`"
          class="col-12 col-sm-6 col-xl-4"
        >
          <RouterLink
            :to="item.detailRoute"
            class="tv-explore-card tv-card h-100 d-flex flex-column overflow-hidden text-decoration-none text-reset"
            :data-testid="`explore-card-${item.kind.toLowerCase()}`"
          >
            <div
              class="bg-light d-flex align-items-center justify-content-center overflow-hidden position-relative"
              style="height: 175px"
            >
              <img
                v-if="item.coverImageUrl"
                :src="resolveApiUrl(item.coverImageUrl)"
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
                @click.prevent.stop="onToggleFavorite(item.id)"
              >
                <i
                  class="bi"
                  :class="authStore.isFavoriteEvent(item.id) ? 'bi-heart-fill text-danger' : 'bi-heart text-dark'"
                  aria-hidden="true"
                />
              </button>
            </div>

            <div class="p-3 p-md-4 d-flex flex-column flex-grow-1 min-w-0">
              <div class="d-flex justify-content-between align-items-center gap-2 mb-2">
                <span
                  class="tv-meta-tag"
                  :class="item.kind === 'EVENT' ? 'tv-meta-tag--primary' : 'tv-meta-tag--success'"
                >
                  {{ item.kind === "EVENT" ? "Pop-Up / Evento" : "Locale Sfitto" }}
                </span>
                <span class="small text-secondary fw-semibold text-uppercase text-truncate" style="font-size: 0.72rem">
                  {{ getCategoryLabel(item.category) }}
                </span>
              </div>

              <h2 class="h5 fw-bold mb-1 text-dark text-truncate" :title="item.title">{{ item.title }}</h2>
              <p class="small text-secondary mb-3 text-truncate" :title="`${item.address} (${item.district})`">
                <i class="bi bi-geo-alt me-1 text-primary" aria-hidden="true" />
                {{ item.address }} ({{ item.district }})
              </p>

              <div class="bg-light rounded-3 p-2 px-3 d-flex justify-content-between gap-2 small mb-3">
                <span class="fw-semibold text-dark text-truncate">{{ item.metaPrimary }}</span>
                <span class="text-secondary text-nowrap">{{ item.metaSecondary }}</span>
              </div>

              <div class="mt-auto pt-2 border-top d-flex align-items-center">
                <span class="small fw-semibold text-success d-inline-flex align-items-center gap-1">
                  <span
                    class="rounded-circle d-inline-block"
                    :style="{ width: '6px', height: '6px', backgroundColor: 'currentColor' }"
                    aria-hidden="true"
                  />
                  {{ item.badgeText }}
                </span>
              </div>
            </div>
          </RouterLink>
        </div>
      </div>
    </div>

    </div>

    <!-- Floating "Mostra mappa" Pill (Airbnb style, Desktop + Mobile) -->
    <RouterLink
      to="/"
      class="tv-floating-view-toggle btn btn-tv-dark rounded-3 shadow-lg px-4 py-2 d-inline-flex align-items-center gap-2 text-decoration-none"
    >
      <i class="bi bi-map" aria-hidden="true" />
      <span>Mostra mappa</span>
    </RouterLink>
  </div>
</template>