<script setup lang="ts">
import { onMounted } from "vue";
import ExploreFilterBar from "@/components/explore/ExploreFilterBar.vue";
import MapPreviewCard from "@/components/map/MapPreviewCard.vue";
import TrentoMap from "@/components/map/TrentoMap.vue";
import { useExploreStore } from "@/stores/explore.store";
import type { MapPinItem } from "@/types/api.types";

const store = useExploreStore();

onMounted(() => {
  if (store.events.length === 0 && !store.loading) {
    void store.fetchExploreData();
  }
});

function handleSelectPin(pin: MapPinItem): void {
  store.selectPin(pin);
}

function handleClearSelection(): void {
  store.selectPin(null);
}
</script>

<template>
  <div class="explore-page" data-testid="explore-map-page">
    <header class="explore-header">
      <div>
        <h1>Esplora Trento Viva</h1>
        <p>
          Scopri sulla mappa i Pop-Up Store e gli eventi temporanei attivi nel centro storico.
        </p>
      </div>
      <div class="explore-stats">
        <span class="stat-badge">
          {{ store.events.length }} {{ store.events.length === 1 ? "evento attivo" : "eventi attivi" }}
        </span>
        <span v-if="store.creatorDemoMode" class="stat-badge stat-badge--space">
          {{ store.spaces.length }} {{ store.spaces.length === 1 ? "locale sfitto" : "locali sfitti" }}
        </span>
        <span v-if="store.lastFetchDurationMs !== null" class="stat-latency">
          Sync {{ store.lastFetchDurationMs }} ms
        </span>
      </div>
    </header>

    <ExploreFilterBar />

    <div v-if="store.errorMessage" class="alert-error" role="alert">
      {{ store.errorMessage }}
    </div>

    <div class="map-stage">
      <TrentoMap
        :pins="store.mapPins"
        :selected-pin-id="store.selectedPin?.id ?? null"
        :show-spaces-legend="store.creatorDemoMode && store.isDevEnvironment"
        @select-pin="handleSelectPin"
        @clear-selection="handleClearSelection"
      />
      <MapPreviewCard
        v-if="store.selectedPin"
        :pin="store.selectedPin"
        @close="handleClearSelection"
      />
    </div>
  </div>
</template>

<style scoped lang="scss">
.explore-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-end;
  gap: 12px;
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

.explore-stats {
  display: flex;
  align-items: center;
  gap: 8px;
}

.stat-badge {
  background: #fee2e2;
  color: #991b1b;
  font-weight: 600;
  font-size: 0.85rem;
  padding: 4px 10px;
  border-radius: 999px;

  &--space {
    background: #ccfbf1;
    color: #115e59;
  }
}

.stat-latency {
  font-size: 0.8rem;
  color: #64748b;
}

.map-stage {
  position: relative;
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
