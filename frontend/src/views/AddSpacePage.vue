<script setup lang="ts">
import { formatDate } from "@/utils/dateFormatter";
import { computed, ref, watch } from "vue";
import { RouterLink, useRouter } from "vue-router";
import MediaDropzone, { type QueuedMediaFile } from "@/components/landlord/MediaDropzone.vue";
import TrentoMap from "@/components/map/TrentoMap.vue";
import { HttpClientError } from "@/services/httpClient";
import { useLandlordSpacesStore } from "@/stores/landlordSpaces.store";
import { useToastStore } from "@/stores/toast.store";
import type { GeoPoint, MapPinItem, SpaceMediaKind } from "@/types/api.types";

const landlordStore = useLandlordSpacesStore();
const router = useRouter();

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

const presetAmenities = [
  "Wi-Fi Fibra",
  "Vetrina su strada",
  "Servizi igienici",
  "Accessibile disabili",
  "Climatizzazione / Riscaldamento",
  "Impianto illuminazione",
  "Magazzino / Retro"
];

const title = ref<string>("");
const category = ref<string>(categories[0]);
const district = ref<string>(districts[0]);
const address = ref<string>("");
const verifiedLocation = ref<GeoPoint | null>(null);
const verifiedDisplayName = ref<string>("");
const verifiedAddressKey = ref<string>("");
const geocodingLoading = ref<boolean>(false);
const geocodingError = ref<string | null>(null);
const areaSqm = ref<number>(55);

function normalizeAddressForCheck(val: string): string {
  return val.trim().replace(/\s+/g, " ").toLowerCase();
}

const isAddressVerified = computed<boolean>(
  () =>
    verifiedLocation.value !== null &&
    normalizeAddressForCheck(address.value) === verifiedAddressKey.value
);

const previewMapPins = computed<MapPinItem[]>(() => {
  if (!isAddressVerified.value || !verifiedLocation.value) return [];
  return [
    {
      id: "preview-new-space",
      kind: "SPACE",
      title: title.value.trim() || "Nuovo locale",
      subtitle: district.value,
      category: category.value,
      address: address.value.trim(),
      district: district.value,
      latitude: verifiedLocation.value.coordinates[1],
      longitude: verifiedLocation.value.coordinates[0],
      badgeText: "Anteprima posizione",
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
    verifiedLocation.value = result.location;
    verifiedDisplayName.value = result.displayName;
    verifiedAddressKey.value = normalizeAddressForCheck(cleanAddr);
  } catch (err) {
    verifiedLocation.value = null;
    verifiedDisplayName.value = "";
    verifiedAddressKey.value = "";
    geocodingError.value =
      err instanceof HttpClientError
        ? err.message
        : "Impossibile localizzare l'indirizzo nell'area di Trento.";
  } finally {
    geocodingLoading.value = false;
  }
}
const dailyRateEur = ref<number>(95);
const description = ref<string>("");
const selectedAmenities = ref<string[]>(["Wi-Fi Fibra", "Vetrina su strada"]);
const customAmenity = ref<string>("");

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
const blockStart = ref<string>("");
const blockEnd = ref<string>("");
const blockReason = ref<string>("");

const queuedMedia = ref<QueuedMediaFile[]>([]);
const toastStore = useToastStore();
const formError = ref<string | null>(null);

watch(formError, (msg) => {
  if (!msg) return;
  toastStore.error(msg);
  formError.value = null;
});
const uploadProgressText = ref<string | null>(null);

const queuedPhotos = computed(() => queuedMedia.value.filter((q) => q.kind === "PHOTO"));
const queuedFloorplans = computed(() => queuedMedia.value.filter((q) => q.kind === "FLOORPLAN"));
const queuedTechDocs = computed(() => queuedMedia.value.filter((q) => q.kind === "TECHNICAL_DOC"));

const customAmenities = computed<string[]>(() =>
  selectedAmenities.value.filter((item) => !presetAmenities.includes(item))
);

function addCustomAmenity(): void {
  const clean = customAmenity.value.trim();
  if (!clean) return;
  if (!selectedAmenities.value.includes(clean)) {
    selectedAmenities.value.push(clean);
  }
  customAmenity.value = "";
}

function removeCustomAmenity(amenity: string): void {
  selectedAmenities.value = selectedAmenities.value.filter((item) => item !== amenity);
}

function addUnavailableWindow(): void {
  formError.value = null;
  if (!blockStart.value || !blockEnd.value) {
    formError.value = "Seleziona sia la data di inizio che la data di fine indisponibilità.";
    return;
  }
  if (blockStart.value > blockEnd.value) {
    formError.value = "La data di inizio indisponibilità deve precedere o coincidere con la fine.";
    return;
  }
  unavailablePeriods.value.push({
    startDate: blockStart.value,
    endDate: blockEnd.value,
    reason: blockReason.value.trim()
  });
  blockStart.value = "";
  blockEnd.value = "";
  blockReason.value = "";
}

function removeUnavailableWindow(index: number): void {
  unavailablePeriods.value.splice(index, 1);
}

function handleQueueFile(payload: { file: File; kind: SpaceMediaKind; caption?: string }): void {
  queuedMedia.value.push({
    localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    file: payload.file,
    kind: payload.kind,
    ...(payload.caption ? { caption: payload.caption } : {})
  });
}

function handleRemoveQueued(localId: string): void {
  queuedMedia.value = queuedMedia.value.filter((q) => q.localId !== localId);
}

async function handleSubmit(): Promise<void> {
  formError.value = null;
  uploadProgressText.value = null;

  if (title.value.trim().length < 4) {
    formError.value = "Il titolo del locale deve contenere almeno 4 caratteri.";
    return;
  }
  if (description.value.trim().length < 10) {
    formError.value = "Inserisci una descrizione dettagliata di almeno 10 caratteri.";
    return;
  }
  if (address.value.trim().length < 5) {
    formError.value = "Inserisci l'indirizzo completo del locale.";
    return;
  }

  try {
    const created = await landlordStore.createSpace({
      title: title.value.trim(),
      description: description.value.trim(),
      category: category.value,
      address: address.value.trim(),
      district: district.value,
      areaSqm: Number(areaSqm.value),
      dailyRateEur: Number(dailyRateEur.value),
      amenities: [...selectedAmenities.value],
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
      },
      ...(unavailablePeriods.value.length > 0
        ? {
            unavailablePeriods: unavailablePeriods.value.map((p) => ({
              startDate: p.startDate,
              endDate: p.endDate,
              ...(p.reason ? { reason: p.reason } : {})
            }))
          }
        : {})
    });

    if (queuedMedia.value.length > 0) {
      for (let i = 0; i < queuedMedia.value.length; i += 1) {
        const item = queuedMedia.value[i];
        uploadProgressText.value = `Caricamento allegato ${i + 1} di ${queuedMedia.value.length}: ${item.file.name}...`;
        await landlordStore.uploadSpaceMedia(created.id, item.file, item.kind, item.caption);
      }
    }

    await router.push("/landlord/spaces");
  } catch {
    formError.value =
      landlordStore.errorMessage || "Errore durante l'invio dell'annuncio in validazione.";
  } finally {
    uploadProgressText.value = null;
  }
}
</script>

<template>
  <section class="mx-auto d-flex flex-column gap-4" style="max-width: 980px" data-testid="add-space-page">
    <header class="tv-card p-4 d-flex flex-wrap justify-content-between align-items-center gap-3">
      <div>
        <span class="tv-eyebrow d-inline-block mb-1">
          Nuovo Spazio Commerciale
        </span>
        <h1 class="h3 fw-bold mb-1">Inserisci un Locale in Validazione</h1>
        <p class="text-secondary small mb-0" style="max-width: 680px">
          Compila i dati tecnici e allega foto, planimetrie e certificazioni PDF. L'annuncio verrà
          inviato agli Amministratori del Comune per la verifica prima della pubblicazione.
        </p>
      </div>
      <RouterLink to="/landlord/spaces" class="btn btn-outline-secondary fw-semibold">
        <i class="bi bi-arrow-left me-1" aria-hidden="true" /> Annulla
      </RouterLink>
    </header>

    <div v-if="uploadProgressText" class="alert alert-info py-2 px-3 small mb-0" role="status">
      {{ uploadProgressText }}
    </div>

    <form class="d-flex flex-column gap-4" @submit.prevent="handleSubmit">
      <section class="tv-card p-4">
        <h2 class="h5 fw-bold mb-3">1. Dati Principali & Ubicazione</h2>

        <div class="row g-3">
          <div class="col-12 col-md-6">
            <label for="space-title" class="form-label small fw-semibold mb-1">Titolo annuncio *</label>
            <input
              id="space-title"
              v-model="title"
              type="text"
              class="form-control"
              required
              minlength="4"
              maxlength="140"
              placeholder="Es. Bottega Storica Via Belenzani con due vetrine"
              data-testid="add-space-title"
            />
          </div>

          <div class="col-12 col-md-6">
            <label for="space-category" class="form-label small fw-semibold mb-1">Categoria commerciale *</label>
            <select
              id="space-category"
              v-model="category"
              class="form-select"
              data-testid="add-space-category"
            >
              <option v-for="cat in categories" :key="cat" :value="cat">{{ cat }}</option>
            </select>
          </div>

          <div class="col-12 col-md-8">
            <label for="space-address" class="form-label small fw-semibold mb-1">Indirizzo civico (Trento) *</label>
            <div class="input-group">
              <input
                id="space-address"
                v-model="address"
                type="text"
                class="form-control"
                required
                minlength="5"
                placeholder="Es. Via Rodolfo Belenzani 18, 38122 Trento TN"
                data-testid="add-space-address"
              />
              <button
                type="button"
                class="btn btn-outline-primary fw-semibold"
                :disabled="geocodingLoading || address.trim().length < 5"
                data-testid="add-space-verify-address"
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
              La posizione sulla mappa viene calcolata automaticamente dall'indirizzo al salvataggio.
            </div>
          </div>

          <div class="col-12 col-md-4">
            <label for="space-district" class="form-label small fw-semibold mb-1">Circoscrizione / Quartiere *</label>
            <select
              id="space-district"
              v-model="district"
              class="form-select"
              data-testid="add-space-district"
            >
              <option v-for="dist in districts" :key="dist" :value="dist">{{ dist }}</option>
            </select>
          </div>

          <div v-if="geocodingError" class="col-12">
            <div class="alert alert-warning py-2 px-3 small mb-0" role="alert">
              <i class="bi bi-exclamation-triangle me-1" aria-hidden="true" />
              {{ geocodingError }}
            </div>
          </div>

          <div v-else-if="isAddressVerified" class="col-12">
            <div class="border rounded-3 p-3 bg-light">
              <p class="small text-success fw-semibold mb-2">
                <i class="bi bi-check-circle me-1" aria-hidden="true" />
                Indirizzo localizzato: <span class="text-dark fw-normal">{{ verifiedDisplayName }}</span>
              </p>
              <TrentoMap :pins="previewMapPins" :compact="true" />
            </div>
          </div>

          <div class="col-12 col-md-6">
            <label for="space-area" class="form-label small fw-semibold mb-1">Superficie (mq) *</label>
            <input
              id="space-area"
              v-model.number="areaSqm"
              type="number"
              class="form-control"
              min="5"
              step="1"
              required
              data-testid="add-space-area"
            />
          </div>

          <div class="col-12 col-md-6">
            <label for="space-rate" class="form-label small fw-semibold mb-1">Tariffa (EUR / giorno) *</label>
            <input
              id="space-rate"
              v-model.number="dailyRateEur"
              type="number"
              class="form-control"
              min="1"
              step="1"
              required
              data-testid="add-space-rate"
            />
          </div>
        </div>

        <div class="mt-3">
          <label for="space-desc" class="form-label small fw-semibold mb-1">
            Descrizione dettagliata dello spazio *
          </label>
          <textarea
            id="space-desc"
            v-model="description"
            rows="4"
            class="form-control"
            required
            minlength="10"
            maxlength="2000"
            placeholder="Descrivi caratteristiche architettoniche, visibilità pedonale, altezza soffitti, impianti e destinazioni d'uso consigliate..."
            data-testid="add-space-description"
          ></textarea>
        </div>
      </section>

      <section class="tv-card p-4">
        <h2 class="h5 fw-bold mb-3">2. Dotazioni & Calendario Indisponibilità Iniziale</h2>

        <div class="d-flex flex-wrap gap-2 mb-3">
          <label
            v-for="amenity in presetAmenities"
            :key="amenity"
            class="tv-check-chip"
            :class="{ 'tv-check-chip--checked': selectedAmenities.includes(amenity) }"
          >
            <input
              v-model="selectedAmenities"
              type="checkbox"
              class="form-check-input m-0 flex-shrink-0"
              :value="amenity"
            />
            <span>{{ amenity }}</span>
          </label>
          <span
            v-for="amenity in customAmenities"
            :key="`custom-${amenity}`"
            class="tv-check-chip tv-check-chip--checked d-inline-flex align-items-center gap-1"
            data-testid="custom-amenity-chip"
          >
            <i class="bi bi-check2 text-primary flex-shrink-0" aria-hidden="true" />
            <span>{{ amenity }}</span>
            <button
              type="button"
              class="btn btn-link p-0 ms-1 text-secondary lh-1"
              :aria-label="`Rimuovi ${amenity}`"
              @click="removeCustomAmenity(amenity)"
            >
              <i class="bi bi-x" aria-hidden="true" />
            </button>
          </span>
        </div>

        <div class="input-group mb-4">
          <input
            v-model="customAmenity"
            type="text"
            class="form-control"
            placeholder="Aggiungi altra dotazione (es. Canna fumaria, Pedana carico)"
            @keydown.enter.prevent="addCustomAmenity"
          />
          <button type="button" class="btn btn-outline-secondary fw-semibold" @click="addCustomAmenity">
            + Aggiungi dotazione
          </button>
        </div>

        <div class="border-top pt-3">
          <h3 class="h6 fw-bold mb-2">Finestre di indisponibilità manuale (opzionale)</h3>
          <div class="row g-2 align-items-center">
            <div class="col-12 col-md-3">
              <input v-model="blockStart" type="date" class="form-control" aria-label="Inizio indisponibilità" />
            </div>
            <div class="col-12 col-md-3">
              <input v-model="blockEnd" type="date" class="form-control" aria-label="Fine indisponibilità" />
            </div>
            <div class="col-12 col-md-4">
              <input
                v-model="blockReason"
                type="text"
                class="form-control"
                placeholder="Motivo (es. Manutenzione ordinaria)"
              />
            </div>
            <div class="col-12 col-md-2 d-grid">
              <button type="button" class="btn btn-outline-secondary fw-semibold" @click="addUnavailableWindow">
                + Blocca date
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
                <template v-if="period.reason"> ({{ period.reason }})</template>
              </span>
              <button
                type="button"
                class="btn btn-link btn-sm text-danger fw-semibold text-decoration-none p-0"
                @click="removeUnavailableWindow(idx)"
              >
                Rimuovi
              </button>
            </li>
          </ul>
        </div>
      </section>

      <section class="tv-card p-4">
        <h2 class="h5 fw-bold mb-1">3. Foto, Planimetrie e Documentazione Tecnica</h2>
        <p class="small text-secondary mb-3">
          I file selezionati verranno caricati automaticamente subito dopo la creazione del locale.
          La documentazione tecnica (PDF) è riservata esclusivamente a te e all'Amministratore.
        </p>

        <div class="d-flex flex-column gap-3">
          <MediaDropzone
            kind="PHOTO"
            title="Fotografie del Locale (Pubbliche)"
            hint="Formati ammessi: JPG, PNG, WEBP (max 5 foto). La prima foto sarà la copertina."
            :queued-items="queuedPhotos"
            :disabled="landlordStore.actionLoading"
            @select-file="handleQueueFile"
            @remove-queued="handleRemoveQueued"
          />

          <MediaDropzone
            kind="FLOORPLAN"
            title="Planimetrie Catastali / Distributivo"
            hint="Formati ammessi: PDF, JPG, PNG, WEBP (max 5 allegati)."
            :queued-items="queuedFloorplans"
            :disabled="landlordStore.actionLoading"
            @select-file="handleQueueFile"
            @remove-queued="handleRemoveQueued"
          />

          <MediaDropzone
            kind="TECHNICAL_DOC"
            title="Documentazione Tecnica & Certificazioni (Riservata Admin)"
            hint="Solo formato PDF (agibilità, conformità impianti elettrici/termici, visura)."
            :queued-items="queuedTechDocs"
            :disabled="landlordStore.actionLoading"
            @select-file="handleQueueFile"
            @remove-queued="handleRemoveQueued"
          />
        </div>
      </section>

      <section class="tv-card p-4">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div>
            <h2 class="h5 fw-bold mb-1">Dati contrattuali e condizioni operative</h2>
            <p class="small text-secondary mb-0">
              Informazioni riportate nel contratto transitorio (opzionali, consigliate per tutelare entrambe le parti).
            </p>
          </div>
        </div>
        <div class="row g-3">
          <div class="col-12 col-md-6">
            <label for="add-cadastral" class="form-label small fw-semibold mb-1">Estremi catastali</label>
            <input
              id="add-cadastral"
              v-model="cadastralData"
              type="text"
              maxlength="200"
              class="form-control"
              placeholder="Es. C.C. Trento, P.ed. 120/2, Sub. 4"
            />
          </div>
          <div class="col-12 col-md-6">
            <label for="add-intended-use" class="form-label small fw-semibold mb-1">Destinazione d'uso</label>
            <input
              id="add-intended-use"
              v-model="intendedUse"
              type="text"
              maxlength="150"
              class="form-control"
              placeholder="Es. C/1 — Negozi e botteghe / esposizione temporanea"
            />
          </div>
          <div class="col-12 col-md-4">
            <label for="add-setup-hours" class="form-label small fw-semibold mb-1">Orari allestimento</label>
            <input
              id="add-setup-hours"
              v-model="setupHours"
              type="text"
              maxlength="120"
              class="form-control"
              placeholder="Es. 08:00 - 10:00"
            />
          </div>
          <div class="col-12 col-md-4">
            <label for="add-opening-hours" class="form-label small fw-semibold mb-1">Orari apertura al pubblico</label>
            <input
              id="add-opening-hours"
              v-model="openingHours"
              type="text"
              maxlength="120"
              class="form-control"
              placeholder="Es. 10:00 - 19:30"
            />
          </div>
          <div class="col-12 col-md-4">
            <label for="add-handover-hours" class="form-label small fw-semibold mb-1">Orari riconsegna chiavi</label>
            <input
              id="add-handover-hours"
              v-model="handoverHours"
              type="text"
              maxlength="120"
              class="form-control"
              placeholder="Es. 19:30 - 21:00"
            />
          </div>
          <div class="col-12 col-md-4">
            <label for="add-deposit" class="form-label small fw-semibold mb-1">Deposito cauzionale (EUR)</label>
            <input
              id="add-deposit"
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
                id="add-utilities"
                v-model="utilitiesIncluded"
                class="form-check-input"
                type="checkbox"
              />
              <label class="form-check-label small fw-semibold" for="add-utilities">
                Utenze incluse nel canone
              </label>
            </div>
          </div>
          <div class="col-12 col-md-4 d-flex align-items-end">
            <div class="form-check form-switch mb-2">
              <input
                id="add-rc-required"
                v-model="rcInsuranceRequired"
                class="form-check-input"
                type="checkbox"
              />
              <label class="form-check-label small fw-semibold" for="add-rc-required">
                Polizza RC obbligatoria
              </label>
            </div>
          </div>
          <div v-if="rcInsuranceRequired" class="col-12 col-md-4">
            <label for="add-rc-coverage" class="form-label small fw-semibold mb-1">
              Massimale minimo RC (EUR)
            </label>
            <input
              id="add-rc-coverage"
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
            <label for="add-penalty" class="form-label small fw-semibold mb-1">
              Penali / policy di cancellazione
            </label>
            <textarea
              id="add-penalty"
              v-model="cancellationPenaltyPolicy"
              rows="2"
              maxlength="500"
              class="form-control"
              placeholder="Es. Cancellazione gratuita fino a 7 giorni prima; 50% di penale oltre tale termine."
            ></textarea>
          </div>
        </div>
      </section>

      <div class="d-flex justify-content-end gap-2 pb-3">
        <RouterLink to="/landlord/spaces" class="btn btn-outline-secondary fw-semibold">
          Annulla
        </RouterLink>
        <button
          type="submit"
          class="btn btn-primary fw-semibold px-4"
          :disabled="landlordStore.actionLoading"
          data-testid="submit-new-space-btn"
        >
          {{
            landlordStore.actionLoading
              ? "Invio in corso..."
              : "Invia Locale in Validazione"
          }}
        </button>
      </div>
    </form>
  </section>
</template>
