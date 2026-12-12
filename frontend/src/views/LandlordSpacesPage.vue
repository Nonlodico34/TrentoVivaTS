<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import { resolveApiUrl } from "@/services/httpClient";
import { useLandlordSpacesStore } from "@/stores/landlordSpaces.store";
import type { LandlordSpaceDetail, SpaceStatus } from "@/types/api.types";

const landlordStore = useLandlordSpacesStore();

const selectedStatusFilter = ref<"ALL" | SpaceStatus>("ALL");
const feedbackMessage = ref<string | null>(null);
const pendingDeleteSpace = ref<LandlordSpaceDetail | null>(null);

const statusLabels: Record<SpaceStatus, string> = {
  PENDING_VALIDATION: "In validazione",
  FREE: "Pubblicato",
  OCCUPIED: "Occupato",
  SUSPENDED: "Sospeso",
  REJECTED: "Rifiutato"
};

const filteredSpaces = computed(() => {
  if (selectedStatusFilter.value === "ALL") {
    return landlordStore.spaces;
  }
  return landlordStore.spaces.filter((s) => s.status === selectedStatusFilter.value);
});

onMounted(async () => {
  await landlordStore.fetchMySpaces();
});

async function handleSuspend(space: LandlordSpaceDetail): Promise<void> {
  feedbackMessage.value = null;
  await landlordStore.suspendSpace(space.id);
  feedbackMessage.value = `Il locale "${space.title}" è stato sospeso e nascosto dal catalogo pubblico.`;
}

async function handleReactivate(space: LandlordSpaceDetail): Promise<void> {
  feedbackMessage.value = null;
  await landlordStore.reactivateSpace(space.id);
  feedbackMessage.value = `Il locale "${space.title}" è stato riattivato ed è nuovamente visibile.`;
}

function requestDelete(space: LandlordSpaceDetail): void {
  pendingDeleteSpace.value = space;
}

function cancelDelete(): void {
  pendingDeleteSpace.value = null;
}

async function confirmDelete(): Promise<void> {
  if (!pendingDeleteSpace.value) return;
  const target = pendingDeleteSpace.value;
  feedbackMessage.value = null;
  await landlordStore.deleteSpace(target.id);
  pendingDeleteSpace.value = null;
  feedbackMessage.value = `Il locale "${target.title}" è stato eliminato correttamente.`;
}
</script>

<template>
  <section class="landlord-spaces-page" data-testid="landlord-spaces-page">
    <header class="page-header card">
      <div>
        <h1>I Miei Locali Commerciali</h1>
        <p class="subtitle">
          Gestisci visibilità, documentazione tecnica, calendario disponibilità e stato di pubblicazione.
        </p>
      </div>
      <div class="header-actions">
        <RouterLink to="/landlord" class="btn-secondary">← Dashboard</RouterLink>
        <RouterLink
          to="/landlord/spaces/new"
          class="btn-primary"
          data-testid="spaces-new-btn"
        >
          + Nuovo Locale
        </RouterLink>
      </div>
    </header>

    <div class="filter-tabs" role="tablist" aria-label="Filtra locali per stato">
      <button
        type="button"
        class="tab-btn"
        :class="{ active: selectedStatusFilter === 'ALL' }"
        @click="selectedStatusFilter = 'ALL'"
      >
        Tutti ({{ landlordStore.spaces.length }})
      </button>
      <button
        type="button"
        class="tab-btn"
        :class="{ active: selectedStatusFilter === 'FREE' }"
        @click="selectedStatusFilter = 'FREE'"
      >
        Pubblicati ({{ landlordStore.stats.free }})
      </button>
      <button
        type="button"
        class="tab-btn"
        :class="{ active: selectedStatusFilter === 'PENDING_VALIDATION' }"
        @click="selectedStatusFilter = 'PENDING_VALIDATION'"
      >
        In validazione ({{ landlordStore.stats.pending }})
      </button>
      <button
        type="button"
        class="tab-btn"
        :class="{ active: selectedStatusFilter === 'SUSPENDED' }"
        @click="selectedStatusFilter = 'SUSPENDED'"
      >
        Sospesi ({{ landlordStore.stats.suspended }})
      </button>
      <button
        type="button"
        class="tab-btn"
        :class="{ active: selectedStatusFilter === 'REJECTED' }"
        @click="selectedStatusFilter = 'REJECTED'"
      >
        Rifiutati ({{ landlordStore.stats.rejected }})
      </button>
    </div>

    <div v-if="feedbackMessage" class="alert-success" role="status">
      {{ feedbackMessage }}
    </div>
    <div v-if="landlordStore.errorMessage" class="alert-error" role="alert">
      {{ landlordStore.errorMessage }}
    </div>

    <div v-if="landlordStore.loading" class="card empty-box">
      Caricamento dei tuoi locali...
    </div>

    <div v-else-if="filteredSpaces.length === 0" class="card empty-box">
      <p>Nessun locale trovato per il filtro selezionato.</p>
      <RouterLink to="/landlord/spaces/new" class="btn-primary">
        Inserisci un nuovo locale
      </RouterLink>
    </div>

    <div v-else class="spaces-list">
      <article
        v-for="space in filteredSpaces"
        :key="space.id"
        class="space-row card"
        :data-testid="`landlord-space-card-${space.id}`"
      >
        <div class="space-thumb">
          <img
            v-if="space.coverPhotoUrl"
            :src="resolveApiUrl(space.coverPhotoUrl)"
            :alt="space.title"
          />
          <div v-else class="thumb-placeholder">Nessuna foto</div>
        </div>

        <div class="space-body">
          <div class="row-top">
            <span class="category-chip">{{ space.category }} · {{ space.district }}</span>
            <span
              class="status-badge"
              :class="`status-badge--${space.status.toLowerCase()}`"
              :data-testid="`space-status-badge-${space.id}`"
            >
              {{ statusLabels[space.status] }}
            </span>
          </div>

          <h2>{{ space.title }}</h2>
          <p class="address">{{ space.address }}</p>
          <p class="specs">
            <strong>{{ space.areaSqm }} mq</strong> ·
            <strong>€ {{ space.dailyRateEur }}/giorno</strong> ·
            Foto: {{ space.media.filter((m) => m.kind === "PHOTO").length }}/5 ·
            Planimetrie: {{ space.media.filter((m) => m.kind === "FLOORPLAN").length }}/5 ·
            Doc. Tecnici: {{ space.media.filter((m) => m.kind === "TECHNICAL_DOC").length }}/5
          </p>

          <div
            v-if="space.status === 'REJECTED' && space.rejectionReason"
            class="rejection-note"
            role="alert"
          >
            <strong>Motivazione rifiuto Admin:</strong> {{ space.rejectionReason }}
          </div>

          <div class="row-actions">
            <RouterLink
              :to="`/landlord/spaces/${space.id}/edit`"
              class="btn-action btn-action--edit"
              :data-testid="`edit-space-btn-${space.id}`"
            >
              Modifica & Allegati
            </RouterLink>

            <button
              v-if="space.status === 'FREE'"
              type="button"
              class="btn-action btn-action--warn"
              :disabled="landlordStore.actionLoading"
              :data-testid="`suspend-space-btn-${space.id}`"
              @click="handleSuspend(space)"
            >
              Sospendi Annuncio
            </button>

            <button
              v-if="space.status === 'SUSPENDED'"
              type="button"
              class="btn-action btn-action--success"
              :disabled="landlordStore.actionLoading"
              :data-testid="`reactivate-space-btn-${space.id}`"
              @click="handleReactivate(space)"
            >
              Riattiva Annuncio
            </button>

            <button
              type="button"
              class="btn-action btn-action--danger"
              :disabled="landlordStore.actionLoading"
              :data-testid="`delete-space-btn-${space.id}`"
              @click="requestDelete(space)"
            >
              Elimina
            </button>
          </div>
        </div>
      </article>
    </div>

    <div
      v-if="pendingDeleteSpace"
      class="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="delete-space-modal-title"
    >
      <div class="modal-card card">
        <h3 id="delete-space-modal-title">Conferma eliminazione locale</h3>
        <p>
          Sei sicuro di voler eliminare <strong>{{ pendingDeleteSpace.title }}</strong>?
          L'operazione non è consentita se sono presenti prenotazioni confermate o attive.
        </p>
        <div class="modal-actions">
          <button type="button" class="btn-secondary" @click="cancelDelete">Annulla</button>
          <button
            type="button"
            class="btn-action btn-action--danger"
            :disabled="landlordStore.actionLoading"
            data-testid="confirm-delete-space-btn"
            @click="confirmDelete"
          >
            Conferma Eliminazione
          </button>
        </div>
      </div>
    </div>
  </section>
</template>

<style scoped lang="scss">
.landlord-spaces-page {
  max-width: 1120px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 1.15rem;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  flex-wrap: wrap;

  h1 {
    margin: 0 0 0.25rem;
    font-size: 1.55rem;
    color: #1b4965;
  }

  .subtitle {
    margin: 0;
    color: #5c6773;
  }
}

.header-actions {
  display: flex;
  gap: 0.65rem;
  flex-wrap: wrap;
}

.btn-primary {
  background: #1b4965;
  color: #ffffff;
  text-decoration: none;
  padding: 0.6rem 1rem;
  border-radius: 9px;
  font-weight: 600;
}

.btn-secondary {
  background: #f1f5f9;
  color: #1e293b;
  border: 1px solid #cbd5e1;
  text-decoration: none;
  padding: 0.6rem 1rem;
  border-radius: 9px;
  font-weight: 600;
  cursor: pointer;
}

.filter-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
}

.tab-btn {
  background: #ffffff;
  border: 1px solid #cbd5e1;
  color: #475569;
  padding: 0.45rem 0.9rem;
  border-radius: 999px;
  font-weight: 600;
  font-size: 0.85rem;
  cursor: pointer;

  &.active {
    background: #1b4965;
    color: #ffffff;
    border-color: #1b4965;
  }
}

.spaces-list {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.space-row {
  display: grid;
  grid-template-columns: 200px 1fr;
  gap: 1.25rem;
  align-items: start;

  @media (max-width: 720px) {
    grid-template-columns: 1fr;
  }
}

.space-thumb {
  width: 100%;
  height: 150px;
  border-radius: 8px;
  overflow: hidden;
  background: #f1f5f9;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}

.thumb-placeholder {
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #64748b;
  font-size: 0.85rem;
  font-weight: 600;
}

.space-body {
  display: flex;
  flex-direction: column;
  gap: 0.45rem;

  h2 {
    margin: 0.15rem 0 0;
    font-size: 1.2rem;
    color: #1d242b;
  }
}

.row-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
  flex-wrap: wrap;
}

.category-chip {
  font-size: 0.76rem;
  font-weight: 700;
  color: #475569;
  background: #f1f5f9;
  padding: 2px 8px;
  border-radius: 6px;
}

.status-badge {
  font-size: 0.78rem;
  font-weight: 700;
  padding: 3px 10px;
  border-radius: 999px;

  &--free {
    background: #dcfce7;
    color: #166534;
  }

  &--pending_validation {
    background: #fef3c7;
    color: #92400e;
  }

  &--suspended {
    background: #e2e8f0;
    color: #334155;
  }

  &--rejected {
    background: #fee2e2;
    color: #991b1b;
  }

  &--occupied {
    background: #dbeafe;
    color: #1e40af;
  }
}

.address,
.specs {
  margin: 0;
  font-size: 0.9rem;
  color: #5c6773;
}

.rejection-note {
  background: #fef2f2;
  border: 1px solid #fecaca;
  color: #991b1b;
  padding: 0.55rem 0.75rem;
  border-radius: 8px;
  font-size: 0.88rem;
}

.row-actions {
  margin-top: 0.5rem;
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem;
}

.btn-action {
  padding: 0.45rem 0.85rem;
  border-radius: 8px;
  font-size: 0.85rem;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
  border: 1px solid transparent;

  &--edit {
    background: #e0f2fe;
    color: #075985;
    border-color: #bae6fd;
  }

  &--warn {
    background: #fef3c7;
    color: #92400e;
    border-color: #fde68a;
  }

  &--success {
    background: #dcfce7;
    color: #166534;
    border-color: #bbf7d0;
  }

  &--danger {
    background: #fee2e2;
    color: #991b1b;
    border-color: #fecaca;
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}

.alert-success {
  background: #ecfdf5;
  color: #065f46;
  border: 1px solid #a7f3d0;
  padding: 0.75rem 1rem;
  border-radius: 8px;
}

.alert-error {
  background: #fef2f2;
  color: #991b1b;
  border: 1px solid #fecaca;
  padding: 0.75rem 1rem;
  border-radius: 8px;
}

.empty-box {
  text-align: center;
  padding: 2rem;
  color: #5c6773;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
}

.modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  z-index: 1000;
}

.modal-card {
  max-width: 440px;
  width: 100%;

  h3 {
    margin: 0 0 0.5rem;
    color: #1d242b;
  }

  p {
    margin: 0 0 1rem;
    color: #475569;
  }
}

.modal-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.65rem;
}
</style>
