<script setup lang="ts">
import { onMounted } from "vue";
import { RouterLink } from "vue-router";
import ExploreFilterBar from "@/components/explore/ExploreFilterBar.vue";
import { useExploreStore } from "@/stores/explore.store";

const store = useExploreStore();

onMounted(() => {
  if (store.events.length === 0 && !store.loading) {
    void store.fetchExploreData();
  }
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
</template>
