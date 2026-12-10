<script setup lang="ts">
import { RouterLink, useRoute } from "vue-router";
import { useExploreStore } from "@/stores/explore.store";

const store = useExploreStore();
const route = useRoute();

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
  <section class="explore-filter-bar" aria-label="Filtri di esplorazione Trento Viva">
    <div class="filter-bar-top">
      <div class="view-switcher" role="tablist" aria-label="Modalità di visualizzazione">
        <RouterLink
          to="/"
          class="switch-btn"
          :class="{ 'switch-btn--active': route.name === 'explore-map' }"
        >
          Mappa Trento
        </RouterLink>
        <RouterLink
          to="/explore/list"
          class="switch-btn"
          :class="{ 'switch-btn--active': route.name === 'explore-list' }"
        >
          Elenco Schede ({{ store.mapPins.length }})
        </RouterLink>
      </div>

      <div v-if="store.isDevEnvironment" class="dev-role-toggle">
        <label class="toggle-label">
          <input
            type="checkbox"
            :checked="store.creatorDemoMode"
            data-testid="creator-demo-toggle"
            @change="toggleCreatorDemo"
          />
          <span>Simula Creatore (Demo Dev: mostra locali sfitti)</span>
        </label>
      </div>
    </div>

    <form class="filter-controls" @submit.prevent="applyFilters">
      <div class="filter-field">
        <label for="filter-category">Categoria</label>
        <select
          id="filter-category"
          v-model="store.filters.category"
          @change="applyFilters"
        >
          <option v-for="cat in eventCategories" :key="cat.value" :value="cat.value">
            {{ cat.label }}
          </option>
        </select>
      </div>

      <div class="filter-field">
        <label for="filter-district">Quartiere</label>
        <select
          id="filter-district"
          v-model="store.filters.district"
          @change="applyFilters"
        >
          <option v-for="dist in trentoDistricts" :key="dist.value" :value="dist.value">
            {{ dist.label }}
          </option>
        </select>
      </div>

      <div class="filter-field filter-field--checkbox">
        <label class="toggle-label">
          <input
            v-model="store.filters.todayOnly"
            type="checkbox"
            data-testid="today-only-checkbox"
            @change="applyFilters"
          />
          <span>Solo attivi oggi</span>
        </label>
      </div>

      <template v-if="store.creatorDemoMode && store.isDevEnvironment">
        <div class="filter-field filter-field--compact">
          <label for="filter-min-area">Metratura min (m²)</label>
          <input
            id="filter-min-area"
            v-model="store.filters.minArea"
            type="number"
            min="0"
            placeholder="es. 30"
            @change="applyFilters"
          />
        </div>

        <div class="filter-field filter-field--compact">
          <label for="filter-max-price">Tariffa max (€/g)</label>
          <input
            id="filter-max-price"
            v-model="store.filters.maxPrice"
            type="number"
            min="0"
            placeholder="es. 150"
            @change="applyFilters"
          />
        </div>
      </template>

      <div class="filter-actions">
        <button type="submit" class="btn-primary">Filtra</button>
        <button type="button" class="btn-secondary" @click="handleReset">Reset</button>
      </div>
    </form>
  </section>
</template>

<style scoped lang="scss">
.explore-filter-bar {
  background: #ffffff;
  border: 1px solid #d8dee9;
  border-radius: 12px;
  padding: 16px;
  margin-bottom: 16px;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.04);
}

.filter-bar-top {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  padding-bottom: 12px;
  margin-bottom: 12px;
  border-bottom: 1px solid #e2e8f0;
}

.view-switcher {
  display: inline-flex;
  background: #f1f5f9;
  padding: 4px;
  border-radius: 8px;
  gap: 4px;
}

.switch-btn {
  padding: 6px 14px;
  border-radius: 6px;
  text-decoration: none;
  font-weight: 600;
  font-size: 0.9rem;
  color: #475569;
  transition: background 0.15s ease, color 0.15s ease;

  &--active {
    background: #0f766e;
    color: #ffffff;
  }
}

.dev-role-toggle {
  background: #fef3c7;
  border: 1px solid #f59e0b;
  border-radius: 8px;
  padding: 6px 12px;
  font-size: 0.85rem;
  color: #92400e;
  font-weight: 600;
}

.filter-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 12px;
}

.filter-field {
  display: flex;
  flex-direction: column;
  gap: 4px;
  min-width: 170px;

  label {
    font-size: 0.8rem;
    font-weight: 600;
    color: #334155;
  }

  select,
  input[type="number"] {
    padding: 8px 10px;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    font-size: 0.9rem;
    background: #ffffff;
    color: #0f172a;
  }

  &--compact {
    min-width: 135px;
    max-width: 150px;
  }

  &--checkbox {
    min-width: auto;
    justify-content: center;
    padding-bottom: 6px;
  }
}

.toggle-label {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  cursor: pointer;
  font-size: 0.9rem;
  font-weight: 600;
  color: #1e293b;
}

.filter-actions {
  display: flex;
  gap: 8px;
  margin-left: auto;
}

.btn-primary,
.btn-secondary {
  padding: 8px 14px;
  border-radius: 8px;
  font-weight: 600;
  font-size: 0.9rem;
  cursor: pointer;
  border: 1px solid transparent;
}

.btn-primary {
  background: #0f766e;
  color: #ffffff;
}

.btn-secondary {
  background: #f8fafc;
  color: #334155;
  border-color: #cbd5e1;
}
</style>
