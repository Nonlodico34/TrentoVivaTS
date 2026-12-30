<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import ConfirmModal from "@/components/common/ConfirmModal.vue";
import { HttpClientError, httpClient, resolveApiUrl } from "@/services/httpClient";
import { useToastStore } from "@/stores/toast.store";
import { formatDateRange } from "@/utils/dateFormatter";
import { getCategoryLabel } from "@/utils/statusLabels";
import type { EventSummary } from "@/types/api.types";

const toastStore = useToastStore();

const events = ref<EventSummary[]>([]);
const loading = ref<boolean>(true);
const deletingId = ref<string | null>(null);
const searchQuery = ref<string>("");
const statusFilter = ref<"ALL" | "PUBLISHED" | "HIDDEN">("ALL");
const deleteCandidate = ref<EventSummary | null>(null);

const publishedCount = computed(() => events.value.filter((ev) => ev.isPublished).length);
const hiddenCount = computed(() => events.value.filter((ev) => !ev.isPublished).length);

const filteredEvents = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  return events.value.filter((ev) => {
    if (statusFilter.value === "PUBLISHED" && !ev.isPublished) return false;
    if (statusFilter.value === "HIDDEN" && ev.isPublished) return false;
    if (!q) return true;
    return (
      ev.title.toLowerCase().includes(q) ||
      ev.address.toLowerCase().includes(q) ||
      ev.district.toLowerCase().includes(q) ||
      (ev.venueName ?? "").toLowerCase().includes(q) ||
      getCategoryLabel(ev.category).toLowerCase().includes(q)
    );
  });
});

async function fetchEvents(): Promise<void> {
  loading.value = true;
  try {
    const res = await httpClient.get<{ data: EventSummary[] }>("/api/v1/admin/events");
    events.value = res.data;
  } catch (err) {
    toastStore.error(
      err instanceof HttpClientError ? err.message : "Errore nel caricamento degli eventi cittadini."
    );
  } finally {
    loading.value = false;
  }
}

async function handleTogglePublish(ev: EventSummary): Promise<void> {
  try {
    await httpClient.patch(`/api/v1/admin/events/${ev.id}`, {
      isPublished: !ev.isPublished
    });
    toastStore.success(
      ev.isPublished
        ? "Evento sospeso dal calendario pubblico."
        : "Evento pubblicato sul calendario pubblico."
    );
    await fetchEvents();
  } catch (err) {
    toastStore.error(
      err instanceof HttpClientError ? err.message : "Impossibile aggiornare la visibilità."
    );
  }
}

function requestDelete(ev: EventSummary): void {
  deleteCandidate.value = ev;
}

async function confirmDelete(): Promise<void> {
  const target = deleteCandidate.value;
  if (!target) return;
  deletingId.value = target.id;
  try {
    await httpClient.delete(`/api/v1/admin/events/${target.id}`);
    toastStore.success("Evento cittadino eliminato.");
    deleteCandidate.value = null;
    await fetchEvents();
  } catch (err) {
    toastStore.error(
      err instanceof HttpClientError ? err.message : "Errore durante l'eliminazione dell'evento."
    );
  } finally {
    deletingId.value = null;
  }
}

onMounted(() => {
  void fetchEvents();
});
</script>

<template>
  <section
    class="mx-auto d-flex flex-column gap-3 gap-md-4 pb-5 mb-4 pb-lg-0 mb-lg-0"
    style="max-width: 1120px"
    data-testid="admin-events-page"
  >
    <header class="tv-card p-3 p-md-4 d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3">
      <div>
        <span class="tv-eyebrow d-inline-block mb-1">
          Area Admin • Comune di Trento
        </span>
        <h1 class="h3 fw-bold mb-1">Gestione Eventi Cittadini</h1>
        <p class="text-secondary small mb-0" style="max-width: 680px">
          Inserisci, modifica o sospendi gli eventi pubblici manuali a Trento. Gli eventi pubblicati
          compaiono sulla mappa e nel calendario insieme ai pop-up store dei creator.
        </p>
      </div>

      <RouterLink
        to="/admin/events/new"
        class="btn btn-primary fw-semibold d-inline-flex align-items-center justify-content-center gap-2 flex-shrink-0"
        data-testid="new-event-link"
      >
        <i class="bi bi-plus-lg" aria-hidden="true" />
        <span>Nuovo evento</span>
      </RouterLink>
    </header>

    <div class="row g-2 g-md-3">
      <div class="col-4">
        <div class="tv-card p-3 text-center h-100">
          <div class="fs-4 fw-bold text-primary lh-1">{{ events.length }}</div>
          <div class="small text-secondary fw-medium mt-1">Totali</div>
        </div>
      </div>
      <div class="col-4">
        <div class="tv-card p-3 text-center h-100">
          <div class="fs-4 fw-bold text-success lh-1">{{ publishedCount }}</div>
          <div class="small text-secondary fw-medium mt-1">Pubblicati</div>
        </div>
      </div>
      <div class="col-4">
        <div class="tv-card p-3 text-center h-100">
          <div class="fs-4 fw-bold text-secondary lh-1">{{ hiddenCount }}</div>
          <div class="small text-secondary fw-medium mt-1">Nascosti</div>
        </div>
      </div>
    </div>

    <div class="tv-card p-3 p-md-4 d-flex flex-column gap-3">
      <div class="d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3">
        <div class="tv-segmented align-self-start" role="tablist" aria-label="Filtro stato eventi">
          <button
            type="button"
            role="tab"
            :aria-selected="statusFilter === 'ALL'"
            class="tv-seg-btn"
            :class="{ 'tv-seg-active': statusFilter === 'ALL' }"
            @click="statusFilter = 'ALL'"
          >
            <span>Tutti</span>
            <span class="tv-seg-count">{{ events.length }}</span>
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="statusFilter === 'PUBLISHED'"
            class="tv-seg-btn"
            :class="{ 'tv-seg-active': statusFilter === 'PUBLISHED' }"
            @click="statusFilter = 'PUBLISHED'"
          >
            <span>Pubblicati</span>
            <span class="tv-seg-count">{{ publishedCount }}</span>
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="statusFilter === 'HIDDEN'"
            class="tv-seg-btn"
            :class="{ 'tv-seg-active': statusFilter === 'HIDDEN' }"
            @click="statusFilter = 'HIDDEN'"
          >
            <span>Nascosti</span>
            <span class="tv-seg-count">{{ hiddenCount }}</span>
          </button>
        </div>

        <div class="input-group input-group-sm event-search-group">
          <span class="input-group-text bg-white text-secondary">
            <i class="bi bi-search" aria-hidden="true" />
          </span>
          <input
            v-model="searchQuery"
            type="search"
            class="form-control"
            placeholder="Cerca per titolo, via, quartiere o categoria..."
            aria-label="Filtra eventi cittadini"
          />
        </div>
      </div>

      <div v-if="loading" class="text-center text-secondary py-5">
        <div class="spinner-border text-primary mb-2" role="status" />
        <div>Caricamento eventi...</div>
      </div>

      <div v-else-if="filteredEvents.length === 0" class="text-center text-secondary py-5">
        <i class="bi bi-calendar-x fs-2 d-block mb-2 opacity-50" aria-hidden="true" />
        <p class="mb-1 fw-semibold text-dark">
          {{ events.length === 0 ? "Nessun evento cittadino inserito" : "Nessun risultato per i filtri attuali" }}
        </p>
        <p class="small mb-3">
          {{
            events.length === 0
              ? "Aggiungi il primo evento cittadino manuale per mostrarlo sulla mappa di Trento."
              : "Prova a cambiare ricerca o filtro stato."
          }}
        </p>
        <RouterLink
          v-if="events.length === 0"
          to="/admin/events/new"
          class="btn btn-sm btn-primary fw-semibold d-inline-flex align-items-center gap-1"
        >
          <i class="bi bi-plus-lg" aria-hidden="true" />
          <span>Crea primo evento</span>
        </RouterLink>
      </div>

      <div v-else class="d-flex flex-column gap-3">
        <article
          v-for="ev in filteredEvents"
          :key="ev.id"
          class="border rounded-3 p-3 d-flex flex-column flex-md-row align-items-md-center justify-content-between gap-3"
          :data-testid="`admin-event-card-${ev.id}`"
        >
          <div class="d-flex gap-3 align-items-start align-items-md-center flex-grow-1 min-w-0">
            <div class="event-thumb rounded-3 overflow-hidden border bg-light flex-shrink-0">
              <img
                v-if="ev.coverImageUrl"
                :src="resolveApiUrl(ev.coverImageUrl)"
                :alt="ev.title"
                class="w-100 h-100 object-fit-cover"
              />
              <div v-else class="w-100 h-100 d-flex align-items-center justify-content-center text-secondary">
                <i class="bi bi-calendar-event fs-4" aria-hidden="true" />
              </div>
            </div>

            <div class="flex-grow-1 min-w-0">
              <div class="d-flex flex-wrap align-items-center gap-1 mb-1">
                <span class="tv-meta-tag tv-meta-tag--neutral">{{ getCategoryLabel(ev.category) }}</span>
                <span
                  class="tv-meta-tag"
                  :class="ev.isPublished ? 'tv-meta-tag--success' : 'tv-meta-tag--danger'"
                >
                  {{ ev.isPublished ? "Pubblicato" : "Sospeso" }}
                </span>
              </div>
              <h2 class="h6 fw-bold mb-1 text-truncate">{{ ev.title }}</h2>
              <p class="small text-secondary mb-1 text-truncate">
                <i class="bi bi-geo-alt me-1" aria-hidden="true" />{{ ev.venueName ? `${ev.venueName} · ` : "" }}{{ ev.address }} ({{ ev.district }})
              </p>
              <div class="d-flex flex-wrap gap-3 small">
                <span class="fw-semibold text-primary">
                  <i class="bi bi-calendar3 me-1" aria-hidden="true" />{{ formatDateRange(ev.startDate, ev.endDate) }}
                </span>
                <span class="text-secondary">
                  <i class="bi bi-clock me-1" aria-hidden="true" />{{ ev.openingHours }}
                </span>
              </div>
            </div>
          </div>

          <div class="d-flex flex-wrap justify-content-end gap-2 pt-2 pt-md-0 border-top border-md-0 flex-shrink-0">
            <RouterLink
              v-if="ev.isPublished"
              :to="`/events/${ev.id}`"
              class="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1"
            >
              <i class="bi bi-box-arrow-up-right" aria-hidden="true" />
              <span>Apri</span>
            </RouterLink>
            <RouterLink
              :to="`/admin/events/${ev.id}/edit`"
              class="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1"
            >
              <i class="bi bi-pencil" aria-hidden="true" />
              <span>Modifica</span>
            </RouterLink>
            <button
              type="button"
              class="btn btn-sm btn-outline-warning d-inline-flex align-items-center gap-1"
              @click="handleTogglePublish(ev)"
            >
              <i class="bi" :class="ev.isPublished ? 'bi-eye-slash' : 'bi-arrow-counterclockwise'" aria-hidden="true" />
              <span>{{ ev.isPublished ? "Sospendi" : "Ripristina" }}</span>
            </button>
            <button
              type="button"
              class="btn btn-sm btn-outline-danger d-inline-flex align-items-center gap-1"
              :disabled="deletingId === ev.id"
              @click="requestDelete(ev)"
            >
              <i class="bi bi-trash" aria-hidden="true" />
              <span>Elimina</span>
            </button>
          </div>
        </article>
      </div>
    </div>

    <ConfirmModal
      :open="deleteCandidate !== null"
      title="Eliminare questo evento cittadino?"
      :message="
        deleteCandidate
          ? `L'evento '${deleteCandidate.title}' verrà rimosso definitivamente dal calendario pubblico e dai preferiti degli utenti.`
          : ''
      "
      confirm-label="Elimina evento"
      cancel-label="Annulla"
      tone="danger"
      :loading="deletingId !== null"
      @cancel="deleteCandidate = null"
      @confirm="confirmDelete"
    />
  </section>
</template>

<style scoped lang="scss">
.event-search-group {
  width: 100%;
}

@media (min-width: 768px) {
  .event-search-group {
    max-width: 340px;
  }
}

.event-thumb {
  width: 72px;
  height: 72px;
}

@media (min-width: 576px) {
  .event-thumb {
    width: 84px;
    height: 84px;
  }
}

@media (min-width: 768px) {
  .border-md-0 {
    border-top: 0 !important;
  }
}
</style>