<script setup lang="ts">
import StatusBadge from "@/components/common/StatusBadge.vue";
import { formatDateRange } from "@/utils/dateFormatter";
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";
import StarRating from "@/components/common/StarRating.vue";
import { HttpClientError, httpClient } from "@/services/httpClient";
import type { SpaceDetail } from "@/types/api.types";

const route = useRoute();

const space = ref<SpaceDetail | null>(null);
const loading = ref<boolean>(true);
const errorMessage = ref<string | null>(null);
const errorCode = ref<string | null>(null);
const activeMediaIndex = ref<number>(0);
const previewDays = ref<number>(5);

const galleryItems = computed(() => {
  if (!space.value) return [];
  if (space.value.media && space.value.media.length > 0) {
    return space.value.media;
  }
  if (space.value.coverPhotoUrl) {
    return [
      {
        url: space.value.coverPhotoUrl,
        mimeType: "image/jpeg",
        sizeBytes: 0,
        kind: "PHOTO" as const,
        caption: space.value.title
      }
    ];
  }
  return [];
});

const estimatedRentEur = computed(() => {
  if (!space.value) return 0;
  const clampedDays = Math.min(30, Math.max(1, Number(previewDays.value) || 1));
  return space.value.dailyRateEur * clampedDays;
});

async function loadSpaceDetail(): Promise<void> {
  const spaceId = String(route.params.id ?? "");
  loading.value = true;
  errorMessage.value = null;
  errorCode.value = null;
  activeMediaIndex.value = 0;

  try {
    space.value = await httpClient.get<SpaceDetail>(`/api/v1/spaces/${spaceId}`);
  } catch (err) {
    space.value = null;
    if (err instanceof HttpClientError) {
      errorCode.value = err.code;
      errorMessage.value = err.message;
    } else {
      errorMessage.value = "Errore durante il caricamento della scheda del locale.";
    }
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void loadSpaceDetail();
});

watch(
  () => route.params.id,
  () => {
    void loadSpaceDetail();
  }
);
</script>

<template>
  <div data-testid="space-detail-page">
    <nav aria-label="Breadcrumb" class="mb-3">
      <ol class="breadcrumb small mb-0">
        <li class="breadcrumb-item">
          <RouterLink to="/" class="text-decoration-none">Mappa Trento</RouterLink>
        </li>
        <li class="breadcrumb-item">
          <RouterLink to="/explore" class="text-decoration-none">Elenco</RouterLink>
        </li>
        <li class="breadcrumb-item active" aria-current="page">
          {{ space?.title || "Dettaglio Locale" }}
        </li>
      </ol>
    </nav>

    <div v-if="loading" class="tv-card p-5 text-center text-secondary">
      <div class="spinner-border text-primary mb-2" role="status" />
      <div>Caricamento scheda locale commerciale in corso...</div>
    </div>

    <div
      v-else-if="errorMessage"
      class="tv-card p-4 p-md-5 border border-danger-subtle text-center"
      role="alert"
      data-testid="space-detail-error"
    >
      <h2 class="h4 fw-bold text-danger">
        {{
          errorCode === "FORBIDDEN"
            ? "Accesso riservato ai Creatori"
            : "Locale non disponibile"
        }}
      </h2>
      <p class="text-secondary">{{ errorMessage }}</p>
      <p v-if="errorCode === 'FORBIDDEN'" class="small text-secondary">Accedi con un account dotato di ruolo Creatore o abilita il ruolo dal tuo profilo.</p>
      <RouterLink to="/" class="btn btn-primary mt-2">Torna all'esplorazione pubblica</RouterLink>
    </div>

    <article v-else-if="space" class="tv-card p-4 p-md-5">
      <header class="d-flex flex-wrap justify-content-between align-items-start gap-3 pb-4 border-bottom">
        <div>
          <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
            <span class="tv-meta-tag tv-meta-tag--success">Locale Commerciale Sfitto</span>
            <StatusBadge :status="space.status" size="sm" />
            <span class="tv-meta-tag tv-meta-tag--neutral text-uppercase">{{ space.category }}</span>
            <StarRating :rating="space.averageRating" :count="space.reviewsCount" />
          </div>
          <h1 class="h2 fw-bold mb-1">{{ space.title }}</h1>
          <p class="text-secondary mb-0">
            <i class="bi bi-geo-alt me-1 text-primary" aria-hidden="true" />
            {{ space.address }} • Quartiere {{ space.district }}
          </p>
        </div>

        <div class="bg-primary-subtle border border-primary-subtle rounded-3 px-4 py-3 text-end">
          <div class="fs-3 fw-bold text-primary lh-1">€{{ space.dailyRateEur }}</div>
          <div class="small text-primary-emphasis mt-1">/ giorno (1–30 gg)</div>
        </div>
      </header>

      <!-- Gallery -->
      <section v-if="galleryItems.length > 0" class="my-4" aria-label="Galleria fotografica locale">
        <div class="position-relative rounded-4 overflow-hidden bg-light" style="max-height: 380px">
          <img
            :src="galleryItems[activeMediaIndex]?.url"
            :alt="galleryItems[activeMediaIndex]?.caption || space.title"
            class="w-100 object-fit-cover"
            style="height: 360px"
          />
          <span
            v-if="galleryItems[activeMediaIndex]?.caption"
            class="rounded-2 bg-dark bg-opacity-75 text-white small position-absolute bottom-0 start-0 m-3 px-3 py-2"
          >
            {{ galleryItems[activeMediaIndex]?.caption }}
          </span>
        </div>

        <div v-if="galleryItems.length > 1" class="d-flex gap-2 mt-2 overflow-auto">
          <button
            v-for="(item, idx) in galleryItems"
            :key="item.url + idx"
            type="button"
            class="btn p-0 rounded-3 overflow-hidden border-2"
            :class="idx === activeMediaIndex ? 'border-primary' : 'border-transparent'"
            style="width: 84px; height: 58px"
            @click="activeMediaIndex = idx"
          >
            <img :src="item.url" :alt="item.caption || `Foto ${idx + 1}`" class="w-100 h-100 object-fit-cover" />
          </button>
        </div>
      </section>

      <!-- Metrics -->
      <section class="row g-3 my-4" aria-label="Metriche principali del locale">
        <div class="col-6 col-md-3">
          <div class="bg-light rounded-3 p-3 h-100">
            <div class="small text-secondary">Superficie</div>
            <div class="fw-bold fs-5">{{ space.areaSqm }} m²</div>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="bg-light rounded-3 p-3 h-100">
            <div class="small text-secondary">Tariffa giornaliera</div>
            <div class="fw-bold fs-5">€{{ space.dailyRateEur }}</div>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="bg-light rounded-3 p-3 h-100">
            <div class="small text-secondary">Quartiere</div>
            <div class="fw-bold fs-5">{{ space.district }}</div>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="bg-light rounded-3 p-3 h-100">
            <div class="small text-secondary">Valutazione</div>
            <div class="fw-bold fs-6 mt-1">
              <StarRating :rating="space.averageRating" :count="space.reviewsCount" />
            </div>
          </div>
        </div>
      </section>

      <div class="row g-4 mt-2">
        <section class="col-12 col-lg-7">
          <h2 class="h5 fw-bold">Descrizione dello spazio</h2>
          <p class="text-secondary lh-lg">{{ space.description }}</p>

          <h3 class="h6 fw-bold mt-4">Dotazioni e servizi inclusi</h3>
          <div v-if="space.amenities.length > 0" class="d-flex flex-wrap gap-2 mt-2">
            <span
              v-for="amenity in space.amenities"
              :key="amenity"
              class="rounded-2 bg-light text-dark border px-2 py-1 small fw-medium d-inline-flex align-items-center gap-1"
            >
              <i class="bi bi-check2-circle text-success me-1" aria-hidden="true" />
              {{ amenity }}
            </span>
          </div>
          <p v-else class="small text-secondary">Nessuna dotazione specifica dichiarata.</p>

          <h3 class="h6 fw-bold mt-4">Coordinate geospaziali</h3>
          <p class="small text-secondary mb-0">
            Latitudine {{ space.location.coordinates[1].toFixed(5) }}, Longitudine
            {{ space.location.coordinates[0].toFixed(5) }}
          </p>
        </section>

        <aside class="col-12 col-lg-5" aria-label="Calendario disponibilità e stima affitto">
          <div class="bg-light rounded-4 p-4 border">
            <h2 class="h5 fw-bold">Disponibilità a calendario</h2>
            <p class="small text-secondary">
              Finestre temporali già occupate o bloccate dal proprietario:
            </p>

            <ul
              v-if="space.bookedRanges.length > 0"
              class="list-unstyled d-flex flex-column gap-2 my-3"
              data-testid="booked-ranges-list"
            >
              <li
                v-for="(range, idx) in space.bookedRanges"
                :key="idx"
                class="alert alert-danger py-2 px-3 mb-0 d-flex justify-content-between small"
              >
                <strong>{{ formatDateRange(range.startDate, range.endDate) }}</strong>
                <span>{{ range.source === "BOOKING" ? "Prenotato" : "Blocco proprietario" }}</span>
              </li>
            </ul>
            <div v-else class="alert alert-success py-2 px-3 small fw-semibold">
              Nessun blocco attivo: tutte le date risultano al momento disponibili.
            </div>

            <div class="pt-3 mt-3 border-top">
              <h3 class="h6 fw-bold">Simulatore affitto flash (1–30 giorni)</h3>
              <label for="preview-days-input" class="form-label small text-secondary">
                Durata desiderata (giorni):
              </label>
              <input
                id="preview-days-input"
                v-model.number="previewDays"
                type="number"
                min="1"
                max="30"
                class="form-control mb-2"
              />
                            <div class="d-flex justify-content-between align-items-center fw-semibold mb-3">
                <span>Canone base stimato:</span>
                <span class="fs-5 text-primary">€{{ estimatedRentEur.toFixed(2) }}</span>
              </div>
              <RouterLink
                :to="`/spaces/${space.id}/book`"
                class="btn btn-primary w-100 fw-semibold"
                data-testid="go-to-booking-checkout-btn"
              >
                Prenota questo Spazio (Affitto Flash)
              </RouterLink>
            </div>
          </div>
        </aside>
      </div>
    </article>
  </div>
</template>