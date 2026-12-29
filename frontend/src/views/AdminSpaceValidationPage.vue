<script setup lang="ts">
import { getCategoryLabel } from "@/utils/statusLabels";
import StatusBadge from "@/components/common/StatusBadge.vue";
import TrentoMap from "@/components/map/TrentoMap.vue";
import { computed, onMounted, ref, watch } from "vue";
import { httpClient, resolveApiUrl } from "@/services/httpClient";
import { useAdminSpacesStore } from "@/stores/adminSpaces.store";
import { useToastStore } from "@/stores/toast.store";
import type { AdminSpaceDetail, MapPinItem, SpaceMediaItem } from "@/types/api.types";

const adminStore = useAdminSpacesStore();

const rejectionReason = ref<string>("");
const validationInputError = ref<string | null>(null);
const toastStore = useToastStore();
const feedbackMessage = ref<string | null>(null);
const downloadError = ref<string | null>(null);

watch(feedbackMessage, (msg) => {
  if (!msg) return;
  toastStore.success(msg);
  feedbackMessage.value = null;
});

watch(downloadError, (msg) => {
  if (!msg) return;
  toastStore.error(msg);
  downloadError.value = null;
});

const current = computed<AdminSpaceDetail | null>(() => adminStore.selectedSpace);

const adminPreviewPins = computed<MapPinItem[]>(() => {
  if (!current.value) return [];
  return [
    {
      id: current.value.id,
      kind: "SPACE",
      title: current.value.title,
      subtitle: current.value.district,
      category: current.value.category,
      address: current.value.address,
      district: current.value.district,
      latitude: current.value.location.coordinates[1],
      longitude: current.value.location.coordinates[0],
      badgeText: "In verifica",
      coverImageUrl: null,
      detailRoute: `/spaces/${current.value.id}`,
      metaPrimary: getCategoryLabel(current.value.category),
      metaSecondary: current.value.district
    }
  ];
});

const photos = computed<SpaceMediaItem[]>(() =>
  (current.value?.media ?? []).filter((m) => m.kind === "PHOTO")
);
const floorplans = computed<SpaceMediaItem[]>(() =>
  (current.value?.media ?? []).filter((m) => m.kind === "FLOORPLAN")
);
const technicalDocs = computed<SpaceMediaItem[]>(() =>
  (current.value?.media ?? []).filter((m) => m.kind === "TECHNICAL_DOC")
);

onMounted(async () => {
  await adminStore.fetchPendingSpaces();
});

function handleSelectQueueItem(space: AdminSpaceDetail): void {
  adminStore.selectSpace(space);
  rejectionReason.value = "";
  validationInputError.value = null;
  downloadError.value = null;
}

async function handleApprove(): Promise<void> {
  if (!current.value) return;
  const target = current.value;
  feedbackMessage.value = null;
  validationInputError.value = null;
  downloadError.value = null;

  try {
    await adminStore.approveSpace(target.id);
    rejectionReason.value = "";
    feedbackMessage.value = `Locale "${target.title}" approvato e pubblicato nel catalogo pubblico (FREE). Notifica inviata al Proprietario.`;
  } catch {
    // Errore già esposto nello store
  }
}

async function handleReject(): Promise<void> {
  if (!current.value) return;
  const target = current.value;
  feedbackMessage.value = null;
  validationInputError.value = null;
  downloadError.value = null;

  const trimmed = rejectionReason.value.trim();
  if (trimmed.length < 5) {
    validationInputError.value =
      "Inserisci una motivazione tecnica dettagliata (almeno 5 caratteri) prima di rifiutare l'annuncio.";
    return;
  }

  try {
    await adminStore.rejectSpace(target.id, trimmed);
    rejectionReason.value = "";
    feedbackMessage.value = `Locale "${target.title}" rifiutato (REJECTED). Motivazione registrata e notificata al Proprietario.`;
  } catch {
    // Errore già esposto nello store
  }
}

async function handleDownloadDocument(item: SpaceMediaItem): Promise<void> {
  downloadError.value = null;
  try {
    const downloadPath =
      item.id && current.value
        ? `/api/v1/spaces/${current.value.id}/media/${item.id}/download`
        : item.url;
    const blob = await httpClient.downloadBlob(downloadPath);
    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = item.originalName || "allegato-tecnico.pdf";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(objectUrl);
  } catch {
    downloadError.value = "Impossibile scaricare il documento tecnico selezionato.";
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
</script>

<template>
  <section class="mx-auto d-flex flex-column gap-4" style="max-width: 1200px" data-testid="admin-validation-page">
    <header class="tv-card p-4 d-flex flex-wrap justify-content-between align-items-center gap-3">
      <div>
        <span class="tv-eyebrow d-inline-block mb-1">
          Back-Office Amministratore • Comune di Trento
        </span>
        <h1 class="h3 fw-bold mb-1">Validazione Tecnica Locali Commerciali</h1>
        <p class="text-secondary small mb-0" style="max-width: 700px">
          Verifica requisiti urbanistici, planimetrie e certificazioni tecniche prima di autorizzare
          la pubblicazione degli spazi sfitti nel catalogo pubblico.
        </p>
      </div>
      <div
        class="border rounded-3 px-4 py-2 text-center" style="background-color: rgba(154, 103, 0, 0.1); border-color: rgba(154, 103, 0, 0.25) !important; color: #9A6700"
        data-testid="pending-queue-count"
      >
        <span class="d-block fs-3 fw-bold lh-1">{{ adminStore.pendingSpaces.length }}</span>
        <span class="small fw-bold text-uppercase">In attesa</span>
      </div>
    </header>

    <div v-if="adminStore.loading && adminStore.pendingSpaces.length === 0" class="tv-card p-5 text-center text-secondary">
      <div class="spinner-border text-primary mb-2" role="status" />
      <div>Caricamento coda di validazione...</div>
    </div>

    <div
      v-else-if="adminStore.pendingSpaces.length === 0"
      class="tv-card p-5 text-center text-secondary"
      data-testid="admin-empty-queue"
    >
      <h2 class="h5 fw-bold text-dark mb-1">Nessun locale in attesa di validazione</h2>
      <p class="small mb-0">Tutte le richieste inserite dai Proprietari sono state esaminate.</p>
    </div>

    <div v-else class="row g-4 align-items-start">
      <aside class="col-12 col-lg-4" aria-label="Coda locali da validare">
        <div class="tv-card p-3 p-md-4">
          <h2 class="h6 fw-bold mb-3">Coda Richieste ({{ adminStore.pendingSpaces.length }})</h2>
          <div class="d-flex flex-column gap-2">
            <button
              v-for="item in adminStore.pendingSpaces"
              :key="item.id"
              type="button"
              class="btn text-start border rounded-3 p-3 d-flex flex-column gap-1"
              :class="current?.id === item.id ? 'bg-primary-subtle border-primary' : 'bg-light-subtle'"
              :data-testid="`pending-space-item-${item.id}`"
              @click="handleSelectQueueItem(item)"
            >
              <span class="small fw-bold text-primary text-uppercase">{{ getCategoryLabel(item.category) }}</span>
              <strong class="text-dark">{{ item.title }}</strong>
              <span class="small text-secondary">{{ item.district }} • {{ item.areaSqm }} mq</span>
              <span class="small text-secondary">Proponente: {{ item.landlord.fullName }}</span>
            </button>
          </div>
        </div>
      </aside>

      <div class="col-12 col-lg-8">
        <article
          v-if="current"
          class="tv-card p-4 d-flex flex-column gap-4"
          data-testid="admin-inspection-panel"
        >
          <div class="d-flex flex-wrap justify-content-between align-items-start gap-3 pb-3 border-bottom">
            <div>
              <StatusBadge :status="current.status" class="mb-2" />
              <h2 class="h4 fw-bold mb-1">{{ current.title }}</h2>
              <p class="small text-secondary mb-0">{{ current.address }} • {{ current.district }}</p>
            </div>
            <div class="bg-light border rounded-3 px-3 py-2 text-end">
              <strong class="d-block fs-5 text-primary">€ {{ current.dailyRateEur }}</strong>
              <span class="small text-secondary">/ giorno</span>
            </div>
          </div>

          <div class="bg-light border rounded-4 p-3">
            <h3 class="h6 fw-bold mb-2">Dati Proprietario Proponente</h3>
            <div class="row g-2 small">
              <div class="col-12 col-sm-6">
                <span class="text-secondary me-1">Nominativo:</span>
                <strong>{{ current.landlord.fullName }}</strong>
              </div>
              <div class="col-12 col-sm-6">
                <span class="text-secondary me-1">Email:</span>
                <span>{{ current.landlord.email }}</span>
              </div>
              <div v-if="current.landlord.phone" class="col-12 col-sm-6">
                <span class="text-secondary me-1">Telefono:</span>
                <span>{{ current.landlord.phone }}</span>
              </div>
              <div v-if="current.landlord.organizationName" class="col-12 col-sm-6">
                <span class="text-secondary me-1">Organizzazione:</span>
                <span>{{ current.landlord.organizationName }}</span>
              </div>
              <div v-if="current.landlord.vatOrTaxCode" class="col-12 col-sm-6">
                <span class="text-secondary me-1">P.IVA / C.F.:</span>
                <span>{{ current.landlord.vatOrTaxCode }}</span>
              </div>
            </div>
          </div>

          <div>
            <h3 class="h6 fw-bold mb-2">Caratteristiche & Descrizione</h3>
            <p class="small text-secondary mb-2">
              Categoria: <strong class="text-dark">{{ getCategoryLabel(current.category) }}</strong> • Superficie:
              <strong class="text-dark">{{ current.areaSqm }} mq</strong>
            </p>
            <p class="text-dark small lh-base mb-3">{{ current.description }}</p>
            <div v-if="current.amenities.length > 0" class="d-flex flex-wrap gap-2 mb-3">
              <span
                v-for="am in current.amenities"
                :key="am"
                class="tv-meta-tag tv-meta-tag--neutral"
              >
                {{ am }}
              </span>
            </div>
            <TrentoMap :pins="adminPreviewPins" :compact="true" />
          </div>

          <div class="border-top pt-3 d-flex flex-column gap-3">
            <h3 class="h6 fw-bold mb-0">Revisione Documentazione & Allegati</h3>
            <div>
              <h4 class="small fw-bold text-secondary mb-2">
                Documentazione Tecnica Riservata ({{ technicalDocs.length }})
              </h4>
              <p v-if="technicalDocs.length === 0" class="small text-secondary mb-0">
                Nessun certificato tecnico PDF allegato dal Proprietario.
              </p>
              <ul v-else class="list-group">
                <li
                  v-for="doc in technicalDocs"
                  :key="doc.id || doc.url"
                  class="list-group-item d-flex justify-content-between align-items-center gap-2 small"
                >
                  <span>
                    <strong>{{ doc.originalName || "Certificato tecnico.pdf" }}</strong>
                    ({{ formatBytes(doc.sizeBytes) }})
                    <template v-if="doc.caption"> • {{ doc.caption }}</template>
                  </span>
                  <button
                    type="button"
                    class="btn btn-sm btn-primary fw-semibold"
                    :data-testid="`download-tech-doc-${doc.id}`"
                    @click="handleDownloadDocument(doc)"
                  >
                    Scarica PDF
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h4 class="small fw-bold text-secondary mb-2">
                Planimetrie ({{ floorplans.length }})
              </h4>
              <p v-if="floorplans.length === 0" class="small text-secondary mb-0">
                Nessuna planimetria allegata.
              </p>
              <ul v-else class="list-group">
                <li
                  v-for="plan in floorplans"
                  :key="plan.id || plan.url"
                  class="list-group-item d-flex justify-content-between align-items-center gap-2 small"
                >
                  <span>
                    <strong>{{ plan.originalName || "Planimetria" }}</strong>
                    ({{ formatBytes(plan.sizeBytes) }})
                  </span>
                  <button
                    type="button"
                    class="btn btn-sm btn-outline-primary fw-semibold"
                    @click="handleDownloadDocument(plan)"
                  >
                    Apri / Scarica
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h4 class="small fw-bold text-secondary mb-2">
                Galleria Fotografica ({{ photos.length }})
              </h4>
              <p v-if="photos.length === 0" class="small text-secondary mb-0">
                Nessuna fotografia caricata.
              </p>
              <div v-else class="row g-2">
                <div v-for="photo in photos" :key="photo.id || photo.url" class="col-6 col-sm-4 col-md-3">
                  <a
                    :href="resolveApiUrl(photo.url)"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="d-block rounded-3 overflow-hidden border"
                    style="height: 96px"
                  >
                    <img
                      :src="resolveApiUrl(photo.url)"
                      :alt="photo.originalName || current.title"
                      class="w-100 h-100 object-fit-cover"
                    />
                  </a>
                </div>
              </div>
            </div>
          </div>

          <div class="border-top pt-3 d-flex flex-column gap-3">
            <h3 class="h6 fw-bold mb-0">Esito Istruttoria Amministrativa</h3>

            <div>
              <label for="admin-rejection-reason" class="form-label small fw-semibold mb-1">
                Motivazione rifiuto (obbligatoria solo in caso di respingimento)
              </label>
              <textarea
                id="admin-rejection-reason"
                v-model="rejectionReason"
                rows="3"
                maxlength="500"
                class="form-control"
                placeholder="Es. Certificato di conformità impianto elettrico scaduto o planimetria non leggibile..."
                data-testid="admin-rejection-reason-input"
              ></textarea>
              <p v-if="validationInputError" class="small text-danger fw-semibold mt-1 mb-0" role="alert">
                {{ validationInputError }}
              </p>
            </div>

            <div class="d-flex flex-wrap justify-content-end gap-2">
              <button
                type="button"
                class="btn btn-outline-danger fw-semibold"
                :disabled="adminStore.actionLoading"
                data-testid="admin-reject-space-btn"
                @click="handleReject"
              >
                Rifiuta con Motivazione
              </button>
              <button
                type="button"
                class="btn btn-success fw-semibold px-4"
                :disabled="adminStore.actionLoading"
                data-testid="admin-approve-space-btn"
                @click="handleApprove"
              >
                {{
                  adminStore.actionLoading
                    ? "Elaborazione..."
                    : "Approva e Pubblica nel Catalogo"
                }}
              </button>
            </div>
          </div>
        </article>
      </div>
    </div>
  </section>
</template>
