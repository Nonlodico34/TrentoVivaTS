<script setup lang="ts">
import { getCategoryLabel } from "@/utils/statusLabels";
import { computed, onMounted, ref, watch } from "vue";
import TrentoMap from "@/components/map/TrentoMap.vue";
import { useToastStore } from "@/stores/toast.store";
import { HttpClientError, httpClient } from "@/services/httpClient";
import type { MapPinItem, MunicipalityDashboardResponse } from "@/types/api.types";

const dashboard = ref<MunicipalityDashboardResponse | null>(null);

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

const knownDistricts = [
  "Centro Storico",
  "San Martino",
  "Piedicastello",
  "Cristo Re",
  "Bolghera",
  "Solteri"
];

function currentQuery() {
  return {
    from: fromDate.value || undefined,
    to: toDate.value || undefined,
    district: selectedDistrict.value || undefined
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
          Rigenerazione spazi commerciali, indice di occupazione temporanea e densità pop-up per zona.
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
          <i class="bi bi-filetype-csv me-1" /> Esporta CSV
        </button>
        <button
          type="button"
          class="btn btn-primary"
          data-testid="export-json-btn"
          :disabled="exporting || loading"
          @click="handleExport('json')"
        >
          <i class="bi bi-filetype-json me-1" /> Esporta JSON
        </button>
      </div>
    </header>

    <section class="tv-card p-3 p-md-4 mb-4">
      <form class="row g-3 align-items-end" @submit.prevent="loadDashboard">
        <div class="col-12 col-sm-6 col-md-3">
          <label class="form-label small fw-semibold">Dal</label>
          <input v-model="fromDate" type="date" class="form-control" />
        </div>
        <div class="col-12 col-sm-6 col-md-3">
          <label class="form-label small fw-semibold">Al</label>
          <input v-model="toDate" type="date" class="form-control" />
        </div>
        <div class="col-12 col-md-3">
          <label class="form-label small fw-semibold">Quartiere / Zona</label>
          <select v-model="selectedDistrict" class="form-select">
            <option value="">Tutti i quartieri di Trento</option>
            <option v-for="d in knownDistricts" :key="d" :value="d">{{ d }}</option>
          </select>
        </div>
        <div class="col-12 col-md-3 d-flex gap-2">
          <button type="submit" class="btn btn-primary flex-grow-1" :disabled="loading">
            Applica filtri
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
      <section class="row g-3 mb-4" data-testid="municipality-kpis">
        <div class="col-12 col-sm-6 col-xl-3">
          <div class="tv-card p-4 h-100">
            <div class="small text-secondary mb-1">Locali Riattivati nel Periodo</div>
            <div class="fs-3 fw-bold text-primary">{{ dashboard.kpis.reactivatedSpacesCount }}</div>
            <div class="small text-muted">su {{ dashboard.kpis.totalApprovedSpaces }} locali approvati</div>
          </div>
        </div>
        <div class="col-12 col-sm-6 col-xl-3">
          <div class="tv-card p-4 h-100">
            <div class="small text-secondary mb-1">Indice di Occupazione</div>
            <div class="fs-3 fw-bold text-success">{{ dashboard.kpis.occupancyRatePercent }}%</div>
            <div class="small text-muted">{{ dashboard.kpis.totalBookedDays }} giorni prenotati confermati</div>
          </div>
        </div>
        <div class="col-12 col-sm-6 col-xl-3">
          <div class="tv-card p-4 h-100">
            <div class="small text-secondary mb-1">Pop-Up Store Attivi / Programmati</div>
            <div class="fs-3 fw-bold text-dark">{{ dashboard.kpis.activeOrScheduledPopupsCount }}</div>
            <div class="small text-muted">eventi pubblici nel periodo</div>
          </div>
        </div>
        <div class="col-12 col-sm-6 col-xl-3">
          <div class="tv-card p-4 h-100">
            <div class="small text-secondary mb-1">Durata Media Affitto Flash</div>
            <div class="fs-3 fw-bold text-dark">{{ dashboard.kpis.averageBookingDurationDays }} gg</div>
            <div class="small text-muted">finestra consentita 1–30 giorni</div>
          </div>
        </div>
      </section>

      <div class="row g-4 mb-4">
        <div class="col-12 col-lg-7">
          <section class="tv-card p-4 h-100">
            <h2 class="h5 fw-bold mb-3">Vitalità per Quartiere / Zona</h2>
            <div v-if="dashboard.byDistrict.length === 0" class="text-secondary small">
              Nessun dato disponibile per i filtri selezionati.
            </div>
            <div v-else class="table-responsive">
              <table class="table table-sm align-middle mb-0">
                <thead>
                  <tr class="text-secondary small">
                    <th>Quartiere</th>
                    <th class="text-end">Locali Approvati</th>
                    <th class="text-end">Riattivati</th>
                    <th class="text-end">Pop-Up</th>
                    <th class="text-end">Giorni Occupati</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="row in dashboard.byDistrict" :key="row.district">
                    <td class="fw-semibold">{{ row.district }}</td>
                    <td class="text-end">{{ row.approvedSpaces }}</td>
                    <td class="text-end text-primary fw-semibold">{{ row.reactivatedSpaces }}</td>
                    <td class="text-end">{{ row.popupsCount }}</td>
                    <td class="text-end text-success fw-bold">{{ row.bookedDays }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        </div>

        <div class="col-12 col-lg-5">
          <section class="tv-card p-4 h-100">
            <h2 class="h5 fw-bold mb-3">Andamento Mensile Attivazioni</h2>
            <div v-if="dashboard.timeline.length === 0" class="text-secondary small">
              Nessun movimento registrato nel periodo.
            </div>
            <div v-else class="d-flex flex-column gap-2">
              <div
                v-for="item in dashboard.timeline"
                :key="item.period"
                class="bg-light border rounded-3 p-3 d-flex justify-content-between align-items-center"
              >
                <div>
                  <div class="fw-bold">{{ item.period }}</div>
                  <div class="small text-secondary">
                    {{ item.bookingsCount }} affitti • {{ item.popupsCount }} pop-up
                  </div>
                </div>
                <span class="tv-meta-tag tv-meta-tag--primary fs-6 fw-bold">
                  {{ item.bookedDays }} gg
                </span>
              </div>
            </div>
          </section>
        </div>
      </div>

      <section class="tv-card p-4 mb-4">
        <h2 class="h5 fw-bold mb-2">Distribuzione Territoriale Pop-Up Pubblici</h2>
        <p class="small text-secondary mb-3">
          Distribuzione su mappa e per quartiere degli eventi pop-up attivi/programmati nel periodo selezionato.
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
        Conformità GDPR (RNF-05): il cruscotto espone esclusivamente dati aggregati in sola lettura senza identificativi nominativi, contatti o dati fiscali.
      </p>
    </template>
  </div>
</template>
