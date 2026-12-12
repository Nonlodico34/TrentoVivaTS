<script setup lang="ts">
import { useExploreStore } from "@/stores/explore.store";

const store = useExploreStore();

const eventCategories = [
  { value: "", label: "Tutte le categorie" },
  { value: "ARTIGIANATO", label: "Artigianato" },
  { value: "DESIGN", label: "Design" },
  { value: "CULTURA", label: "Cultura" },
  { value: "FOOD", label: "Food & Degustazioni" },
  { value: "RETAIL", label: "Retail & Pop-Up" }
];

const trentoDistricts = [
  { value: "", label: "Tutti i quartieri" },
  { value: "Centro Storico", label: "Centro Storico" },
  { value: "San Martino", label: "San Martino" },
  { value: "Le Albere", label: "Le Albere" },
  { value: "Piedicastello", label: "Piedicastello" }
];

function applyFilters(): void {
  void store.fetchExploreData();
}

function handleReset(): void {
  store.resetFilters();
  void store.fetchExploreData();
}

function toggleCreatorDemo(event: Event): void {
  const checked = (event.target as HTMLInputElement).checked;
  store.setCreatorDemoMode(checked);
  void store.fetchExploreData();
}
</script>

<template>
  <section class="tv-card p-3 p-md-4 mb-4" aria-label="Filtri di esplorazione Trento Viva">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 pb-3 mb-3 border-bottom">
      <div class="d-flex flex-wrap align-items-center gap-2">
        <button
          type="button"
          class="tv-pill-filter btn-sm"
          :class="{ active: store.filters.todayOnly }"
          @click="
            store.filters.todayOnly = !store.filters.todayOnly;
            applyFilters();
          "
        >
          <i class="bi bi-calendar-event me-1" aria-hidden="true" /> Solo attivi oggi
        </button>

        <label class="form-check-label d-inline-flex align-items-center gap-2 small text-secondary ms-1">
          <input
            v-model="store.filters.todayOnly"
            type="checkbox"
            class="form-check-input mt-0"
            data-testid="today-only-checkbox"
            @change="applyFilters"
          />
          <span>Filtro oggi</span>
        </label>
      </div>

      <div
        v-if="store.isDevEnvironment"
        class="badge bg-warning-subtle text-warning-emphasis border border-warning-subtle px-3 py-2 rounded-pill"
      >
        <label class="d-inline-flex align-items-center gap-2 mb-0" style="cursor: pointer">
          <input
            type="checkbox"
            class="form-check-input mt-0"
            :checked="store.creatorDemoMode"
            data-testid="creator-demo-toggle"
            @change="toggleCreatorDemo"
          />
          <span>Simula Creatore (Demo Dev: mostra locali sfitti)</span>
        </label>
      </div>
    </div>

    <form class="row g-3 align-items-end" @submit.prevent="applyFilters">
      <div class="col-12 col-md-4 col-lg-3">
        <label for="filter-category" class="form-label small fw-semibold mb-1">Categoria</label>
        <select
          id="filter-category"
          v-model="store.filters.category"
          class="form-select form-select-sm"
          @change="applyFilters"
        >
          <option v-for="cat in eventCategories" :key="cat.value" :value="cat.value">
            {{ cat.label }}
          </option>
        </select>
      </div>

      <div class="col-12 col-md-4 col-lg-3">
        <label for="filter-district" class="form-label small fw-semibold mb-1">Quartiere</label>
        <select
          id="filter-district"
          v-model="store.filters.district"
          class="form-select form-select-sm"
          @change="applyFilters"
        >
          <option v-for="dist in trentoDistricts" :key="dist.value" :value="dist.value">
            {{ dist.label }}
          </option>
        </select>
      </div>

      <template v-if="store.canViewSpaces">
        <div class="col-6 col-md-2">
          <label for="filter-min-area" class="form-label small fw-semibold mb-1">Metratura min (m²)</label>
          <input
            id="filter-min-area"
            v-model="store.filters.minArea"
            type="number"
            min="0"
            class="form-control form-control-sm"
            placeholder="es. 30"
            @change="applyFilters"
          />
        </div>

        <div class="col-6 col-md-2">
          <label for="filter-max-price" class="form-label small fw-semibold mb-1">Tariffa max (€/g)</label>
          <input
            id="filter-max-price"
            v-model="store.filters.maxPrice"
            type="number"
            min="0"
            class="form-control form-control-sm"
            placeholder="es. 150"
            @change="applyFilters"
          />
        </div>
      </template>

      <div class="col-12 col-lg-auto ms-lg-auto d-flex gap-2">
        <button type="submit" class="btn btn-primary btn-sm px-3">
          <i class="bi bi-funnel me-1" aria-hidden="true" /> Filtra
        </button>
        <button type="button" class="btn btn-outline-secondary btn-sm px-3" @click="handleReset">
          Reset
        </button>
      </div>
    </form>
  </section>
</template>
