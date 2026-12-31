<script setup lang="ts">
import { getSpaceStatusLabel } from "@/utils/statusLabels";
import { formatDate } from "@/utils/dateFormatter";
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";
import StatusBadge from "@/components/common/StatusBadge.vue";
import MediaDropzone from "@/components/landlord/MediaDropzone.vue";
import TrentoMap from "@/components/map/TrentoMap.vue";
import { HttpClientError } from "@/services/httpClient";
import { useLandlordSpacesStore } from "@/stores/landlordSpaces.store";
import { useToastStore } from "@/stores/toast.store";
import type { GeoPoint, MapPinItem, SpaceMediaKind } from "@/types/api.types";

const route = useRoute();
const landlordStore = useLandlordSpacesStore();

const spaceId = computed<string>(() => String(route.params.id ?? ""));

const categories = [
  "Negozio / Retail",
  "Galleria / Esposizione",
  "Laboratorio Artigianale",
  "Pop-up Store",
  "Spazio Eventi / Cultura",
  "Ufficio / Coworking"
];

const districts = [
  "Centro Storico",
  "San Martino",
  "Piedicastello",
  "Cristo Re",
  "Bolghera",
  "Solteri"
];



const title = ref<string>("");
const category = ref<string>(categories[0]);
const district = ref<string>(districts[0]);
const address = ref<string>("");
const previewLocation = ref<GeoPoint | null>(null);
const previewDisplayName = ref<string>("");
const previewAddressKey = ref<string>("");
const geocodingLoading = ref<boolean>(false);
const geocodingError = ref<string | null>(null);
const areaSqm = ref<number>(50);

function normalizeAddressForCheck(val: string): string {
  return val.trim().replace(/\s+/g, " ").toLowerCase();
}

const isAddressChangedFromSaved = computed<boolean>(() => {
  const saved = landlordStore.currentSpace;
  if (!saved) return false;
  return normalizeAddressForCheck(address.value) !== normalizeAddressForCheck(saved.address);
});

const isPreviewFresh = computed<boolean>(
  () =>
    previewLocation.value !== null &&
    normalizeAddressForCheck(address.value) === previewAddressKey.value
);

const previewMapPins = computed<MapPinItem[]>(() => {
  const saved = landlordStore.currentSpace;
  const loc = isPreviewFresh.value ? previewLocation.value : saved?.location ?? null;
  if (!loc) return [];
  return [
    {
      id: saved?.id ?? "preview-edit-space",
      kind: "SPACE",
      title: title.value.trim() || "Locale",
      subtitle: district.value,
      category: category.value,
      address: address.value.trim(),
      district: district.value,
      latitude: loc.coordinates[1],
      longitude: loc.coordinates[0],
      badgeText: isAddressChangedFromSaved.value && isPreviewFresh.value ? "Nuova posizione" : "Posizione attuale",
      coverImageUrl: null,
      detailRoute: "/landlord/spaces",
      metaPrimary: category.value,
      metaSecondary: district.value
    }
  ];
});

async function handleVerifyAddress(): Promise<void> {
  geocodingError.value = null;
  const cleanAddr = address.value.trim();
  if (cleanAddr.length < 5) {
    geocodingError.value = "Inserisci almeno 5 caratteri per verificare l'indirizzo.";
    return;
  }
  geocodingLoading.value = true;
  try {
    const result = await landlordStore.geocodeAddress(cleanAddr, district.value);
    previewLocation.value = result.location;
    previewDisplayName.value = result.displayName;
    previewAddressKey.value = normalizeAddressForCheck(cleanAddr);
  } catch (err) {
    geocodingError.value =
      err instanceof HttpClientError
        ? err.message
        : "Impossibile localizzare l'indirizzo nell'area di Trento.";
  } finally {
    geocodingLoading.value = false;
  }
}
const dailyRateEur = ref<number>(90);
const description = ref<string>("");
const amenitiesText = ref<string>("");

const cadastralData = ref<string>("");
const intendedUse = ref<string>("");
const setupHours = ref<string>("");
const openingHours = ref<string>("");
const handoverHours = ref<string>("");
const securityDepositEur = ref<number>(0);
const utilitiesIncluded = ref<boolean>(true);
const rcInsuranceRequired = ref<boolean>(false);
const rcInsuranceMinCoverageEur = ref<number | "">("");
const cancellationPenaltyPolicy = ref<string>("");

const unavailablePeriods = ref<Array<{ startDate: string; endDate: string; reason: string }>>([]);
const newBlockStart = ref<string>("");
const newBlockEnd = ref<string>("");
const newBlockReason = ref<string>("");

const toastStore = useToastStore();
const feedbackMessage = ref<string | null>(null);
const localError = ref<string | null>(null);

watch(feedbackMessage, (msg) => {
  if (!msg) return;
  toastStore.success(msg);
  feedbackMessage.value = null;
});

watch(localError, (msg) => {
  if (!msg) return;
  toastStore.error(msg);
  localError.value = null;
});

const space = computed(() => landlordStore.currentSpace);
const photoItems = computed(() => (space.value?.media ?? []).filter((m) => m.kind === "PHOTO"));
const floorplanItems = computed(() =>
  (space.value?.media ?? []).filter((m) => m.kind === "FLOORPLAN")
);
const technicalDocItems = computed(() =>
  (space.value?.media ?? []).filter((m) => m.kind === "TECHNICAL_DOC")
);

function syncFormFromCurrentSpace(): void {
  const current = landlordStore.currentSpace;
  if (!current) return;
  title.value = current.title;
  category.value = current.category;
  district.value = current.district;
  address.value = current.address;
  previewLocation.value = current.location;
  previewDisplayName.value = current.address;
  previewAddressKey.value = normalizeAddressForCheck(current.address);
  geocodingError.value = null;
  areaSqm.value = current.areaSqm;
  dailyRateEur.value = current.dailyRateEur;
  description.value = current.description;
  amenitiesText.value = current.amenities.join(", ");
  cadastralData.value = current.contractDetails?.cadastralData ?? "";
  intendedUse.value = current.contractDetails?.intendedUse ?? "";
  setupHours.value = current.contractDetails?.setupHours ?? "";
  openingHours.value = current.contractDetails?.openingHours ?? "";
  handoverHours.value = current.contractDetails?.handoverHours ?? "";
  securityDepositEur.value = current.contractDetails?.securityDepositEur ?? 0;
  utilitiesIncluded.value = current.contractDetails?.utilitiesIncluded ?? true;
  rcInsuranceRequired.value = current.contractDetails?.rcInsuranceRequired ?? false;
  rcInsuranceMinCoverageEur.value = current.contractDetails?.rcInsuranceMinCoverageEur ?? "";
  cancellationPenaltyPolicy.value = current.contractDetails?.cancellationPenaltyPolicy ?? "";
  unavailablePeriods.value = current.unavailablePeriods.map((p) => ({
    startDate: p.startDate,
    endDate: p.endDate,
    reason: p.reason ?? ""
  }));
}

onMounted(async () => {
  if (!spaceId.value) return;
  await landlordStore.fetchMySpaceById(spaceId.value);
  syncFormFromCurrentSpace();
});

async function handleSaveDetails(): Promise<void> {
  feedbackMessage.value = null;
  localError.value = null;

  const parsedAmenities = amenitiesText.value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  try {
    const updated = await landlordStore.updateSpace(spaceId.value, {
      title: title.value.trim(),
      category: category.value,
      district: district.value,
      address: address.value.trim(),
      areaSqm: Number(areaSqm.value),
      dailyRateEur: Number(dailyRateEur.value),
      description: description.value.trim(),
      amenities: parsedAmenities,
      contractDetails: {
        cadastralData: cadastralData.value.trim(),
        intendedUse: intendedUse.value.trim(),
        setupHours: setupHours.value.trim(),
        openingHours: openingHours.value.trim(),
        handoverHours: handoverHours.value.trim(),
        securityDepositEur: Math.max(0, Number(securityDepositEur.value) || 0),
        utilitiesIncluded: utilitiesIncluded.value,
        rcInsuranceRequired: rcInsuranceRequired.value,
        ...(rcInsuranceRequired.value && Number(rcInsuranceMinCoverageEur.value) > 0
          ? { rcInsuranceMinCoverageEur: Number(rcInsuranceMinCoverageEur.value) }
          : {}),
        cancellationPenaltyPolicy: cancellationPenaltyPolicy.value.trim()
      }
    });
    syncFormFromCurrentSpace();
    feedbackMessage.value =
      updated.status === "PENDING_VALIDATION"
        ? "Modifiche salvate: l'annuncio è stato reinviato in coda di validazione Admin."
        : "Dettagli del locale aggiornati correttamente.";
  } catch {
    localError.value = landlordStore.errorMessage || "Impossibile salvare le modifiche.";
  }
}

function addBlockPeriod(): void {
  localError.value = null;
  if (!newBlockStart.value || !newBlockEnd.value) {
    localError.value = "Seleziona entrambe le date di indisponibilità.";
    return;
  }
  if (newBlockStart.value > newBlockEnd.value) {
    localError.value = "La data iniziale non può essere successiva alla data finale.";
    return;
  }
  unavailablePeriods.value.push({
    startDate: newBlockStart.value,
    endDate: newBlockEnd.value,
    reason: newBlockReason.value.trim()
  });
  newBlockStart.value = "";
  newBlockEnd.value = "";
  newBlockReason.value = "";
}

function removeBlockPeriod(index: number): void {
  unavailablePeriods.value.splice(index, 1);
}

async function handleSavePeriods(): Promise<void> {
  feedbackMessage.value = null;
  localError.value = null;
  try {
    await landlordStore.setUnavailablePeriods(
      spaceId.value,
      unavailablePeriods.value.map((p) => ({
        startDate: p.startDate,
        endDate: p.endDate,
        ...(p.reason ? { reason: p.reason } : {})
      }))
    );
    syncFormFromCurrentSpace();
    feedbackMessage.value = "Calendario indisponibilità aggiornato correttamente.";
  } catch {
    localError.value =
      landlordStore.errorMessage || "Impossibile salvare le finestre di indisponibilità.";
  }
}

async function handleImmediateUpload(payload: {
  file: File;
  kind: SpaceMediaKind;
  caption?: string;
}): Promise<void> {
  feedbackMessage.value = null;
  localError.value = null;
  try {
    await landlordStore.uploadSpaceMedia(
      spaceId.value,
      payload.file,
      payload.kind,
      payload.caption
    );
    feedbackMessage.value = `Allegato "${payload.file.name}" caricato correttamente.`;
  } catch {
    localError.value = landlordStore.errorMessage || "Errore durante il caricamento del file.";
  }
}

async function handleImmediateDelete(mediaId: string): Promise<void> {
  feedbackMessage.value = null;
  localError.value = null;
  try {
    await landlordStore.deleteSpaceMedia(spaceId.value, mediaId);
    feedbackMessage.value = "Allegato rimosso correttamente.";
  } catch {
    localError.value = landlordStore.errorMessage || "Impossibile eliminare l'allegato.";
  }
}
async function handleReorderPhotos(mediaIds: string[]): Promise<void> {
  if (!space.value) return;
  try {
    await landlordStore.reorderSpacePhotos(space.value.id, mediaIds);
  } catch (err) {
    toastStore.error(err instanceof Error ? err.message : "Impossibile riordinare le foto.");
  }
}
</script>

<template>
  <section class="mx-auto d-flex flex-column gap-4" style="max-width: 980px" data-testid="edit-space-page">
    <header class="tv-card p-4 d-flex flex-wrap justify-content-between align-items-center gap-3">
      <div>
        <span class="tv-eyebrow d-inline-block mb-1">
          Gestione Locale
        </span>
        <h1 class="h3 fw-bold mb-2">{{ space?.title || "Modifica Locale" }}</h1>
        <p v-if="space" class="small text-secondary mb-0 d-inline-flex align-items-center gap-2">
          <span>Stato attuale:</span>
          <span
            v-if="space.isHiddenByAdmin"
            class="badge rounded-pill bg-danger-subtle text-danger border border-danger-subtle px-3 py-1 fw-semibold d-inline-flex align-items-center gap-1"
          >
            <i class="bi bi-eye-slash-fill" aria-hidden="true" />
            Sospeso (Admin)
          </span>
          <span
            v-else-if="space.isUnlisted"
            class="badge rounded-pill bg-warning-subtle text-warning-emphasis border border-warning-subtle px-3 py-1 fw-semibold d-inline-flex align-items-center gap-1"
          >
            <i class="bi bi-pause-circle-fill" aria-hidden="true" />
            In pausa
          </span>
          <StatusBadge v-else :status="space.status" :custom-label="getSpaceStatusLabel(space.status, true)" />
        </p>
        <div
          v-if="space && space.isHiddenByAdmin"
          class="alert alert-danger border border-danger-subtle rounded-4 p-3 mt-3 mb-0 d-flex align-items-start gap-2"
          role="alert"
        >
          <i class="bi bi-eye-slash-fill fs-5 mt-1 flex-shrink-0" aria-hidden="true" />
          <div>
            <div class="fw-bold">Locale Sospeso da un amministratore</div>
            <div class="small">
              Questo annuncio non è visibile nel catalogo pubblico e non può essere riattivato autonomamente.
            </div>
            <div v-if="space.hiddenReason" class="small mt-1">
              <strong>Motivazione:</strong> {{ space.hiddenReason }}
            </div>
          </div>
        </div>
      </div>
      <RouterLink to="/landlord/spaces" class="btn btn-outline-secondary fw-semibold">
        <i class="bi bi-arrow-left me-1" aria-hidden="true" /> Torna ai Miei Locali
      </RouterLink>
    </header>

    <div
      v-if="space?.status === 'REJECTED' && space.rejectionReason"
      class="tv-card p-4 bg-danger-subtle border border-danger-subtle"
      role="alert"
    >
      <h2 class="h6 fw-bold text-danger mb-1">Annuncio Rifiutato in Validazione</h2>
      <p class="small text-danger-emphasis mb-1">
        <strong>Motivazione dell'Amministratore:</strong> {{ space.rejectionReason }}
      </p>
      <p class="small text-danger-emphasis mb-0">
        Aggiorna i dati o carica la documentazione integrativa richiesta e salva: l'annuncio tornerà
        automaticamente in validazione.
      </p>
    </div>

    <div v-if="landlordStore.loading && !space" class="tv-card p-5 text-center text-secondary">
      <div class="spinner-border text-primary mb-2" role="status" />
      <div>Caricamento scheda locale...</div>
    </div>

    <template v-else-if="space">
      <form class="tv-card p-4" @submit.prevent="handleSaveDetails">
        <h2 class="h5 fw-bold mb-3">1. Informazioni Commerciali & Tecniche</h2>

        <div class="row g-3">
          <div class="col-12 col-md-6">
            <label for="edit-title" class="form-label small fw-semibold mb-1">Titolo annuncio</label>
            <input id="edit-title" v-model="title" type="text" class="form-control" required minlength="4" />
          </div>

          <div class="col-12 col-md-6">
            <label for="edit-category" class="form-label small fw-semibold mb-1">Categoria</label>
            <select id="edit-category" v-model="category" class="form-select">
              <option v-for="cat in categories" :key="cat" :value="cat">{{ cat }}</option>
            </select>
          </div>

          <div class="col-12 col-md-8">
            <label for="edit-address" class="form-label small fw-semibold mb-1">Indirizzo</label>
            <div class="input-group">
              <input
                id="edit-address"
                v-model="address"
                type="text"
                class="form-control"
                required
                minlength="5"
                data-testid="edit-space-address"
              />
              <button
                type="button"
                class="btn btn-outline-primary fw-semibold"
                :disabled="geocodingLoading || address.trim().length < 5"
                data-testid="edit-space-verify-address"
                @click="handleVerifyAddress"
              >
                <span
                  v-if="geocodingLoading"
                  class="spinner-border spinner-border-sm me-1"
                  role="status"
                  aria-hidden="true"
                />
                <i v-else class="bi bi-geo-alt me-1" aria-hidden="true" />
                Verifica su mappa
              </button>
            </div>
            <div class="form-text small">
              Se modifichi l'indirizzo, la posizione sulla mappa verrà ricalcolata automaticamente al salvataggio.
            </div>
          </div>

          <div class="col-12 col-md-4">
            <label for="edit-district" class="form-label small fw-semibold mb-1">Quartiere</label>
            <select id="edit-district" v-model="district" class="form-select">
              <option v-for="dist in districts" :key="dist" :value="dist">{{ dist }}</option>
            </select>
          </div>

          <div v-if="geocodingError" class="col-12">
            <div class="alert alert-warning py-2 px-3 small mb-0" role="alert">
              <i class="bi bi-exclamation-triangle me-1" aria-hidden="true" />
              {{ geocodingError }}
            </div>
          </div>

          <div v-if="previewMapPins.length > 0" class="col-12">
            <div class="border rounded-3 p-3 bg-light">
              <p v-if="isAddressChangedFromSaved && !isPreviewFresh" class="small text-secondary mb-2">
                <i class="bi bi-info-circle me-1" aria-hidden="true" />
                Indirizzo modificato: verrà ricalcolato automaticamente al salvataggio (oppure premi «Verifica su mappa»).
              </p>
              <p v-else-if="isAddressChangedFromSaved && isPreviewFresh" class="small text-success fw-semibold mb-2">
                <i class="bi bi-check-circle me-1" aria-hidden="true" />
                Nuova posizione verificata: <span class="text-dark fw-normal">{{ previewDisplayName }}</span>
              </p>
              <p v-else class="small text-secondary mb-2">
                <i class="bi bi-geo-alt me-1 text-primary" aria-hidden="true" />
                Posizione salvata: <strong class="text-dark">{{ space.address }}</strong>
              </p>
              <TrentoMap :pins="previewMapPins" :compact="true" />
            </div>
          </div>

          <div class="col-12 col-md-6">
            <label for="edit-area" class="form-label small fw-semibold mb-1">Superficie (mq)</label>
            <input id="edit-area" v-model.number="areaSqm" type="number" class="form-control" min="5" required />
          </div>

          <div class="col-12 col-md-6">
            <label for="edit-rate" class="form-label small fw-semibold mb-1">Tariffa giornaliera (EUR)</label>
            <input id="edit-rate" v-model.number="dailyRateEur" type="number" class="form-control" min="1" required />
          </div>
        </div>

        <div class="mt-3">
          <label for="edit-amenities" class="form-label small fw-semibold mb-1">
            Dotazioni (separate da virgola)
          </label>
          <input id="edit-amenities" v-model="amenitiesText" type="text" class="form-control" />
        </div>

        <div class="mt-3">
          <label for="edit-description" class="form-label small fw-semibold mb-1">Descrizione</label>
          <textarea
            id="edit-description"
            v-model="description"
            rows="4"
            class="form-control"
            required
            minlength="10"
          ></textarea>
        </div>

        <hr class="my-4" />
        <h3 class="h6 fw-bold mb-1">Dati contrattuali e condizioni operative</h3>
        <p class="small text-secondary mb-3">
          Riportati nel contratto di locazione transitoria generato per ogni prenotazione.
        </p>
        <div class="row g-3">
          <div class="col-12 col-md-6">
            <label for="edit-cadastral" class="form-label small fw-semibold mb-1">Estremi catastali</label>
            <input
              id="edit-cadastral"
              v-model="cadastralData"
              type="text"
              maxlength="200"
              class="form-control"
              placeholder="Es. C.C. Trento, P.ed. 120/2, Sub. 4"
            />
          </div>
          <div class="col-12 col-md-6">
            <label for="edit-intended-use" class="form-label small fw-semibold mb-1">Destinazione d'uso</label>
            <input
              id="edit-intended-use"
              v-model="intendedUse"
              type="text"
              maxlength="150"
              class="form-control"
              placeholder="Es. C/1 — Negozi e botteghe"
            />
          </div>
          <div class="col-12 col-md-4">
            <label for="edit-setup-hours" class="form-label small fw-semibold mb-1">Orari allestimento</label>
            <input
              id="edit-setup-hours"
              v-model="setupHours"
              type="text"
              maxlength="120"
              class="form-control"
              placeholder="Es. 08:00 - 10:00"
            />
          </div>
          <div class="col-12 col-md-4">
            <label for="edit-opening-hours" class="form-label small fw-semibold mb-1">Orari apertura al pubblico</label>
            <input
              id="edit-opening-hours"
              v-model="openingHours"
              type="text"
              maxlength="120"
              class="form-control"
              placeholder="Es. 10:00 - 19:30"
            />
          </div>
          <div class="col-12 col-md-4">
            <label for="edit-handover-hours" class="form-label small fw-semibold mb-1">Orari riconsegna chiavi</label>
            <input
              id="edit-handover-hours"
              v-model="handoverHours"
              type="text"
              maxlength="120"
              class="form-control"
              placeholder="Es. 19:30 - 21:00"
            />
          </div>
          <div class="col-12 col-md-4">
            <label for="edit-deposit" class="form-label small fw-semibold mb-1">Deposito cauzionale (EUR)</label>
            <input
              id="edit-deposit"
              v-model.number="securityDepositEur"
              type="number"
              min="0"
              max="100000"
              step="10"
              class="form-control"
            />
          </div>
          <div class="col-12 col-md-4 d-flex align-items-end">
            <div class="form-check form-switch mb-2">
              <input
                id="edit-utilities"
                v-model="utilitiesIncluded"
                class="form-check-input"
                type="checkbox"
              />
              <label class="form-check-label small fw-semibold" for="edit-utilities">
                Utenze incluse nel canone
              </label>
            </div>
          </div>
          <div class="col-12 col-md-4 d-flex align-items-end">
            <div class="form-check form-switch mb-2">
              <input
                id="edit-rc-required"
                v-model="rcInsuranceRequired"
                class="form-check-input"
                type="checkbox"
              />
              <label class="form-check-label small fw-semibold" for="edit-rc-required">
                Polizza RC obbligatoria
              </label>
            </div>
          </div>
          <div v-if="rcInsuranceRequired" class="col-12 col-md-4">
            <label for="edit-rc-coverage" class="form-label small fw-semibold mb-1">
              Massimale minimo RC (EUR)
            </label>
            <input
              id="edit-rc-coverage"
              v-model="rcInsuranceMinCoverageEur"
              type="number"
              min="0"
              max="10000000"
              step="10000"
              class="form-control"
              placeholder="Es. 500000"
            />
          </div>
          <div class="col-12" :class="rcInsuranceRequired ? 'col-md-8' : ''">
            <label for="edit-penalty" class="form-label small fw-semibold mb-1">
              Penali / policy di cancellazione
            </label>
            <textarea
              id="edit-penalty"
              v-model="cancellationPenaltyPolicy"
              rows="2"
              maxlength="500"
              class="form-control"
              placeholder="Es. Cancellazione gratuita fino a 7 giorni prima; 50% di penale oltre tale termine."
            ></textarea>
          </div>
        </div>

        <div class="mt-4 d-flex justify-content-end">
          <button
            type="submit"
            class="btn btn-primary fw-semibold px-4"
            :disabled="landlordStore.actionLoading"
            data-testid="save-edit-space-btn"
          >
            {{ landlordStore.actionLoading ? "Salvataggio..." : "Salva Dati Locale" }}
          </button>
        </div>
      </form>

      <section class="tv-card p-4">
        <h2 class="h5 fw-bold mb-3">2. Foto, Planimetrie e Allegati Tecnici</h2>
        <div class="d-flex flex-column gap-3">
          <MediaDropzone
            kind="PHOTO"
            title="Fotografie del Locale"
            hint="Formati JPG, PNG, WEBP (max 5 foto)."
            :existing-items="photoItems"
            :disabled="landlordStore.actionLoading"
            @select-file="handleImmediateUpload"
            @delete-existing="handleImmediateDelete"
          @reorder="handleReorderPhotos" />

          <MediaDropzone
            kind="FLOORPLAN"
            title="Planimetrie"
            hint="Formati PDF, JPG, PNG, WEBP (max 5 allegati)."
            :existing-items="floorplanItems"
            :disabled="landlordStore.actionLoading"
            @select-file="handleImmediateUpload"
            @delete-existing="handleImmediateDelete"
          />

          <MediaDropzone
            kind="TECHNICAL_DOC"
            title="Documentazione Tecnica (PDF riservato)"
            hint="Certificati di conformità, agibilità, visure catastali (solo PDF)."
            :existing-items="technicalDocItems"
            :disabled="landlordStore.actionLoading"
            @select-file="handleImmediateUpload"
            @delete-existing="handleImmediateDelete"
          />
        </div>
      </section>

      <section class="tv-card p-4">
        <h2 class="h5 fw-bold mb-3">3. Calendario Indisponibilità Manuale</h2>
        <div class="row g-2 align-items-center">
          <div class="col-12 col-md-3">
            <input v-model="newBlockStart" type="date" class="form-control" aria-label="Inizio periodo" />
          </div>
          <div class="col-12 col-md-3">
            <input v-model="newBlockEnd" type="date" class="form-control" aria-label="Fine periodo" />
          </div>
          <div class="col-12 col-md-4">
            <input
              v-model="newBlockReason"
              type="text"
              class="form-control"
              placeholder="Motivo blocco (opzionale)"
            />
          </div>
          <div class="col-12 col-md-2 d-grid">
            <button type="button" class="btn btn-outline-secondary fw-semibold" @click="addBlockPeriod">
              + Aggiungi periodo
            </button>
          </div>
        </div>

        <ul v-if="unavailablePeriods.length > 0" class="list-group mt-3">
          <li
            v-for="(period, idx) in unavailablePeriods"
            :key="`${period.startDate}-${idx}`"
            class="list-group-item d-flex justify-content-between align-items-center small"
          >
            <span>
              Dal <strong>{{ formatDate(period.startDate) }}</strong> al <strong>{{ formatDate(period.endDate) }}</strong>
              <template v-if="period.reason"> — {{ period.reason }}</template>
            </span>
            <button
              type="button"
              class="btn btn-link btn-sm text-danger fw-semibold text-decoration-none p-0"
              @click="removeBlockPeriod(idx)"
            >
              Rimuovi
            </button>
          </li>
        </ul>
        <p v-else class="small text-secondary mt-3 mb-0">Nessun blocco manuale configurato.</p>

        <div class="mt-4 d-flex justify-content-end">
          <button
            type="button"
            class="btn btn-primary fw-semibold px-4"
            :disabled="landlordStore.actionLoading"
            @click="handleSavePeriods"
          >
            Aggiorna Calendario Indisponibilità
          </button>
        </div>
      </section>
    </template>
  </section>
</template>
