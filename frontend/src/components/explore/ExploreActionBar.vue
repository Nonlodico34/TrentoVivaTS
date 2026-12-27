<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import { RouterLink } from "vue-router";
import { useExploreStore, type QuickKindFilter } from "@/stores/explore.store";

defineProps<{
  mode: "map" | "list";
}>();

const store = useExploreStore();
const showMobileFilters = ref<boolean>(false);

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
  { value: "Piedicastello", label: "Piedicastello" },
  { value: "San Giuseppe", label: "San Giuseppe" },
  { value: "Bolghera", label: "Bolghera" },
  { value: "Cristo Re", label: "Cristo Re" },
  { value: "Clarina", label: "Clarina" }
];

let debounceTimer: ReturnType<typeof setTimeout> | null = null;

const hasActiveFilters = computed<boolean>(
  () => store.activeFilterCount > 0 || store.searchQuery.trim().length > 0
);

function setKind(kind: QuickKindFilter): void {
  if (store.quickKind === kind) return;
  store.quickKind = kind;
  store.selectPin(null);
}

function applyFilters(): void {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  void store.fetchExploreData();
}

function applyFiltersDebounced(): void {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
  }
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void store.fetchExploreData();
  }, 300);
}

function handleReset(): void {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  store.resetFilters();
  void store.fetchExploreData();
}

onBeforeUnmount(() => {
  if (debounceTimer) {
    clearTimeout(debounceTimer);
  }
});
</script>

<template>
  <div class="tv-action-bar bg-white border-bottom" aria-label="Barra filtri e modalità di esplorazione">
    <div class="d-flex align-items-center justify-content-between gap-2 gap-lg-3 px-2 px-sm-3 px-lg-4 py-2">
      <!-- ZONA SINISTRA: Segmented Control Eventi / Locali -->
      <div class="d-flex align-items-center flex-shrink-0">
        <div
          v-if="store.canViewSpaces"
          class="tv-segmented"
          role="tablist"
          aria-label="Tipo di contenuto"
        >
          <button
            type="button"
            role="tab"
            :aria-selected="store.quickKind === 'EVENT'"
            class="tv-seg-btn"
            :class="{ 'tv-seg-active': store.quickKind === 'EVENT' }"
            @click="setKind('EVENT')"
          >
            <span>Eventi</span>
            <span class="tv-seg-count">{{ store.events.length }}</span>
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="store.quickKind === 'SPACE'"
            class="tv-seg-btn"
            :class="{ 'tv-seg-active': store.quickKind === 'SPACE' }"
            @click="setKind('SPACE')"
          >
            <span>Locali</span>
            <span class="tv-seg-count">{{ store.spaces.length }}</span>
          </button>
        </div>

        <div v-else class="d-inline-flex align-items-center gap-2 fw-semibold small text-dark px-1">
          <i class="bi bi-calendar-event text-primary" aria-hidden="true" />
          <span>Eventi</span>
          <span class="text-secondary fw-normal">({{ store.events.length }})</span>
        </div>
      </div>

      <!-- ZONA CENTRALE (Desktop): Filtri contestuali inline -->
      <div class="d-none d-lg-flex align-items-center gap-2 flex-grow-1 min-w-0">
        <!-- Quartiere (sempre presente) -->
        <div class="tv-inline-field" :class="{ 'tv-field-active': Boolean(store.filters.district) }">
          <i class="bi bi-geo-alt tv-field-icon" aria-hidden="true" />
          <select
            id="action-filter-district"
            v-model="store.filters.district"
            class="form-select form-select-sm tv-inline-select"
            aria-label="Filtra per quartiere"
            @change="applyFilters"
          >
            <option v-for="dist in trentoDistricts" :key="dist.value" :value="dist.value">
              {{ dist.label }}
            </option>
          </select>
        </div>

        <!-- Filtri specifici EVENTI -->
        <template v-if="store.quickKind === 'EVENT'">
          <div class="tv-inline-field" :class="{ 'tv-field-active': Boolean(store.filters.category) }">
            <i class="bi bi-tag tv-field-icon" aria-hidden="true" />
            <select
              id="action-filter-category"
              v-model="store.filters.category"
              class="form-select form-select-sm tv-inline-select"
              aria-label="Filtra per categoria"
              @change="applyFilters"
            >
              <option v-for="cat in eventCategories" :key="cat.value" :value="cat.value">
                {{ cat.label }}
              </option>
            </select>
          </div>

          <label
            class="tv-switch-wrap d-inline-flex align-items-center gap-2 mb-0 user-select-none"
            :class="{ 'tv-field-active': store.filters.todayOnly }"
            for="action-filter-today-desktop"
          >
            <span class="form-check form-switch m-0 p-0 d-inline-flex align-items-center">
              <input
                id="action-filter-today-desktop"
                v-model="store.filters.todayOnly"
                type="checkbox"
                role="switch"
                class="form-check-input m-0"
                data-testid="today-only-checkbox"
                @change="applyFilters"
              />
            </span>
            <span class="small fw-medium text-nowrap">Solo oggi</span>
          </label>
        </template>

        <!-- Filtri specifici LOCALI -->
        <template v-else-if="store.canViewSpaces">
          <div
            class="input-group input-group-sm tv-inline-number"
            :class="{ 'tv-field-active': Boolean(store.filters.minArea) }"
          >
            <label for="action-filter-min-area" class="input-group-text tv-input-addon mb-0">
              <i class="bi bi-arrows-angle-expand me-1" aria-hidden="true" />
              <span>Metratura min</span>
            </label>
            <input
              id="action-filter-min-area"
              v-model="store.filters.minArea"
              type="number"
              min="0"
              class="form-control tv-number-input"
              placeholder="0"
              @input="applyFiltersDebounced"
            />
            <span class="input-group-text tv-input-unit">m²</span>
          </div>

          <div
            class="input-group input-group-sm tv-inline-number"
            :class="{ 'tv-field-active': Boolean(store.filters.maxPrice) }"
          >
            <label for="action-filter-max-price" class="input-group-text tv-input-addon mb-0">
              <i class="bi bi-cash-coin me-1" aria-hidden="true" />
              <span>Tariffa max</span>
            </label>
            <input
              id="action-filter-max-price"
              v-model="store.filters.maxPrice"
              type="number"
              min="0"
              class="form-control tv-number-input"
              placeholder="∞"
              @input="applyFiltersDebounced"
            />
            <span class="input-group-text tv-input-unit">€/g</span>
          </div>
        </template>

        <!-- Reset discreto solo se almeno un filtro è attivo -->
        <button
          v-if="hasActiveFilters"
          type="button"
          class="btn btn-link btn-sm text-secondary text-decoration-none px-2 d-inline-flex align-items-center gap-1 flex-shrink-0 tv-reset-btn"
          @click="handleReset"
        >
          <i class="bi bi-arrow-counterclockwise" aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>

      <!-- ZONA DESTRA: Toggle filtri (Mobile) / Segmented Control Mappa-Griglia (Desktop) -->
      <div class="d-flex align-items-center gap-2 flex-shrink-0">
        <!-- Mobile Filter Trigger -->
        <button
          type="button"
          class="btn btn-sm d-inline-flex d-lg-none align-items-center gap-1 rounded-3 px-2 px-sm-3"
          :class="showMobileFilters || store.activeFilterCount > 0 ? 'btn-primary' : 'btn-outline-secondary'"
          :aria-expanded="showMobileFilters"
          aria-label="Filtri"
          @click="showMobileFilters = !showMobileFilters"
        >
          <i class="bi bi-sliders" aria-hidden="true" />
          <span>Filtri</span>
          <span
            v-if="store.activeFilterCount > 0"
            class="tv-mobile-count"
          >
            {{ store.activeFilterCount }}
          </span>
        </button>

        <!-- Desktop View Switcher (Segmented Control) -->
        <div
          class="tv-segmented d-none d-lg-inline-flex"
          role="group"
          aria-label="Modalità di visualizzazione"
        >
          <span
            v-if="mode === 'map'"
            class="tv-seg-btn tv-seg-active"
            aria-current="page"
          >
            <i class="bi bi-map" aria-hidden="true" />
            <span>Mappa</span>
          </span>
          <RouterLink
            v-else
            to="/"
            class="tv-seg-btn text-decoration-none"
          >
            <i class="bi bi-map" aria-hidden="true" />
            <span>Mappa</span>
          </RouterLink>

          <span
            v-if="mode === 'list'"
            class="tv-seg-btn tv-seg-active"
            aria-current="page"
          >
            <i class="bi bi-grid" aria-hidden="true" />
            <span>Griglia</span>
          </span>
          <RouterLink
            v-else
            to="/explore"
            class="tv-seg-btn text-decoration-none"
          >
            <i class="bi bi-grid" aria-hidden="true" />
            <span>Griglia</span>
          </RouterLink>
        </div>
      </div>
    </div>

    <!-- PANNELLO FILTRI MOBILE (< lg) -->
    <div v-if="showMobileFilters" class="d-lg-none bg-light border-top px-3 py-3">
      <div class="row g-2 align-items-end">
        <div class="col-12 col-sm-6">
          <label for="mobile-filter-district" class="form-label small fw-semibold mb-1">Quartiere</label>
          <select
            id="mobile-filter-district"
            v-model="store.filters.district"
            class="form-select form-select-sm bg-white"
            @change="applyFilters"
          >
            <option v-for="dist in trentoDistricts" :key="dist.value" :value="dist.value">
              {{ dist.label }}
            </option>
          </select>
        </div>

        <template v-if="store.quickKind === 'EVENT'">
          <div class="col-12 col-sm-6">
            <label for="mobile-filter-category" class="form-label small fw-semibold mb-1">Categoria</label>
            <select
              id="mobile-filter-category"
              v-model="store.filters.category"
              class="form-select form-select-sm bg-white"
              @change="applyFilters"
            >
              <option v-for="cat in eventCategories" :key="cat.value" :value="cat.value">
                {{ cat.label }}
              </option>
            </select>
          </div>

          <div class="col-12 d-flex align-items-center justify-content-between pt-1">
            <label class="form-check form-switch d-inline-flex align-items-center gap-2 mb-0">
              <input
                v-model="store.filters.todayOnly"
                type="checkbox"
                role="switch"
                class="form-check-input"
                @change="applyFilters"
              />
              <span class="small fw-medium">Solo attivi oggi</span>
            </label>

            <button
              v-if="hasActiveFilters"
              type="button"
              class="btn btn-link btn-sm text-secondary text-decoration-none p-0"
              @click="handleReset"
            >
              <i class="bi bi-arrow-counterclockwise me-1" aria-hidden="true" />Reset
            </button>
          </div>
        </template>

        <template v-else-if="store.canViewSpaces">
          <div class="col-6 col-sm-3">
            <label for="mobile-filter-min-area" class="form-label small fw-semibold mb-1">Metratura min (m²)</label>
            <input
              id="mobile-filter-min-area"
              v-model="store.filters.minArea"
              type="number"
              min="0"
              class="form-control form-control-sm bg-white"
              placeholder="0"
              @input="applyFiltersDebounced"
            />
          </div>

          <div class="col-6 col-sm-3">
            <label for="mobile-filter-max-price" class="form-label small fw-semibold mb-1">Tariffa max (€/g)</label>
            <input
              id="mobile-filter-max-price"
              v-model="store.filters.maxPrice"
              type="number"
              min="0"
              class="form-control form-control-sm bg-white"
              placeholder="∞"
              @input="applyFiltersDebounced"
            />
          </div>

          <div v-if="hasActiveFilters" class="col-12 d-flex justify-content-end pt-1">
            <button
              type="button"
              class="btn btn-link btn-sm text-secondary text-decoration-none p-0"
              @click="handleReset"
            >
              <i class="bi bi-arrow-counterclockwise me-1" aria-hidden="true" />Reset
            </button>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.tv-action-bar {
  position: relative;
  z-index: 15;
}

/* Segmented Control (Tab & Switch esclusivi) */
.tv-segmented {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  padding: 3px;
  background-color: #e9eeee;
  border: 1px solid #d5dddd;
  border-radius: 10px;
}

.tv-seg-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 5px 12px;
  border: 1px solid transparent;
  border-radius: 7px;
  background: transparent;
  color: #5c6670;
  font-size: 0.84rem;
  font-weight: 500;
  line-height: 1.2;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
  white-space: nowrap;
}

.tv-seg-btn:hover {
  color: #1f2937;
}

.tv-seg-active {
  background-color: #ffffff;
  color: #111827;
  font-weight: 600;
  border-color: rgba(15, 23, 42, 0.08);
  box-shadow: 0 1px 2px rgba(15, 23, 42, 0.08);
}

.tv-seg-count {
  font-size: 0.75rem;
  font-weight: 600;
  color: #6c757d;
}

.tv-seg-active .tv-seg-count {
  color: var(--tv-primary, #3B6666);
}

/* Select inline con icona */
.tv-inline-field {
  position: relative;
  display: inline-flex;
  align-items: center;
  min-width: 165px;
  max-width: 210px;
}

.tv-field-icon {
  position: absolute;
  left: 10px;
  font-size: 0.82rem;
  color: #6c757d;
  pointer-events: none;
  z-index: 2;
}

.tv-inline-select {
  padding-left: 2rem;
  border-radius: 8px;
  border-color: #dee2e6;
  background-color: #ffffff;
  font-size: 0.84rem;
  height: 34px;
}

/* Input numerici compatti (Min m² / Max €/g) */
.tv-inline-number {
  width: auto;
  flex-wrap: nowrap;
}

.tv-input-addon,
.tv-input-unit {
  background-color: #f8f9fa;
  border-color: #dee2e6;
  color: #6c757d;
  font-size: 0.78rem;
  font-weight: 500;
  padding-inline: 8px;
}

.tv-input-addon {
  border-top-left-radius: 8px;
  border-bottom-left-radius: 8px;
  cursor: pointer;
}

.tv-input-unit {
  border-top-right-radius: 8px;
  border-bottom-right-radius: 8px;
}

.tv-number-input {
  border-color: #dee2e6;
  font-size: 0.84rem;
  height: 34px;
  width: 72px;
  flex: 0 0 72px;
  text-align: right;
}

/* Toggle switch "Solo oggi" */
.tv-switch-wrap {
  height: 34px;
  padding: 0 11px;
  border: 1px solid #dee2e6;
  border-radius: 8px;
  background-color: #ffffff;
  color: #374151;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;
}

.tv-switch-wrap:hover {
  border-color: #adb5bd;
}

/* Evidenziazione sobria quando un filtro è attivo */
.tv-field-active .tv-inline-select,
.tv-field-active .tv-number-input,
.tv-field-active .tv-input-addon,
.tv-field-active .tv-input-unit,
.tv-switch-wrap.tv-field-active {
  border-color: var(--tv-primary, #3B6666);
}

.tv-field-active .tv-field-icon,
.tv-switch-wrap.tv-field-active {
  color: var(--tv-primary, #3B6666);
}

.tv-switch-wrap.tv-field-active {
  background-color: rgba(59, 102, 102, 0.07);
}

.tv-reset-btn:hover {
  color: #111827 !important;
}

.tv-mobile-count {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 18px;
  height: 18px;
  padding: 0 5px;
  border-radius: 6px;
  background-color: rgba(255, 255, 255, 0.25);
  font-size: 0.74rem;
  font-weight: 700;
}
</style>