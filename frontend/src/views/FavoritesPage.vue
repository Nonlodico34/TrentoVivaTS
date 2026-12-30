<script setup lang="ts">
import { getCategoryLabel } from "@/utils/statusLabels";
import { onMounted, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import {  httpClient , resolveApiUrl } from "@/services/httpClient";
import { useAuthStore } from "@/stores/auth.store";
import { useToastStore } from "@/stores/toast.store";
import type { EventSummary, FavoriteEventsResponse } from "@/types/api.types";
import { formatDate, formatDateRange } from "@/utils/dateFormatter";

const authStore = useAuthStore();

const favoriteEvents = ref<EventSummary[]>([]);
const loading = ref<boolean>(true);
const toastStore = useToastStore();
const errorMessage = ref<string | null>(null);

watch(errorMessage, (msg) => {
  if (!msg) return;
  toastStore.error(msg);
  errorMessage.value = null;
});
const removingId = ref<string | null>(null);

async function loadFavorites(): Promise<void> {
  loading.value = true;
  errorMessage.value = null;
  try {
    const resp = await httpClient.get<FavoriteEventsResponse>("/api/v1/users/me/favorites");
    favoriteEvents.value = resp.data;
  } catch {
    errorMessage.value = "Impossibile caricare i tuoi eventi preferiti in questo momento.";
    favoriteEvents.value = [];
  } finally {
    loading.value = false;
  }
}

async function handleRemoveFavorite(eventId: string): Promise<void> {
  if (removingId.value) return;
  removingId.value = eventId;
  const previous = [...favoriteEvents.value];
  favoriteEvents.value = favoriteEvents.value.filter((ev) => ev.id !== eventId);

  try {
    await authStore.toggleFavoriteEvent(eventId);
  } catch {
    favoriteEvents.value = previous;
    errorMessage.value = "Errore durante la rimozione dai preferiti. Riprova.";
  } finally {
    removingId.value = null;
  }
}

onMounted(() => {
  void loadFavorites();
});
</script>

<template>
  <section class="pb-4" data-testid="favorites-page">
    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4">
      <div>
        <h1 class="h4 h3-md fw-bold mb-1">I Miei Preferiti</h1>
        <p class="text-secondary small mb-0">
          <template v-if="loading">Caricamento in corso...</template>
          <template v-else-if="favoriteEvents.length === 0">Nessun evento o pop-up salvato</template>
          <template v-else-if="favoriteEvents.length === 1">1 evento salvato a Trento</template>
          <template v-else>{{ favoriteEvents.length }} eventi salvati a Trento</template>
        </p>
      </div>

      <RouterLink
        v-if="!loading && favoriteEvents.length > 0"
        to="/"
        class="btn btn-outline-secondary btn-sm d-inline-flex align-items-center gap-2"
      >
        <i class="bi bi-compass" aria-hidden="true" />
        <span>Esplora mappa</span>
      </RouterLink>
    </div>

    <div v-if="loading" class="text-center py-5">
      <div class="spinner-border text-primary" role="status" aria-label="Caricamento preferiti" />
    </div>

    <div
      v-else-if="favoriteEvents.length === 0"
      class="bg-white border rounded-4 text-center py-5 px-3 px-md-5"
      data-testid="favorites-empty-state"
    >
      <div class="tv-empty-icon mx-auto mb-3">
        <i class="bi bi-heart fs-3 text-secondary" aria-hidden="true" />
      </div>
      <h2 class="h5 fw-bold mb-2">Nessun preferito salvato</h2>
      <p class="text-secondary small mx-auto mb-4" style="max-width: 420px">
        Salva i pop-up store e gli eventi che ti interessano cliccando sul cuore sulla mappa o nel catalogo per ritrovarli subito qui.
      </p>
      <div class="d-flex flex-wrap justify-content-center gap-2">
        <RouterLink to="/" class="btn btn-primary btn-sm px-3 fw-semibold d-inline-flex align-items-center gap-2">
          <i class="bi bi-map" aria-hidden="true" />
          <span>Esplora sulla mappa</span>
        </RouterLink>
        <RouterLink to="/explore" class="btn btn-outline-secondary btn-sm px-3 d-inline-flex align-items-center gap-2">
          <i class="bi bi-grid" aria-hidden="true" />
          <span>Vai alla griglia</span>
        </RouterLink>
      </div>
    </div>

    <div v-else class="row g-3 g-md-4" data-testid="saved-favorites-section">
      <div
        v-for="fav in favoriteEvents"
        :key="fav.id"
        class="col-12 col-md-6 col-lg-4"
      >
        <RouterLink
          :to="`/events/${fav.id}`"
          class="tv-fav-card bg-white border rounded-4 overflow-hidden h-100 d-flex flex-column text-decoration-none text-reset"
        >
          <div class="tv-fav-cover position-relative bg-light">
            <img
              v-if="fav.coverImageUrl"
              :src="resolveApiUrl(fav.coverImageUrl)"
              :alt="fav.title"
              class="w-100 h-100 object-fit-cover"
              loading="lazy"
            />
            <div v-else class="w-100 h-100 d-flex align-items-center justify-content-center text-secondary opacity-50">
              <i class="bi bi-calendar-event fs-2" aria-hidden="true" />
            </div>

            <span
              class="tv-fav-status position-absolute top-0 start-0 m-2"
              :class="fav.isActiveToday ? 'tv-status-live' : 'tv-status-upcoming'"
            >
              {{ fav.isActiveToday ? "Attivo oggi" : `Dal ${formatDate(fav.startDate)}` }}
            </span>

            <button
              type="button"
              class="tv-fav-remove-btn position-absolute top-0 end-0 m-2"
              :disabled="removingId === fav.id"
              aria-label="Rimuovi dai preferiti"
              title="Rimuovi dai preferiti"
              @click.prevent.stop="handleRemoveFavorite(fav.id)"
            >
              <i class="bi bi-heart-fill text-danger" aria-hidden="true" />
            </button>
          </div>

          <div class="p-3 d-flex flex-column gap-1 flex-grow-1 min-w-0">
            <div class="d-flex align-items-center justify-content-between gap-2 small">
              <span class="text-primary fw-semibold text-uppercase text-truncate" style="font-size: 0.72rem; letter-spacing: 0.03em">
                {{ getCategoryLabel(fav.category) }}
              </span>
              <span class="text-secondary text-truncate" style="font-size: 0.78rem">
                {{ fav.district }}
              </span>
            </div>

            <h2 class="h6 fw-bold mb-1 text-dark text-truncate" :title="fav.title">
              {{ fav.title }}
            </h2>

            <div class="small text-secondary text-truncate" :title="fav.address">
              <i class="bi bi-geo-alt me-1" aria-hidden="true" />{{ fav.address }}
            </div>

            <div class="small text-secondary mt-auto pt-2 border-top d-flex align-items-center justify-content-between gap-2">
              <span class="text-truncate">
                <i class="bi bi-calendar3 me-1" aria-hidden="true" />{{ formatDateRange(fav.startDate, fav.endDate) }}
              </span>
              <span v-if="fav.openingHours" class="text-nowrap text-muted" style="font-size: 0.78rem">
                {{ fav.openingHours }}
              </span>
            </div>
          </div>
        </RouterLink>
      </div>
    </div>
  </section>
</template>

<style scoped>
.tv-empty-icon {
  width: 56px;
  height: 56px;
  border-radius: 14px;
  background-color: #f1f3f5;
  display: flex;
  align-items: center;
  justify-content: center;
}

.tv-fav-card {
  transition: transform 0.16s ease, box-shadow 0.16s ease, border-color 0.16s ease;
}

.tv-fav-card:hover {
  transform: translateY(-2px);
  box-shadow: 0 8px 20px rgba(15, 23, 42, 0.08);
  border-color: #ced4da !important;
}

.tv-fav-cover {
  aspect-ratio: 16 / 9;
  overflow: hidden;
}

.tv-fav-status {
  padding: 3px 9px;
  border-radius: 6px;
  font-size: 0.72rem;
  font-weight: 600;
  line-height: 1.3;
  backdrop-filter: blur(6px);
}

.tv-status-live {
  background-color: rgba(35, 107, 67, 0.92);
  color: #ffffff;
}

.tv-status-upcoming {
  background-color: rgba(30, 36, 36, 0.82);
  color: #ffffff;
}

.tv-fav-remove-btn {
  width: 34px;
  height: 34px;
  border: 1px solid rgba(15, 23, 42, 0.08);
  border-radius: 8px;
  background-color: rgba(255, 255, 255, 0.94);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: transform 0.12s ease, background-color 0.12s ease;
}

.tv-fav-remove-btn:hover {
  background-color: #ffffff;
  transform: scale(1.06);
}
</style>