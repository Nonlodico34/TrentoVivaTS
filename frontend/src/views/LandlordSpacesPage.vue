<script setup lang="ts">
import { getCategoryLabel } from "@/utils/statusLabels";
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import ConfirmModal, { type ConfirmModalTone } from "@/components/common/ConfirmModal.vue";
import StatusBadge from "@/components/common/StatusBadge.vue";
import { resolveApiUrl } from "@/services/httpClient";
import { useLandlordSpacesStore } from "@/stores/landlordSpaces.store";
import { useToastStore } from "@/stores/toast.store";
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
const toastStore = useToastStore();
const feedbackMessage = ref<string | null>(null);

watch(feedbackMessage, (msg) => {
  if (!msg) return;
  toastStore.success(msg);
  feedbackMessage.value = null;
});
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
      message: `Vuoi sospendere "${space.title}"? Il locale verrà temporaneamente Sospeso dal catalogo pubblico dei Creatori senza annullare eventuali prenotazioni già confermate.`,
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
      feedbackMessage.value = `Il locale "${action.space.title}" è stato sospeso e Sospeso dal catalogo pubblico.`;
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
  <section class="mx-auto d-flex flex-column gap-3" style="max-width: 1140px" data-testid="landlord-spaces-page">
    <header class="tv-card p-4 d-flex flex-wrap justify-content-between align-items-center gap-3">
      <div>
        <h1 class="h3 fw-bold mb-1">I Miei Locali Commerciali</h1>
        <p class="text-secondary small mb-0">
          Gestisci visibilità, documentazione tecnica, calendario disponibilità e stato di pubblicazione.
        </p>
      </div>
      <div class="d-flex flex-wrap gap-2">
        <RouterLink to="/landlord" class="btn btn-outline-secondary fw-semibold">
          <i class="bi bi-arrow-left me-1" aria-hidden="true" /> Dashboard
        </RouterLink>
        <RouterLink
          to="/landlord/spaces/new"
          class="btn btn-primary fw-semibold"
          data-testid="spaces-new-btn"
        >
          <i class="bi bi-plus-lg me-1" aria-hidden="true" /> Nuovo Locale
        </RouterLink>
      </div>
    </header>

    <div class="tv-segmented tv-no-scrollbar" role="tablist" aria-label="Filtra locali per stato">
      <button
        type="button"
        role="tab"
        :aria-selected="selectedStatusFilter === 'ALL'"
        class="tv-seg-btn"
        :class="{ 'tv-seg-active': selectedStatusFilter === 'ALL' }"
        @click="selectedStatusFilter = 'ALL'"
      >
        <span>Tutti</span>
        <span class="tv-seg-count">{{ landlordStore.spaces.length }}</span>
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="selectedStatusFilter === 'FREE'"
        class="tv-seg-btn"
        :class="{ 'tv-seg-active': selectedStatusFilter === 'FREE' }"
        @click="selectedStatusFilter = 'FREE'"
      >
        <span>Pubblicati</span>
        <span class="tv-seg-count">{{ landlordStore.stats.free }}</span>
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="selectedStatusFilter === 'PENDING_VALIDATION'"
        class="tv-seg-btn"
        :class="{ 'tv-seg-active': selectedStatusFilter === 'PENDING_VALIDATION' }"
        @click="selectedStatusFilter = 'PENDING_VALIDATION'"
      >
        <span>In validazione</span>
        <span class="tv-seg-count">{{ landlordStore.stats.pending }}</span>
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="selectedStatusFilter === 'SUSPENDED'"
        class="tv-seg-btn"
        :class="{ 'tv-seg-active': selectedStatusFilter === 'SUSPENDED' }"
        @click="selectedStatusFilter = 'SUSPENDED'"
      >
        <span>Sospesi</span>
        <span class="tv-seg-count">{{ landlordStore.stats.suspended }}</span>
      </button>
      <button
        type="button"
        role="tab"
        :aria-selected="selectedStatusFilter === 'REJECTED'"
        class="tv-seg-btn"
        :class="{ 'tv-seg-active': selectedStatusFilter === 'REJECTED' }"
        @click="selectedStatusFilter = 'REJECTED'"
      >
        <span>Rifiutati</span>
        <span class="tv-seg-count">{{ landlordStore.stats.rejected }}</span>
      </button>
    </div>

    <div v-if="landlordStore.loading" class="tv-card p-5 text-center text-secondary">
      <div class="spinner-border text-primary mb-2" role="status" />
      <div>Caricamento dei tuoi locali...</div>
    </div>

    <div v-else-if="filteredSpaces.length === 0" class="tv-card p-5 text-center text-secondary">
      <p class="mb-3">Nessun locale trovato per il filtro selezionato.</p>
      <RouterLink to="/landlord/spaces/new" class="btn btn-primary fw-semibold">
        Inserisci un nuovo locale
      </RouterLink>
    </div>

    <div v-else class="d-flex flex-column gap-3">
      <article
        v-for="space in filteredSpaces"
        :key="space.id"
        class="tv-card p-3 p-md-4"
        :data-testid="`landlord-space-card-${space.id}`"
      >
        <div class="row g-3 align-items-start">
          <div class="col-12 col-md-3">
            <div class="rounded-3 overflow-hidden bg-light border" style="height: 155px">
              <img
                v-if="space.coverPhotoUrl"
                :src="resolveApiUrl(space.coverPhotoUrl)"
                :alt="space.title"
                class="w-100 h-100 object-fit-cover"
              />
              <div
                v-else
                class="w-100 h-100 d-flex align-items-center justify-content-center text-secondary small fw-semibold"
              >
                Nessuna foto
              </div>
            </div>
          </div>

          <div class="col-12 col-md-9 d-flex flex-column gap-2">
            <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
              <span class="tv-meta-tag">
                {{ getCategoryLabel(space.category) }} • {{ space.district }}
              </span>
              <span
                v-if="space.isHiddenByAdmin"
                class="badge rounded-pill bg-danger-subtle text-danger border border-danger-subtle px-3 py-1 fw-semibold d-inline-flex align-items-center gap-1"
                :data-testid="`space-status-badge-${space.id}`"
              >
                <i class="bi bi-eye-slash-fill" aria-hidden="true" />
                Sospeso (Admin)
              </span>
              <span
                v-else-if="space.isUnlisted"
                class="badge rounded-pill bg-warning-subtle text-warning-emphasis border border-warning-subtle px-3 py-1 fw-semibold d-inline-flex align-items-center gap-1"
                :data-testid="`space-status-badge-${space.id}`"
              >
                <i class="bi bi-pause-circle-fill" aria-hidden="true" />
                In pausa
              </span>
              <StatusBadge
                v-else
                :status="space.status"
                :data-testid="`space-status-badge-${space.id}`"
              />
            </div>

            <h2 class="h5 fw-bold mb-0">{{ space.title }}</h2>
            <p class="small text-secondary mb-0">{{ space.address }}</p>
            <p class="small text-secondary mb-0">
              <strong class="text-dark">{{ space.areaSqm }} mq</strong> •
              <strong class="text-primary">€ {{ space.dailyRateEur }}/giorno</strong> •
              Foto: {{ space.media.filter((m) => m.kind === "PHOTO").length }}/5 •
              Planimetrie: {{ space.media.filter((m) => m.kind === "FLOORPLAN").length }}/5 •
              Doc. Tecnici: {{ space.media.filter((m) => m.kind === "TECHNICAL_DOC").length }}/5
            </p>

            <div
              v-if="space.status === 'REJECTED' && space.rejectionReason"
              class="alert alert-danger py-2 px-3 small mb-0"
              role="alert"
            >
              <strong>Motivazione rifiuto Admin:</strong> {{ space.rejectionReason }}
            </div>

            <div class="pt-2 d-flex flex-wrap gap-2">
              <RouterLink
                :to="`/landlord/spaces/${space.id}/edit`"
                class="btn btn-sm btn-outline-primary fw-semibold"
                :data-testid="`edit-space-btn-${space.id}`"
              >
                <i class="bi bi-pencil-square me-1" aria-hidden="true" /> Modifica & Allegati
              </RouterLink>

              <button
                v-if="space.status === 'FREE' && !space.isUnlisted && !space.isHiddenByAdmin"
                type="button"
                class="btn btn-sm btn-outline-warning fw-semibold"
                :disabled="landlordStore.actionLoading"
                :data-testid="`suspend-space-btn-${space.id}`"
                @click="openActionModal('SUSPEND', space)"
              >
                Sospendi Annuncio
              </button>

              <button
                v-if="(space.isUnlisted || space.status === 'SUSPENDED') && !space.isHiddenByAdmin"
                type="button"
                class="btn btn-sm btn-outline-success fw-semibold"
                :disabled="landlordStore.actionLoading"
                :data-testid="`reactivate-space-btn-${space.id}`"
                @click="openActionModal('REACTIVATE', space)"
              >
                Riattiva Annuncio
              </button>

              <button
                type="button"
                class="btn btn-sm btn-outline-danger fw-semibold"
                :disabled="landlordStore.actionLoading"
                :data-testid="`delete-space-btn-${space.id}`"
                @click="openActionModal('DELETE', space)"
              >
                Elimina
              </button>
            </div>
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
