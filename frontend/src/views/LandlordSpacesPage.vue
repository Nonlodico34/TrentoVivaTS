<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import ConfirmModal, { type ConfirmModalTone } from "@/components/common/ConfirmModal.vue";
import StatusBadge from "@/components/common/StatusBadge.vue";
import { resolveApiUrl } from "@/services/httpClient";
import { useLandlordSpacesStore } from "@/stores/landlordSpaces.store";
import type { LandlordSpaceDetail, SpaceStatus } from "@/types/api.types";

type SpaceLifecycleAction = "SUSPEND" | "REACTIVATE" | "DELETE";

interface PendingActionState {
  type: SpaceLifecycleAction;
  space: LandlordSpaceDetail;
  title: string;
  message: string;
  confirmLabel: string;
  tone: ConfirmModalTone;
  confirmTestId: string;
}

const landlordStore = useLandlordSpacesStore();

const selectedStatusFilter = ref<"ALL" | SpaceStatus>("ALL");
const feedbackMessage = ref<string | null>(null);
const pendingAction = ref<PendingActionState | null>(null);

const filteredSpaces = computed(() => {
  if (selectedStatusFilter.value === "ALL") {
    return landlordStore.spaces;
  }
  return landlordStore.spaces.filter((s) => s.status === selectedStatusFilter.value);
});

onMounted(async () => {
  await landlordStore.fetchMySpaces();
});

function openActionModal(type: SpaceLifecycleAction, space: LandlordSpaceDetail): void {
  feedbackMessage.value = null;
  if (type === "SUSPEND") {
    pendingAction.value = {
      type,
      space,
      title: "Sospendi annuncio locale",
      message: `Vuoi sospendere "${space.title}"? Il locale verrà temporaneamente nascosto dal catalogo pubblico dei Creatori senza annullare eventuali prenotazioni già confermate.`,
      confirmLabel: "Conferma Sospensione",
      tone: "warning",
      confirmTestId: "confirm-suspend-space-btn"
    };
    return;
  }

  if (type === "REACTIVATE") {
    pendingAction.value = {
      type,
      space,
      title: "Riattiva annuncio locale",
      message: `Vuoi riattivare "${space.title}" e renderlo nuovamente visibile e prenotabile nel catalogo pubblico?`,
      confirmLabel: "Conferma Riattivazione",
      tone: "primary",
      confirmTestId: "confirm-reactivate-space-btn"
    };
    return;
  }

  pendingAction.value = {
    type: "DELETE",
    space,
    title: "Conferma eliminazione locale",
    message: `Sei sicuro di voler eliminare definitivamente "${space.title}"? L'operazione non è consentita in presenza di prenotazioni confermate o attive.`,
    confirmLabel: "Conferma Eliminazione",
    tone: "danger",
    confirmTestId: "confirm-delete-space-btn"
  };
}

function closeActionModal(): void {
  pendingAction.value = null;
}

async function executePendingAction(): Promise<void> {
  if (!pendingAction.value) return;
  const action = pendingAction.value;
  feedbackMessage.value = null;

  try {
    if (action.type === "SUSPEND") {
      await landlordStore.suspendSpace(action.space.id);
      feedbackMessage.value = `Il locale "${action.space.title}" è stato sospeso e nascosto dal catalogo pubblico.`;
    } else if (action.type === "REACTIVATE") {
      await landlordStore.reactivateSpace(action.space.id);
      feedbackMessage.value = `Il locale "${action.space.title}" è stato riattivato ed è nuovamente visibile.`;
    } else {
      await landlordStore.deleteSpace(action.space.id);
      feedbackMessage.value = `Il locale "${action.space.title}" è stato eliminato correttamente.`;
    }
  } finally {
    pendingAction.value = null;
  }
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
            <StatusBadge
              :status="space.status"
              :data-testid="`space-status-badge-${space.id}`"
            />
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
              @click="openActionModal('SUSPEND', space)"
            >
              Sospendi Annuncio
            </button>

            <button
              v-if="space.status === 'SUSPENDED'"
              type="button"
              class="btn-action btn-action--success"
              :disabled="landlordStore.actionLoading"
              :data-testid="`reactivate-space-btn-${space.id}`"
              @click="openActionModal('REACTIVATE', space)"
            >
              Riattiva Annuncio
            </button>

            <button
              type="button"
              class="btn-action btn-action--danger"
              :disabled="landlordStore.actionLoading"
              :data-testid="`delete-space-btn-${space.id}`"
              @click="openActionModal('DELETE', space)"
            >
              Elimina
            </button>
          </div>
        </div>
      </article>
    </div>

    <ConfirmModal
      :open="Boolean(pendingAction)"
      :title="pendingAction?.title || ''"
      :message="pendingAction?.message || ''"
      :confirm-label="pendingAction?.confirmLabel"
      :tone="pendingAction?.tone"
      :loading="landlordStore.actionLoading"
      :confirm-test-id="pendingAction?.confirmTestId"
      @cancel="closeActionModal"
      @confirm="executePendingAction"
    />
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
</style>
