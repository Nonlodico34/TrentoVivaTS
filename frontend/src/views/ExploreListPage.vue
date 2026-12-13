<script setup lang="ts">
import { onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import ExploreFilterBar from "@/components/explore/ExploreFilterBar.vue";
import { httpClient } from "@/services/httpClient";
import { useAuthStore } from "@/stores/auth.store";
import { useExploreStore } from "@/stores/explore.store";
import type { EventSummary, RecommendedEventsResponse } from "@/types/api.types";

const store = useExploreStore();
const authStore = useAuthStore();

const recommendedEvents = ref<EventSummary[]>([]);
const isPersonalizedRecs = ref<boolean>(false);
const matchedCategories = ref<string[]>([]);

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

onMounted(async () => {
  if (store.events.length === 0 && !store.loading) {
    await store.fetchExploreData();
  }
  await loadRecommendations();
});
</script>

<template>
  <div data-testid="explore-list-page">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
      <div>
        <h1 class="h3 fw-bold mb-1">Catalogo Eventi e Locali</h1>
        <p class="text-secondary mb-0">
          Esplora pop-up store attivi e spazi commerciali disponibili a Trento.
        </p>
      </div>
      <span class="badge bg-primary-subtle text-primary fs-6 px-3 py-2 rounded-pill">
        {{ store.mapPins.length }} risultati
      </span>
    </div>

    <section
      v-if="recommendedEvents.length > 0"
      class="tv-card p-3 p-md-4 mb-4 border border-primary-subtle bg-primary-subtle bg-opacity-10"
      data-testid="recommended-events-section"
    >
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <div>
          <h2 class="h5 fw-bold mb-0 text-primary">
            <i class="bi bi-stars me-1" aria-hidden="true" />
            {{ isPersonalizedRecs ? "Consigliati per te" : "Pop-Up Store in evidenza a Trento" }}
          </h2>
          <p v-if="isPersonalizedRecs && matchedCategories.length > 0" class="small text-secondary mb-0">
            Basati sui tuoi interessi e preferiti: <strong>{{ matchedCategories.join(", ") }}</strong>
          </p>
          <p v-else class="small text-secondary mb-0">
            Salva eventi tra i preferiti o imposta le tue categorie nel profilo per consigli su misura.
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
              <span class="text-success fw-semibold">{{ rec.isActiveToday ? "Attivo oggi" : `Dal ${rec.startDate}` }}</span>
              <RouterLink :to="`/events/${rec.id}`" class="text-decoration-none fw-semibold">Scopri →</RouterLink>
            </div>
          </div>
        </div>
      </div>
    </section>

    <ExploreFilterBar />

    <div v-if="store.errorMessage" class="alert alert-danger" role="alert">
      {{ store.errorMessage }}
    </div>

    <div v-if="store.loading" class="tv-card p-5 text-center text-secondary">
      <div class="spinner-border text-primary mb-2" role="status" />
      <div>Caricamento catalogo in corso...</div>
    </div>

    <div v-else-if="store.mapPins.length === 0" class="tv-card p-5 text-center">
      <i class="bi bi-search fs-1 text-secondary opacity-50 d-block mb-2" aria-hidden="true" />
      <h2 class="h5 fw-bold">Nessun risultato trovato</h2>
      <p class="text-secondary mb-0">
        Prova a modificare o resettare i filtri di ricerca.
      </p>
    </div>

    <div v-else class="row g-4">
      <div
        v-for="item in store.mapPins"
        :key="`${item.kind}-${item.id}`"
        class="col-12 col-md-6 col-xl-4"
      >
        <article
          class="tv-card h-100 d-flex flex-column overflow-hidden"
          :data-testid="`explore-card-${item.kind.toLowerCase()}`"
        >
          <div
            class="bg-light d-flex align-items-center justify-content-center overflow-hidden"
            style="height: 170px"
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
              <div class="d-flex align-items-center gap-2">
                <span class="small text-secondary fw-semibold text-uppercase">
                  {{ item.category }}
                </span>
                <button
                  v-if="item.kind === 'EVENT' && authStore.isAuthenticated"
                  type="button"
                  class="btn btn-sm btn-link p-0 text-danger"
                  :aria-label="authStore.isFavoriteEvent(item.id) ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti'"
                  @click="onToggleFavorite(item.id)"
                >
                  <i class="bi" :class="authStore.isFavoriteEvent(item.id) ? 'bi-heart-fill' : 'bi-heart'" />
                </button>
              </div>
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
</template>
