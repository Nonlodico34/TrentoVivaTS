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
  <div class="explore-list-page" data-testid="explore-list-page">
    <header class="explore-header">
      <div>
        <h1>Catalogo Eventi e Pop-Up Attivi</h1>
        <p>
          Vista elenco sincronizzata con i filtri della mappa di Trento.
        </p>
      </div>
    </header>

    <ExploreFilterBar />

    <div v-if="store.errorMessage" class="alert-error" role="alert">
      {{ store.errorMessage }}
    </div>

    <div v-if="store.loading" class="empty-state">
      Caricamento catalogo in corso...
    </div>

    <div v-else-if="store.mapPins.length === 0" class="empty-state">
      Nessun evento o locale trovato con i filtri selezionati. Prova a modificare o resettare i filtri.
    </div>

    <div v-else class="cards-grid">
      <article
        v-for="item in store.mapPins"
        :key="`${item.kind}-${item.id}`"
        class="explore-card"
        :data-testid="`explore-card-${item.kind.toLowerCase()}`"
      >
        <div class="card-top">
          <span
            class="kind-pill"
            :class="item.kind === 'EVENT' ? 'kind-pill--event' : 'kind-pill--space'"
          >
            {{ item.kind === "EVENT" ? "Pop-Up / Evento" : "Locale Sfitto" }}
          </span>
          <span class="category-label">{{ item.category }}</span>
        </div>

        <h2 class="card-title">{{ item.title }}</h2>
        <p class="card-address">{{ item.address }} ({{ item.district }})</p>

        <div class="card-meta">
          <span>{{ item.metaPrimary }}</span>
          <span>{{ item.metaSecondary }}</span>
        </div>

        <div class="card-footer">
          <span class="status-note">{{ item.badgeText }}</span>
          <RouterLink :to="item.detailRoute" class="detail-link">
            Vedi scheda →
          </RouterLink>
        </div>
      </article>
    </div>
  </div>
</template>

<style scoped lang="scss">
.explore-header {
  margin-bottom: 14px;

  h1 {
    margin: 0 0 4px;
    font-size: 1.65rem;
    color: #0f172a;
  }

  p {
    margin: 0;
    color: #475569;
  }
}

.cards-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 16px;
}

.explore-card {
  background: #ffffff;
  border: 1px solid #d8dee9;
  border-radius: 12px;
  padding: 16px;
  display: flex;
  flex-direction: column;
  gap: 10px;
  box-shadow: 0 2px 6px rgba(15, 23, 42, 0.04);
}

.card-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.kind-pill {
  font-size: 0.78rem;
  font-weight: 700;
  padding: 3px 9px;
  border-radius: 999px;

  &--event {
    background: #fee2e2;
    color: #991b1b;
  }

  &--space {
    background: #ccfbf1;
    color: #115e59;
  }
}

.category-label {
  font-size: 0.78rem;
  font-weight: 600;
  color: #64748b;
  text-transform: uppercase;
}

.card-title {
  margin: 0;
  font-size: 1.1rem;
  color: #0f172a;
}

.card-address {
  margin: 0;
  font-size: 0.9rem;
  color: #475569;
}

.card-meta {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 8px;
  font-size: 0.85rem;
  color: #334155;
  background: #f8fafc;
  padding: 8px 10px;
  border-radius: 8px;
}

.card-footer {
  margin-top: auto;
  padding-top: 8px;
  border-top: 1px solid #e2e8f0;
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.status-note {
  font-size: 0.82rem;
  font-weight: 600;
  color: #0f766e;
}

.detail-link {
  text-decoration: none;
  font-weight: 700;
  font-size: 0.9rem;
  color: #0f766e;
}

.empty-state {
  background: #ffffff;
  border: 1px dashed #cbd5e1;
  border-radius: 12px;
  padding: 32px;
  text-align: center;
  color: #475569;
}

.alert-error {
  background: #fef2f2;
  border: 1px solid #fca5a5;
  color: #991b1b;
  padding: 12px 14px;
  border-radius: 8px;
  margin-bottom: 12px;
}
</style>
