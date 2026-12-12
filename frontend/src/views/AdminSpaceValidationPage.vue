<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { httpClient, resolveApiUrl } from "@/services/httpClient";
import { useAdminSpacesStore } from "@/stores/adminSpaces.store";
import type { AdminSpaceDetail, SpaceMediaItem } from "@/types/api.types";

const adminStore = useAdminSpacesStore();

const rejectionReason = ref<string>("");
const validationInputError = ref<string | null>(null);
const feedbackMessage = ref<string | null>(null);
const downloadError = ref<string | null>(null);

const current = computed<AdminSpaceDetail | null>(() => adminStore.selectedSpace);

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
  <section class="admin-validation-page" data-testid="admin-validation-page">
    <header class="page-header card">
      <div>
        <span class="eyebrow">Back-Office Amministratore · Comune di Trento</span>
        <h1>Validazione Tecnica Locali Commerciali</h1>
        <p class="subtitle">
          Verifica requisiti urbanistici, planimetrie e certificazioni tecniche prima di autorizzare
          la pubblicazione degli spazi sfitti nel catalogo pubblico.
        </p>
      </div>
      <div class="queue-counter" data-testid="pending-queue-count">
        <span class="count-num">{{ adminStore.pendingSpaces.length }}</span>
        <span class="count-label">In attesa</span>
      </div>
    </header>

    <div v-if="feedbackMessage" class="alert-success" role="status" data-testid="admin-feedback">
      {{ feedbackMessage }}
    </div>
    <div v-if="adminStore.errorMessage" class="alert-error" role="alert">
      {{ adminStore.errorMessage }}
    </div>

    <div v-if="adminStore.loading && adminStore.pendingSpaces.length === 0" class="card empty-box">
      Caricamento coda di validazione...
    </div>

    <div v-else-if="adminStore.pendingSpaces.length === 0" class="card empty-box" data-testid="admin-empty-queue">
      <h2>Nessun locale in attesa di validazione</h2>
      <p>Tutte le richieste inserite dai Proprietari sono state esaminate.</p>
    </div>

    <div v-else class="validation-workspace">
      <aside class="queue-sidebar card" aria-label="Coda locali da validare">
        <h2>Coda Richieste ({{ adminStore.pendingSpaces.length }})</h2>
        <ul class="queue-list">
          <li v-for="item in adminStore.pendingSpaces" :key="item.id">
            <button
              type="button"
              class="queue-item-btn"
              :class="{ active: current?.id === item.id }"
              :data-testid="`pending-space-item-${item.id}`"
              @click="handleSelectQueueItem(item)"
            >
              <span class="q-cat">{{ item.category }}</span>
              <strong class="q-title">{{ item.title }}</strong>
              <span class="q-meta">{{ item.district }} · {{ item.areaSqm }} mq</span>
              <span class="q-owner">Proponente: {{ item.landlord.fullName }}</span>
            </button>
          </li>
        </ul>
      </aside>

      <article v-if="current" class="inspection-panel card" data-testid="admin-inspection-panel">
        <div class="inspection-header">
          <div>
            <span class="badge-pending">PENDING_VALIDATION</span>
            <h2>{{ current.title }}</h2>
            <p class="address-line">{{ current.address }} · {{ current.district }}</p>
          </div>
          <div class="rate-box">
            <strong>€ {{ current.dailyRateEur }}</strong>
            <span>/ giorno</span>
          </div>
        </div>

        <div class="landlord-box">
          <h3>Dati Proprietario Proponente</h3>
          <div class="landlord-grid">
            <div>
              <span class="lbl">Nominativo:</span>
              <strong>{{ current.landlord.fullName }}</strong>
            </div>
            <div>
              <span class="lbl">Email:</span>
              <span>{{ current.landlord.email }}</span>
            </div>
            <div v-if="current.landlord.phone">
              <span class="lbl">Telefono:</span>
              <span>{{ current.landlord.phone }}</span>
            </div>
            <div v-if="current.landlord.organizationName">
              <span class="lbl">Organizzazione:</span>
              <span>{{ current.landlord.organizationName }}</span>
            </div>
            <div v-if="current.landlord.vatOrTaxCode">
              <span class="lbl">P.IVA / C.F.:</span>
              <span>{{ current.landlord.vatOrTaxCode }}</span>
            </div>
          </div>
        </div>

        <div class="specs-box">
          <h3>Caratteristiche & Descrizione</h3>
          <p class="specs-line">
            Categoria: <strong>{{ current.category }}</strong> · Superficie:
            <strong>{{ current.areaSqm }} mq</strong> · Coordinate:
            <code>
              {{ current.location.coordinates[1].toFixed(4) }},
              {{ current.location.coordinates[0].toFixed(4) }}
            </code>
          </p>
          <p class="description-text">{{ current.description }}</p>
          <div v-if="current.amenities.length > 0" class="amenities-row">
            <span v-for="am in current.amenities" :key="am" class="amenity-chip">{{ am }}</span>
          </div>
        </div>

        <div class="media-review-section">
          <h3>Revisione Documentazione & Allegati</h3>
          <div v-if="downloadError" class="alert-error" role="alert">{{ downloadError }}</div>

          <div class="media-group">
            <h4>Documentazione Tecnica Riservata ({{ technicalDocs.length }})</h4>
            <p v-if="technicalDocs.length === 0" class="muted-note">
              Nessun certificato tecnico PDF allegato dal Proprietario.
            </p>
            <ul v-else class="doc-list">
              <li v-for="doc in technicalDocs" :key="doc.id || doc.url">
                <span>
                  <strong>{{ doc.originalName || "Certificato tecnico.pdf" }}</strong>
                  ({{ formatBytes(doc.sizeBytes) }})
                  <template v-if="doc.caption"> · {{ doc.caption }}</template>
                </span>
                <button
                  type="button"
                  class="btn-download"
                  :data-testid="`download-tech-doc-${doc.id}`"
                  @click="handleDownloadDocument(doc)"
                >
                  Scarica PDF
                </button>
              </li>
            </ul>
          </div>

          <div class="media-group">
            <h4>Planimetrie ({{ floorplans.length }})</h4>
            <p v-if="floorplans.length === 0" class="muted-note">
              Nessuna planimetria allegata.
            </p>
            <ul v-else class="doc-list">
              <li v-for="plan in floorplans" :key="plan.id || plan.url">
                <span>
                  <strong>{{ plan.originalName || "Planimetria" }}</strong>
                  ({{ formatBytes(plan.sizeBytes) }})
                </span>
                <button
                  type="button"
                  class="btn-download"
                  @click="handleDownloadDocument(plan)"
                >
                  Apri / Scarica
                </button>
              </li>
            </ul>
          </div>

          <div class="media-group">
            <h4>Galleria Fotografica ({{ photos.length }})</h4>
            <p v-if="photos.length === 0" class="muted-note">Nessuna fotografia caricata.</p>
            <div v-else class="photos-grid">
              <a
                v-for="photo in photos"
                :key="photo.id || photo.url"
                :href="resolveApiUrl(photo.url)"
                target="_blank"
                rel="noopener noreferrer"
                class="photo-card"
              >
                <img :src="resolveApiUrl(photo.url)" :alt="photo.originalName || current.title" />
              </a>
            </div>
          </div>
        </div>

        <div class="decision-box">
          <h3>Esito Istruttoria Amministrativa</h3>

          <div class="reject-field">
            <label for="admin-rejection-reason">
              Motivazione rifiuto (obbligatoria solo in caso di respingimento)
            </label>
            <textarea
              id="admin-rejection-reason"
              v-model="rejectionReason"
              rows="3"
              maxlength="500"
              placeholder="Es. Certificato di conformità impianto elettrico scaduto o planimetria non leggibile..."
              data-testid="admin-rejection-reason-input"
            ></textarea>
            <p v-if="validationInputError" class="field-error" role="alert">
              {{ validationInputError }}
            </p>
          </div>

          <div class="decision-actions">
            <button
              type="button"
              class="btn-reject"
              :disabled="adminStore.actionLoading"
              data-testid="admin-reject-space-btn"
              @click="handleReject"
            >
              Rifiuta con Motivazione
            </button>
            <button
              type="button"
              class="btn-approve"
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
  </section>
</template>

<style scoped lang="scss">
.admin-validation-page {
  max-width: 1180px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
}

.page-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1rem;
  flex-wrap: wrap;

  h1 {
    margin: 0.15rem 0 0.35rem;
    font-size: 1.55rem;
    color: #1b4965;
  }

  .subtitle {
    margin: 0;
    color: #5c6773;
    max-width: 680px;
  }
}

.eyebrow {
  font-size: 0.76rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #0f766e;
}

.queue-counter {
  background: #fef3c7;
  border: 1px solid #fde68a;
  color: #92400e;
  border-radius: 12px;
  padding: 0.65rem 1.15rem;
  text-align: center;

  .count-num {
    display: block;
    font-size: 1.6rem;
    font-weight: 800;
    line-height: 1.1;
  }

  .count-label {
    font-size: 0.78rem;
    font-weight: 700;
    text-transform: uppercase;
  }
}

.validation-workspace {
  display: grid;
  grid-template-columns: 320px 1fr;
  gap: 1.2rem;
  align-items: start;

  @media (max-width: 880px) {
    grid-template-columns: 1fr;
  }
}

.queue-sidebar h2 {
  margin: 0 0 0.85rem;
  font-size: 1.08rem;
  color: #1b4965;
}

.queue-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.6rem;
}

.queue-item-btn {
  width: 100%;
  text-align: left;
  background: #f8fafc;
  border: 1px solid #cbd5e1;
  border-radius: 10px;
  padding: 0.75rem;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 0.2rem;
  transition: border-color 0.15s ease, background-color 0.15s ease;

  &:hover {
    border-color: #1b4965;
  }

  &.active {
    background: #eff6ff;
    border-color: #1b4965;
    box-shadow: 0 0 0 2px rgba(27, 73, 101, 0.15);
  }
}

.q-cat {
  font-size: 0.72rem;
  font-weight: 700;
  color: #0f766e;
  text-transform: uppercase;
}

.q-title {
  font-size: 0.95rem;
  color: #1e293b;
}

.q-meta,
.q-owner {
  font-size: 0.8rem;
  color: #64748b;
}

.inspection-panel {
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
}

.inspection-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  border-bottom: 1px solid #e2e8f0;
  padding-bottom: 1rem;

  h2 {
    margin: 0.35rem 0 0.2rem;
    font-size: 1.35rem;
    color: #1d242b;
  }

  .address-line {
    margin: 0;
    color: #5c6773;
  }
}

.badge-pending {
  display: inline-block;
  background: #fef3c7;
  color: #92400e;
  font-size: 0.74rem;
  font-weight: 800;
  padding: 2px 9px;
  border-radius: 999px;
}

.rate-box {
  background: #f1f5f9;
  padding: 0.55rem 0.9rem;
  border-radius: 10px;
  text-align: right;

  strong {
    display: block;
    font-size: 1.25rem;
    color: #1b4965;
  }

  span {
    font-size: 0.78rem;
    color: #64748b;
  }
}

.landlord-box {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 0.9rem 1rem;

  h3 {
    margin: 0 0 0.65rem;
    font-size: 0.98rem;
    color: #1b4965;
  }
}

.landlord-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 0.5rem;
  font-size: 0.88rem;

  .lbl {
    color: #64748b;
    margin-right: 0.35rem;
  }
}

.specs-box {
  h3 {
    margin: 0 0 0.45rem;
    font-size: 1.02rem;
    color: #1b4965;
  }

  .specs-line {
    margin: 0 0 0.5rem;
    font-size: 0.9rem;
    color: #334155;
  }

  .description-text {
    margin: 0 0 0.75rem;
    color: #1e293b;
    line-height: 1.5;
  }
}

.amenities-row {
  display: flex;
  flex-wrap: wrap;
  gap: 0.45rem;
}

.amenity-chip {
  background: #e0f2fe;
  color: #075985;
  font-size: 0.78rem;
  font-weight: 600;
  padding: 3px 9px;
  border-radius: 999px;
}

.media-review-section {
  border-top: 1px solid #e2e8f0;
  padding-top: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.9rem;

  h3 {
    margin: 0;
    font-size: 1.05rem;
    color: #1b4965;
  }
}

.media-group {
  h4 {
    margin: 0 0 0.45rem;
    font-size: 0.92rem;
    color: #334155;
  }
}

.muted-note {
  margin: 0;
  font-size: 0.85rem;
  color: #64748b;
}

.doc-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;

  li {
    background: #f8fafc;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    padding: 0.55rem 0.8rem;
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 0.75rem;
    font-size: 0.88rem;
  }
}

.btn-download {
  background: #1b4965;
  color: #ffffff;
  border: none;
  border-radius: 6px;
  padding: 0.38rem 0.75rem;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
}

.photos-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(130px, 1fr));
  gap: 0.65rem;
}

.photo-card {
  display: block;
  height: 96px;
  border-radius: 8px;
  overflow: hidden;
  border: 1px solid #cbd5e1;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }
}

.decision-box {
  border-top: 1px solid #e2e8f0;
  padding-top: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.85rem;

  h3 {
    margin: 0;
    font-size: 1.05rem;
    color: #1b4965;
  }
}

.reject-field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;

  label {
    font-size: 0.85rem;
    font-weight: 600;
    color: #334155;
  }

  textarea {
    padding: 0.6rem 0.75rem;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    font-family: inherit;
    font-size: 0.92rem;
  }
}

.field-error {
  margin: 0;
  color: #b91c1c;
  font-size: 0.84rem;
  font-weight: 600;
}

.decision-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.btn-approve {
  background: #2a9d8f;
  color: #ffffff;
  border: none;
  padding: 0.68rem 1.2rem;
  border-radius: 9px;
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}

.btn-reject {
  background: #fee2e2;
  color: #991b1b;
  border: 1px solid #fecaca;
  padding: 0.68rem 1.1rem;
  border-radius: 9px;
  font-weight: 700;
  cursor: pointer;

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
  padding: 2.2rem 1rem;
  color: #5c6773;

  h2 {
    margin: 0 0 0.4rem;
    color: #1b4965;
  }
}
</style>
