<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { HttpClientError, httpClient } from "@/services/httpClient";
import { useAuthStore } from "@/stores/auth.store";
import { useExploreStore } from "@/stores/explore.store";
import type { SpaceDetail } from "@/types/api.types";

const route = useRoute();
const authStore = useAuthStore();
const exploreStore = useExploreStore();

const space = ref<SpaceDetail | null>(null);
const loading = ref<boolean>(true);
const errorMessage = ref<string | null>(null);
const errorCode = ref<string | null>(null);
const activeMediaIndex = ref<number>(0);
const previewDays = ref<number>(5);

const galleryItems = computed(() => {
  if (!space.value) {
    return [];
  }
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
  if (!space.value) {
    return 0;
  }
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
    const headers: Record<string, string> = {};
    if (!authStore.isAuthenticated && exploreStore.isDevEnvironment && exploreStore.creatorDemoMode) {
      headers["X-Dev-Role"] = "CREATOR";
    }

    space.value = await httpClient.get<SpaceDetail>(`/api/v1/spaces/${spaceId}`, {
      headers
    });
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
  <div class="detail-page" data-testid="space-detail-page">
    <nav class="breadcrumb-nav">
      <RouterLink to="/">← Torna alla mappa di Trento</RouterLink>
      <span>/</span>
      <RouterLink to="/explore/list">Elenco</RouterLink>
    </nav>

    <div v-if="loading" class="state-box">
      Caricamento scheda locale commerciale in corso...
    </div>

    <div v-else-if="errorMessage" class="error-panel" role="alert" data-testid="space-detail-error">
      <h2>
        {{
          errorCode === "FORBIDDEN"
            ? "Accesso riservato ai Creatori"
            : "Locale non disponibile"
        }}
      </h2>
      <p>{{ errorMessage }}</p>
      <p v-if="errorCode === 'FORBIDDEN' && exploreStore.isDevEnvironment" class="hint-text">
        Attiva il selettore "Simula Creatore (Demo Dev)" nella barra filtri della mappa per
        consultare il catalogo dei locali sfitti in ambiente di sviluppo.
      </p>
      <RouterLink to="/" class="btn-back">Torna all'esplorazione pubblica</RouterLink>
    </div>

    <article v-else-if="space" class="detail-card">
      <header class="detail-header">
        <div>
          <div class="badges-row">
            <span class="kind-pill">Locale Commerciale Sfitto</span>
            <span class="status-pill">{{ space.status }}</span>
            <span class="category-pill">{{ space.category }}</span>
          </div>
          <h1>{{ space.title }}</h1>
          <p class="address-line">{{ space.address }} · Quartiere {{ space.district }}</p>
        </div>

        <div class="price-box">
          <span class="price-value">€{{ space.dailyRateEur }}</span>
          <span class="price-unit">/ giorno (1–30 gg)</span>
        </div>
      </header>

      <section v-if="galleryItems.length > 0" class="gallery-section" aria-label="Galleria fotografica locale">
        <div class="gallery-main">
          <img
            :src="galleryItems[activeMediaIndex]?.url"
            :alt="galleryItems[activeMediaIndex]?.caption || space.title"
          />
          <span v-if="galleryItems[activeMediaIndex]?.caption" class="gallery-caption">
            {{ galleryItems[activeMediaIndex]?.caption }}
          </span>
        </div>

        <div v-if="galleryItems.length > 1" class="gallery-thumbs">
          <button
            v-for="(item, idx) in galleryItems"
            :key="item.url + idx"
            type="button"
            class="thumb-btn"
            :class="{ 'thumb-btn--active': idx === activeMediaIndex }"
            @click="activeMediaIndex = idx"
          >
            <img :src="item.url" :alt="item.caption || `Foto ${idx + 1}`" />
          </button>
        </div>
      </section>

      <section class="metrics-grid" aria-label="Metriche principali del locale">
        <div class="metric-item">
          <span class="metric-label">Superficie</span>
          <strong class="metric-value">{{ space.areaSqm }} m²</strong>
        </div>
        <div class="metric-item">
          <span class="metric-label">Tariffa giornaliera</span>
          <strong class="metric-value">€{{ space.dailyRateEur }}</strong>
        </div>
        <div class="metric-item">
          <span class="metric-label">Quartiere</span>
          <strong class="metric-value">{{ space.district }}</strong>
        </div>
        <div class="metric-item">
          <span class="metric-label">Valutazione</span>
          <strong class="metric-value">
            {{ space.reviewsCount > 0 ? `${space.averageRating.toFixed(1)} / 5 (${space.reviewsCount})` : "Nuovo annuncio" }}
          </strong>
        </div>
      </section>

      <div class="two-columns">
        <section class="info-block">
          <h2>Descrizione dello spazio</h2>
          <p class="description-text">{{ space.description }}</p>

          <h3>Dotazioni e servizi inclusi</h3>
          <ul v-if="space.amenities.length > 0" class="amenities-list">
            <li v-for="amenity in space.amenities" :key="amenity">{{ amenity }}</li>
          </ul>
          <p v-else class="muted-text">Nessuna dotazione specifica dichiarata.</p>

          <h3>Coordinate geospaziali</h3>
          <p class="coords-text">
            Latitudine {{ space.location.coordinates[1].toFixed(5) }}, Longitudine
            {{ space.location.coordinates[0].toFixed(5) }}
          </p>
        </section>

        <aside class="availability-block" aria-label="Calendario disponibilità e stima affitto">
          <h2>Disponibilità a calendario</h2>
          <p class="muted-text">
            Finestre temporali già occupate o bloccate dal proprietario:
          </p>

          <ul v-if="space.bookedRanges.length > 0" class="booked-list" data-testid="booked-ranges-list">
            <li v-for="(range, idx) in space.bookedRanges" :key="idx" class="booked-item">
              <strong>{{ range.startDate }} → {{ range.endDate }}</strong>
              <span>{{ range.source === "BOOKING" ? "Prenotato" : "Blocco proprietario" }}</span>
            </li>
          </ul>
          <p v-else class="available-banner">
            Nessun blocco attivo: tutte le date risultano al momento disponibili.
          </p>

          <div class="rent-estimator">
            <h3>Simulatore affitto flash (1–30 giorni)</h3>
            <label for="preview-days-input">Durata desiderata (giorni):</label>
            <input
              id="preview-days-input"
              v-model.number="previewDays"
              type="number"
              min="1"
              max="30"
            />
            <div class="estimate-row">
              <span>Canone base stimato:</span>
              <strong>€{{ estimatedRentEur.toFixed(2) }}</strong>
            </div>
            <p class="estimate-note">
              Il flusso di prenotazione contrattuale e pagamento sarà attivo nello Sprint 4.
            </p>
          </div>
        </aside>
      </div>
    </article>
  </div>
</template>

<style scoped lang="scss">
.detail-page {
  max-width: 1040px;
  margin: 0 auto;
}

.breadcrumb-nav {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 14px;
  font-size: 0.9rem;

  a {
    color: #0f766e;
    text-decoration: none;
    font-weight: 600;
  }
}

.detail-card {
  background: #ffffff;
  border: 1px solid #d8dee9;
  border-radius: 14px;
  padding: 24px;
  box-shadow: 0 4px 16px rgba(15, 23, 42, 0.05);
}

.detail-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  padding-bottom: 18px;
  border-bottom: 1px solid #e2e8f0;

  h1 {
    margin: 8px 0 4px;
    font-size: 1.75rem;
    color: #0f172a;
  }
}

.badges-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.kind-pill,
.status-pill,
.category-pill {
  font-size: 0.78rem;
  font-weight: 700;
  padding: 3px 10px;
  border-radius: 999px;
}

.kind-pill {
  background: #ccfbf1;
  color: #115e59;
}

.status-pill {
  background: #dcfce7;
  color: #166534;
}

.category-pill {
  background: #f1f5f9;
  color: #334155;
}

.address-line {
  margin: 0;
  color: #475569;
  font-size: 0.95rem;
}

.price-box {
  background: #f0fdfa;
  border: 1px solid #99f6e4;
  border-radius: 12px;
  padding: 12px 16px;
  text-align: right;
}

.price-value {
  display: block;
  font-size: 1.5rem;
  font-weight: 800;
  color: #0f766e;
}

.price-unit {
  font-size: 0.82rem;
  color: #115e59;
}

.gallery-section {
  margin: 20px 0;
}

.gallery-main {
  position: relative;
  border-radius: 12px;
  overflow: hidden;
  max-height: 380px;
  background: #e2e8f0;

  img {
    width: 100%;
    height: 360px;
    object-fit: cover;
    display: block;
  }
}

.gallery-caption {
  position: absolute;
  bottom: 10px;
  left: 10px;
  background: rgba(15, 23, 42, 0.78);
  color: #ffffff;
  font-size: 0.82rem;
  padding: 4px 10px;
  border-radius: 6px;
}

.gallery-thumbs {
  display: flex;
  gap: 10px;
  margin-top: 10px;
}

.thumb-btn {
  padding: 0;
  border: 2px solid transparent;
  border-radius: 8px;
  overflow: hidden;
  width: 84px;
  height: 58px;
  cursor: pointer;

  &--active {
    border-color: #0f766e;
  }

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}

.metrics-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
  gap: 12px;
  margin: 20px 0;
}

.metric-item {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 12px 14px;
}

.metric-label {
  display: block;
  font-size: 0.8rem;
  color: #64748b;
  margin-bottom: 4px;
}

.metric-value {
  font-size: 1.05rem;
  color: #0f172a;
}

.two-columns {
  display: grid;
  grid-template-columns: 1.3fr 1fr;
  gap: 24px;
  margin-top: 20px;

  @media (max-width: 820px) {
    grid-template-columns: 1fr;
  }
}

.info-block {
  h2,
  h3 {
    color: #0f172a;
    margin-top: 0;
  }

  h3 {
    margin-top: 18px;
    font-size: 1.05rem;
  }
}

.description-text {
  line-height: 1.6;
  color: #334155;
}

.amenities-list {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  list-style: none;
  padding: 0;
  margin: 8px 0 0;

  li {
    background: #f1f5f9;
    color: #1e293b;
    padding: 5px 11px;
    border-radius: 8px;
    font-size: 0.88rem;
    font-weight: 500;
  }
}

.coords-text,
.muted-text {
  font-size: 0.88rem;
  color: #64748b;
}

.availability-block {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  padding: 18px;

  h2 {
    margin-top: 0;
    font-size: 1.15rem;
    color: #0f172a;
  }
}

.booked-list {
  list-style: none;
  padding: 0;
  margin: 12px 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.booked-item {
  background: #fff1f2;
  border: 1px solid #fecdd3;
  color: #9f1239;
  padding: 8px 12px;
  border-radius: 8px;
  display: flex;
  justify-content: space-between;
  font-size: 0.85rem;
}

.available-banner {
  background: #ecfdf5;
  border: 1px solid #a7f3d0;
  color: #065f46;
  padding: 10px 12px;
  border-radius: 8px;
  font-size: 0.88rem;
  font-weight: 600;
}

.rent-estimator {
  margin-top: 18px;
  padding-top: 14px;
  border-top: 1px solid #cbd5e1;

  h3 {
    margin: 0 0 8px;
    font-size: 0.98rem;
    color: #0f172a;
  }

  label {
    display: block;
    font-size: 0.85rem;
    color: #334155;
    margin-bottom: 4px;
  }

  input {
    width: 100%;
    padding: 8px 10px;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    margin-bottom: 10px;
  }
}

.estimate-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 0.95rem;
  color: #0f172a;
}

.estimate-note {
  margin: 8px 0 0;
  font-size: 0.8rem;
  color: #64748b;
}

.state-box,
.error-panel {
  background: #ffffff;
  border: 1px solid #d8dee9;
  border-radius: 12px;
  padding: 28px;
  text-align: center;
}

.error-panel {
  border-color: #fca5a5;
  background: #fef2f2;
  color: #991b1b;
}

.hint-text {
  color: #7f1d1d;
  font-size: 0.9rem;
}

.btn-back {
  display: inline-block;
  margin-top: 12px;
  padding: 9px 16px;
  background: #0f766e;
  color: #ffffff;
  border-radius: 8px;
  text-decoration: none;
  font-weight: 600;
}
</style>
