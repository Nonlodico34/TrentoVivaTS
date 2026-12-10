<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";
import TrentoMap from "@/components/map/TrentoMap.vue";
import { HttpClientError, httpClient } from "@/services/httpClient";
import type { EventDetail, MapPinItem } from "@/types/api.types";

const route = useRoute();

const eventItem = ref<EventDetail | null>(null);
const loading = ref<boolean>(true);
const errorMessage = ref<string | null>(null);

const singlePin = computed<MapPinItem[]>(() => {
  if (!eventItem.value) {
    return [];
  }
  const ev = eventItem.value;
  return [
    {
      id: ev.id,
      kind: "EVENT",
      title: ev.title,
      subtitle: `${ev.openingHours} · ${ev.district}`,
      category: ev.category,
      address: ev.address,
      district: ev.district,
      latitude: ev.location.coordinates[1],
      longitude: ev.location.coordinates[0],
      badgeText: ev.isActiveToday ? "Attivo oggi" : `Dal ${ev.startDate}`,
      coverImageUrl: ev.coverImageUrl,
      detailRoute: `/events/${ev.id}`,
      metaPrimary: `${ev.startDate} -> ${ev.endDate}`,
      metaSecondary: ev.openingHours
    }
  ];
});

async function loadEventDetail(): Promise<void> {
  const eventId = String(route.params.id ?? "");
  loading.value = true;
  errorMessage.value = null;

  try {
    eventItem.value = await httpClient.get<EventDetail>(`/api/v1/events/${eventId}`);
  } catch (err) {
    eventItem.value = null;
    if (err instanceof HttpClientError) {
      errorMessage.value = err.message;
    } else {
      errorMessage.value = "Errore durante il caricamento della scheda dell'evento.";
    }
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void loadEventDetail();
});

watch(
  () => route.params.id,
  () => {
    void loadEventDetail();
  }
);
</script>

<template>
  <div class="detail-page" data-testid="event-detail-page">
    <nav class="breadcrumb-nav">
      <RouterLink to="/">← Torna alla mappa di Trento</RouterLink>
      <span>/</span>
      <RouterLink to="/explore/list">Elenco Eventi</RouterLink>
    </nav>

    <div v-if="loading" class="state-box">
      Caricamento scheda evento in corso...
    </div>

    <div v-else-if="errorMessage" class="error-panel" role="alert" data-testid="event-detail-error">
      <h2>Evento non disponibile</h2>
      <p>{{ errorMessage }}</p>
      <RouterLink to="/" class="btn-back">Torna alla mappa degli eventi</RouterLink>
    </div>

    <article v-else-if="eventItem" class="detail-card">
      <header class="detail-header">
        <div>
          <div class="badges-row">
            <span class="kind-pill">Pop-Up Store & Evento</span>
            <span
              class="status-pill"
              :class="{ 'status-pill--today': eventItem.isActiveToday }"
            >
              {{ eventItem.isActiveToday ? "Attivo oggi" : `Dal ${eventItem.startDate}` }}
            </span>
            <span class="category-pill">{{ eventItem.category }}</span>
          </div>
          <h1>{{ eventItem.title }}</h1>
          <p class="address-line">{{ eventItem.address }} · {{ eventItem.district }}</p>
        </div>

        <div class="hours-box">
          <span class="hours-label">Orari di apertura</span>
          <strong class="hours-value" data-testid="event-opening-hours">
            {{ eventItem.openingHours }}
          </strong>
          <span class="dates-range">
            {{ eventItem.startDate }} → {{ eventItem.endDate }}
          </span>
        </div>
      </header>

      <div v-if="eventItem.coverImageUrl" class="cover-banner">
        <img :src="eventItem.coverImageUrl" :alt="eventItem.title" />
      </div>

      <div class="two-columns">
        <section class="info-block">
          <h2>Informazioni sull'iniziativa</h2>
          <p class="description-text">{{ eventItem.description }}</p>

          <h3>Dove trovarci</h3>
          <p class="location-summary">
            <strong>{{ eventItem.space?.title || "Spazio temporaneo Trento Viva" }}</strong><br />
            {{ eventItem.address }} ({{ eventItem.district }})
          </p>

          <div class="mini-map-box">
            <TrentoMap :pins="singlePin" :selected-pin-id="eventItem.id" />
          </div>
        </section>

        <aside class="creator-sidebar" aria-label="Informazioni organizzatore e orari">
          <div class="sidebar-card" data-testid="event-creator-card">
            <h2>Organizzato da</h2>
            <p class="creator-name">
              {{ eventItem.creator?.fullName || "Creatore Trento Viva" }}
            </p>
            <p v-if="eventItem.creator?.organizationName" class="creator-org">
              {{ eventItem.creator.organizationName }}
            </p>
            <p class="creator-note">
              Progetto temporaneo verificato sulla piattaforma di rigenerazione urbana Trento Viva.
            </p>
          </div>

          <div class="sidebar-card">
            <h3>Riepilogo visita</h3>
            <dl class="summary-list">
              <div>
                <dt>Orari</dt>
                <dd>{{ eventItem.openingHours }}</dd>
              </div>
              <div>
                <dt>Periodo</dt>
                <dd>{{ eventItem.startDate }} – {{ eventItem.endDate }}</dd>
              </div>
              <div>
                <dt>Quartiere</dt>
                <dd>{{ eventItem.district }}</dd>
              </div>
              <div>
                <dt>Ingresso</dt>
                <dd>Libero per tutti i visitatori</dd>
              </div>
            </dl>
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
  background: #fee2e2;
  color: #991b1b;
}

.status-pill {
  background: #f1f5f9;
  color: #334155;

  &--today {
    background: #dcfce7;
    color: #166534;
  }
}

.category-pill {
  background: #fef3c7;
  color: #92400e;
}

.address-line {
  margin: 0;
  color: #475569;
  font-size: 0.95rem;
}

.hours-box {
  background: #fff1f2;
  border: 1px solid #fecdd3;
  border-radius: 12px;
  padding: 12px 16px;
  text-align: right;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.hours-label {
  font-size: 0.78rem;
  font-weight: 600;
  color: #9f1239;
  text-transform: uppercase;
}

.hours-value {
  font-size: 1.25rem;
  color: #881337;
}

.dates-range {
  font-size: 0.82rem;
  color: #be123c;
}

.cover-banner {
  margin: 20px 0;
  border-radius: 12px;
  overflow: hidden;
  max-height: 360px;

  img {
    width: 100%;
    height: 340px;
    object-fit: cover;
    display: block;
  }
}

.two-columns {
  display: grid;
  grid-template-columns: 1.35fr 1fr;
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
    margin-top: 20px;
    font-size: 1.05rem;
  }
}

.description-text {
  line-height: 1.65;
  color: #334155;
}

.location-summary {
  color: #334155;
  font-size: 0.92rem;
  margin-bottom: 12px;
}

.mini-map-box :deep(.trento-map-wrapper) {
  height: 280px;
}

.creator-sidebar {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.sidebar-card {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  padding: 18px;

  h2,
  h3 {
    margin: 0 0 10px;
    font-size: 1.08rem;
    color: #0f172a;
  }
}

.creator-name {
  margin: 0 0 4px;
  font-size: 1.15rem;
  font-weight: 700;
  color: #0f172a;
}

.creator-org {
  margin: 0 0 8px;
  font-size: 0.92rem;
  font-weight: 600;
  color: #0f766e;
}

.creator-note {
  margin: 0;
  font-size: 0.84rem;
  color: #64748b;
}

.summary-list {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 10px;

  div {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    font-size: 0.9rem;
    padding-bottom: 6px;
    border-bottom: 1px dashed #cbd5e1;
  }

  dt {
    color: #64748b;
  }

  dd {
    margin: 0;
    font-weight: 600;
    color: #0f172a;
  }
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
