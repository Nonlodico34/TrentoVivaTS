<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import TrentoMap from "@/components/map/TrentoMap.vue";
import { useToastStore } from "@/stores/toast.store";
import { HttpClientError, httpClient } from "@/services/httpClient";
import { getCategoryLabel } from "@/utils/statusLabels";
import type { MapPinItem, MunicipalityDashboardResponse } from "@/types/api.types";

const dashboard = ref<MunicipalityDashboardResponse | null>(null);
const loading = ref<boolean>(true);
const exporting = ref<boolean>(false);
const toastStore = useToastStore();
const errorMessage = ref<string | null>(null);

watch(errorMessage, (msg) => {
  if (!msg) return;
  toastStore.error(msg);
  errorMessage.value = null;
});

const fromDate = ref<string>("");
const toDate = ref<string>("");
const selectedDistrict = ref<string>("");
const selectedCategory = ref<string>("");

const fallbackDistricts = [
  "Centro Storico",
  "San Martino",
  "Piedicastello",
  "Cristo Re",
  "Bolghera",
  "Solteri"
];

const districtOptions = computed<string[]>(() => {
  const dynamic = dashboard.value?.availableDistricts ?? [];
  return dynamic.length > 0 ? dynamic : fallbackDistricts;
});

const categoryOptions = computed<string[]>(() => dashboard.value?.availableCategories ?? []);

const maxTimelineBookedDays = computed<number>(() => {
  const rows = dashboard.value?.timeline ?? [];
  return rows.reduce((max, item) => Math.max(max, item.bookedDays), 0) || 1;
});

const popupMapPins = computed<MapPinItem[]>(() =>
  (dashboard.value?.popupDensityPoints ?? []).map((pt, idx) => ({
    id: `popup-${idx}`,
    kind: "EVENT",
    title: pt.title,
    subtitle: pt.district,
    category: pt.category,
    address: pt.district,
    district: pt.district,
    latitude: pt.lat,
    longitude: pt.lng,
    badgeText: getCategoryLabel(pt.category),
    coverImageUrl: null,
    detailRoute: "/events",
    metaPrimary: getCategoryLabel(pt.category),
    metaSecondary: pt.district
  }))
);

function formatPercent(val: number | null | undefined): string {
  if (val === null || val === undefined) return "N/D";
  return `${val.toLocaleString("it-IT", { maximumFractionDigits: 1 })}%`;
}

function formatDays(val: number | null | undefined): string {
  if (val === null || val === undefined) return "N/D";
  return `${val.toLocaleString("it-IT", { maximumFractionDigits: 1 })} gg`;
}

function formatEuro(val: number | null | undefined): string {
  if (val === null || val === undefined) return "N/D";
  return `€ ${val.toLocaleString("it-IT", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

function formatPeriodLabel(ym: string): string {
  const [y, m] = ym.split("-").map(Number);
  if (!y || !m) return ym;
  const d = new Date(Date.UTC(y, m - 1, 1));
  return d.toLocaleDateString("it-IT", { month: "short", year: "numeric", timeZone: "UTC" });
}

function toIsoDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function applyPresetDays(daysBack: number, daysForward = 30): void {
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - daysBack));
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + daysForward));
  fromDate.value = toIsoDate(start);
  toDate.value = toIsoDate(end);
  void loadDashboard();
}

function currentQuery() {
  return {
    from: fromDate.value || undefined,
    to: toDate.value || undefined,
    district: selectedDistrict.value || undefined,
    category: selectedCategory.value || undefined
  };
}

async function loadDashboard(): Promise<void> {
  loading.value = true;
  errorMessage.value = null;
  try {
    const data = await httpClient.get<MunicipalityDashboardResponse>("/api/v1/municipality/dashboard", {
      query: currentQuery()
    });
    dashboard.value = data;
    if (!fromDate.value) fromDate.value = data.filters.from;
    if (!toDate.value) toDate.value = data.filters.to;
  } catch (err) {
    dashboard.value = null;
    errorMessage.value =
      err instanceof HttpClientError
        ? err.message
        : "Impossibile caricare il cruscotto analitico del Comune.";
  } finally {
    loading.value = false;
  }
}

async function handleExport(format: "csv" | "json"): Promise<void> {
  if (exporting.value) return;
  exporting.value = true;
  errorMessage.value = null;
  try {
    const blob = await httpClient.downloadBlob("/api/v1/municipality/dashboard/export", {
      query: { ...currentQuery(), format }
    });
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `trentoviva-analytics-${stamp}.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  } catch (err) {
    errorMessage.value =
      err instanceof HttpClientError ? err.message : "Errore durante l'esportazione dei dati.";
  } finally {
    exporting.value = false;
  }
}

function handleResetFilters(): void {
  fromDate.value = "";
  toDate.value = "";
  selectedDistrict.value = "";
  selectedCategory.value = "";
  void loadDashboard();
}

onMounted(() => {
  void loadDashboard();
});
</script>

<template>
  <div data-testid="municipality-dashboard-page">
    <header class="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-4">
      <div>
        <span class="tv-eyebrow d-inline-block mb-1">
          Osservatorio Urbano • Sola Lettura (GDPR Anonimizzato)
        </span>
        <h1 class="h2 fw-bold mb-1">Cruscotto Analitico — Comune di Trento</h1>
        <p class="text-secondary mb-0">
          Monitoraggio rigenerazione commerciale, superfici riattivate, occupazione e distribuzioni per zona e categoria.
        </p>
      </div>

      <div class="d-flex flex-wrap gap-2">
        <button
          type="button"
          class="btn btn-outline-primary"
          data-testid="export-csv-btn"
          :disabled="exporting || loading"
          @click="handleExport('csv')"
        >
          <i class="bi bi-filetype-csv me-1" /> Esporta CSV completo
        </button>
        <button
          type="button"
          class="btn btn-primary"
          data-testid="export-json-btn"
          :disabled="exporting || loading"
          @click="handleExport('json')"
        >
          <i class="bi bi-filetype-json me-1" /> Esporta JSON completo
        </button>
      </div>
    </header>

    <section class="tv-card p-3 p-md-4 mb-4">
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <span class="small fw-semibold text-secondary">Filtri periodo e territorio</span>
        <div class="d-flex flex-wrap gap-1">
          <button type="button" class="btn btn-sm btn-outline-secondary" @click="applyPresetDays(30, 15)">
            Ultimi 30 gg
          </button>
          <button type="button" class="btn btn-sm btn-outline-secondary" @click="applyPresetDays(90, 30)">
            Ultimi 90 gg
          </button>
          <button type="button" class="btn btn-sm btn-outline-secondary" @click="applyPresetDays(365, 30)">
            Ultimo anno
          </button>
        </div>
      </div>

      <form class="row g-3 align-items-end" @submit.prevent="loadDashboard">
        <div class="col-12 col-sm-6 col-lg-2">
          <label class="form-label small fw-semibold">Dal</label>
          <input v-model="fromDate" type="date" class="form-control" />
        </div>
        <div class="col-12 col-sm-6 col-lg-2">
          <label class="form-label small fw-semibold">Al</label>
          <input v-model="toDate" type="date" class="form-control" />
        </div>
        <div class="col-12 col-sm-6 col-lg-3">
          <label class="form-label small fw-semibold">Quartiere / Zona</label>
          <select v-model="selectedDistrict" class="form-select">
            <option value="">Tutti i quartieri</option>
            <option v-for="d in districtOptions" :key="d" :value="d">{{ d }}</option>
          </select>
        </div>
        <div class="col-12 col-sm-6 col-lg-3">
          <label class="form-label small fw-semibold">Categoria Pop-Up</label>
          <select v-model="selectedCategory" class="form-select">
            <option value="">Tutte le categorie</option>
            <option v-for="c in categoryOptions" :key="c" :value="c">{{ getCategoryLabel(c) }}</option>
          </select>
        </div>
        <div class="col-12 col-lg-2 d-flex gap-2">
          <button type="submit" class="btn btn-primary flex-grow-1" :disabled="loading">
            Applica
          </button>
          <button type="button" class="btn btn-outline-secondary" @click="handleResetFilters">
            Reset
          </button>
        </div>
      </form>
    </section>

    <div v-if="loading" class="tv-card p-5 text-center text-secondary">
      <div class="spinner-border text-primary mb-2" role="status" />
      <div>Elaborazione indicatori territoriali anonimizzati...</div>
    </div>

    <template v-else-if="dashboard">
      <!-- 6 KPI principali -->
      <section class="row g-3 mb-4" data-testid="municipality-kpis">
        <div class="col-12 col-sm-6 col-xl-4">
          <div class="tv-card p-4 h-100">
            <div class="small text-secondary mb-1">Locali Riattivati nel Periodo</div>
            <div class="d-flex align-items-baseline justify-content-between gap-2">
              <div class="fs-3 fw-bold text-primary">{{ dashboard.kpis.reactivatedSpacesCount }}</div>
              <span class="tv-meta-tag tv-meta-tag--primary">
                {{ formatPercent(dashboard.kpis.reactivationRatePercent) }}
              </span>
            </div>
            <div class="small text-muted mt-1">
              su {{ dashboard.kpis.totalApprovedSpaces }} locali approvati
            </div>
          </div>
        </div>

        <div class="col-12 col-sm-6 col-xl-4">
          <div class="tv-card p-4 h-100">
            <div class="small text-secondary mb-1">Indice di Occupazione</div>
            <div class="fs-3 fw-bold text-success">
              {{ formatPercent(dashboard.kpis.occupancyRatePercent) }}
            </div>
            <div class="small text-muted mt-1">
              {{ dashboard.kpis.totalBookedDays }} gg prenotati su finestra di {{ dashboard.kpis.periodDays }} gg
            </div>
          </div>
        </div>

        <div class="col-12 col-sm-6 col-xl-4">
          <div class="tv-card p-4 h-100">
            <div class="small text-secondary mb-1">Superficie Commerciale Riattivata</div>
            <div class="fs-3 fw-bold text-dark">
              {{ dashboard.kpis.reactivatedAreaSqm.toLocaleString("it-IT") }} m²
            </div>
            <div class="small text-muted mt-1">
              su {{ dashboard.kpis.totalApprovedAreaSqm.toLocaleString("it-IT") }} m² censiti approvati
            </div>
          </div>
        </div>

        <div class="col-12 col-sm-6 col-xl-4">
          <div class="tv-card p-4 h-100">
            <div class="small text-secondary mb-1">Pop-Up & Eventi Pubblici</div>
            <div class="fs-3 fw-bold text-dark">{{ dashboard.kpis.activeOrScheduledPopupsCount }}</div>
            <div class="small text-muted mt-1">
              {{ dashboard.kpis.totalBookingsCount }} affitti confermati nel periodo
            </div>
          </div>
        </div>

        <div class="col-12 col-sm-6 col-xl-4">
          <div class="tv-card p-4 h-100">
            <div class="small text-secondary mb-1">Durata Media Affitto Flash</div>
            <div class="fs-3 fw-bold text-dark">
              {{ formatDays(dashboard.kpis.averageBookingDurationDays) }}
            </div>
            <div class="small text-muted mt-1">finestra contrattuale consentita 1–30 giorni</div>
          </div>
        </div>

        <div class="col-12 col-sm-6 col-xl-4">
          <div class="tv-card p-4 h-100">
            <div class="small text-secondary mb-1">Tariffa Media Giornaliera</div>
            <div class="fs-3 fw-bold text-dark">
              {{ formatEuro(dashboard.kpis.averageDailyRateEur) }}
            </div>
            <div class="small text-muted mt-1">media sui locali approvati nel filtro attivo</div>
          </div>
        </div>
      </section>

      <!-- Vitalità per Quartiere -->
      <section class="tv-card p-4 mb-4">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <h2 class="h5 fw-bold mb-0">Vitalità e Occupazione per Quartiere / Zona</h2>
          <span class="small text-secondary">
            {{ dashboard.byDistrict.length }} zone rilevate
          </span>
        </div>
        <div v-if="dashboard.byDistrict.length === 0" class="text-secondary small">
          Nessun dato disponibile per i filtri selezionati.
        </div>
        <div v-else class="table-responsive">
          <table class="table table-sm align-middle mb-0">
            <thead>
              <tr class="text-secondary small">
                <th>Quartiere</th>
                <th class="text-end">Approvati</th>
                <th class="text-end">Riattivati</th>
                <th class="text-end">Tasso Riatt.</th>
                <th class="text-end">Affitti</th>
                <th class="text-end">Pop-Up</th>
                <th class="text-end">Giorni Occ.</th>
                <th class="text-end">Occupazione</th>
                <th class="text-end">Superficie</th>
                <th class="text-end">Tariffa Media</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in dashboard.byDistrict" :key="row.district">
                <td class="fw-semibold">{{ row.district }}</td>
                <td class="text-end">{{ row.approvedSpaces }}</td>
                <td class="text-end text-primary fw-semibold">{{ row.reactivatedSpaces }}</td>
                <td class="text-end">{{ formatPercent(row.reactivationRatePercent) }}</td>
                <td class="text-end">{{ row.bookingsCount }}</td>
                <td class="text-end">{{ row.popupsCount }}</td>
                <td class="text-end fw-semibold">{{ row.bookedDays }}</td>
                <td class="text-end text-success fw-bold">{{ formatPercent(row.occupancyRatePercent) }}</td>
                <td class="text-end">{{ row.totalAreaSqm.toLocaleString("it-IT") }} m²</td>
                <td class="text-end">{{ formatEuro(row.avgDailyRateEur) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>

      <!-- Distribuzioni: Categorie e Fasce di Durata -->
      <div class="row g-4 mb-4">
        <div class="col-12 col-lg-6">
          <section class="tv-card p-4 h-100">
            <h2 class="h5 fw-bold mb-3">Distribuzione Pop-Up per Categoria</h2>
            <div v-if="dashboard.byCategory.length === 0" class="text-secondary small">
              Nessun pop-up registrato nel periodo.
            </div>
            <div v-else class="d-flex flex-column gap-3">
              <div v-for="cat in dashboard.byCategory" :key="cat.category">
                <div class="d-flex justify-content-between small mb-1">
                  <span class="fw-semibold">{{ getCategoryLabel(cat.category) }}</span>
                  <span class="text-secondary">
                    {{ cat.popupsCount }} ({{ cat.sharePercent.toLocaleString("it-IT") }}%)
                  </span>
                </div>
                <div class="progress" style="height: 8px">
                  <div
                    class="progress-bar bg-primary"
                    role="progressbar"
                    :style="{ width: `${Math.max(4, cat.sharePercent)}%` }"
                    :aria-valuenow="cat.sharePercent"
                    aria-valuemin="0"
                    aria-valuemax="100"
                  />
                </div>
              </div>
            </div>
          </section>
        </div>

        <div class="col-12 col-lg-6">
          <section class="tv-card p-4 h-100">
            <h2 class="h5 fw-bold mb-3">Distribuzione Affitti per Fascia di Durata</h2>
            <div v-if="dashboard.kpis.totalBookingsCount === 0" class="text-secondary small">
              Nessun affitto confermato nel periodo.
            </div>
            <div v-else class="d-flex flex-column gap-3">
              <div v-for="b in dashboard.byDurationBucket" :key="b.bucket">
                <div class="d-flex justify-content-between small mb-1">
                  <span class="fw-semibold">{{ b.bucket }}</span>
                  <span class="text-secondary">
                    {{ b.bookingsCount }} affitti • {{ b.bookedDays }} gg ({{ b.sharePercent.toLocaleString("it-IT") }}%)
                  </span>
                </div>
                <div class="progress" style="height: 8px">
                  <div
                    class="progress-bar bg-success"
                    role="progressbar"
                    :style="{ width: `${b.sharePercent > 0 ? Math.max(4, b.sharePercent) : 0}%` }"
                    :aria-valuenow="b.sharePercent"
                    aria-valuemin="0"
                    aria-valuemax="100"
                  />
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

      <!-- Andamento Mensile -->
      <section class="tv-card p-4 mb-4">
        <h2 class="h5 fw-bold mb-3">Andamento Mensile Attivazioni</h2>
        <div v-if="dashboard.timeline.length === 0" class="text-secondary small">
          Nessun movimento registrato nel periodo.
        </div>
        <div v-else class="d-flex flex-column gap-3">
          <div
            v-for="item in dashboard.timeline"
            :key="item.period"
            class="bg-light border rounded-3 p-3"
          >
            <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
              <div>
                <span class="fw-bold text-capitalize me-2">{{ formatPeriodLabel(item.period) }}</span>
                <span class="small text-secondary">
                  {{ item.bookingsCount }} affitti • {{ item.popupsCount }} pop-up •
                  {{ item.uniqueSpacesReactivated }} locali riattivati
                </span>
              </div>
              <div class="d-flex align-items-center gap-2">
                <span class="small text-secondary">
                  Occ. {{ formatPercent(item.occupancyRatePercent) }}
                </span>
                <span class="tv-meta-tag tv-meta-tag--primary fw-bold">
                  {{ item.bookedDays }} gg
                </span>
              </div>
            </div>
            <div class="progress" style="height: 6px">
              <div
                class="progress-bar bg-primary"
                role="progressbar"
                :style="{ width: `${Math.round((item.bookedDays / maxTimelineBookedDays) * 100)}%` }"
              />
            </div>
          </div>
        </div>
      </section>

      <!-- Mappa e Distribuzione Territoriale -->
      <section class="tv-card p-4 mb-4">
        <h2 class="h5 fw-bold mb-2">Distribuzione Territoriale Pop-Up Pubblici</h2>
        <p class="small text-secondary mb-3">
          Mappa e riepilogo degli eventi pop-up attivi o programmati nel periodo selezionato.
        </p>
        <div v-if="dashboard.popupDensityPoints.length === 0" class="small text-secondary">
          Nessun punto pop-up censito nel periodo selezionato.
        </div>
        <template v-else>
          <div class="mb-3">
            <TrentoMap :pins="popupMapPins" :compact="true" />
          </div>
          <div class="row g-2">
            <div
              v-for="(pt, idx) in dashboard.popupDensityPoints"
              :key="`${pt.title}-${idx}`"
              class="col-12 col-md-6 col-xl-4"
            >
              <div class="border rounded-3 p-3 bg-light h-100">
                <div class="fw-semibold small text-dark">{{ pt.title }}</div>
                <div class="small text-secondary">
                  <i class="bi bi-geo-alt me-1 text-primary" aria-hidden="true" />
                  {{ pt.district }} • {{ getCategoryLabel(pt.category) }}
                </div>
              </div>
            </div>
          </div>
        </template>
      </section>

      <p class="small text-secondary mb-0">
        <i class="bi bi-shield-lock me-1 text-primary" aria-hidden="true" />
        Conformità GDPR (RNF-05): il cruscotto e gli export CSV/JSON contengono esclusivamente dati aggregati anonimizzati in sola lettura, senza identificativi nominativi, contatti o dati fiscali.
      </p>
    </template>
  </div>
</template>