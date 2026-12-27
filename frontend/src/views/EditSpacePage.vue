<script setup lang="ts">
import { formatDate } from "@/utils/dateFormatter";
import { computed, onMounted, ref } from "vue";
import { RouterLink, useRoute } from "vue-router";
import StatusBadge from "@/components/common/StatusBadge.vue";
import MediaDropzone from "@/components/landlord/MediaDropzone.vue";
import { useLandlordSpacesStore } from "@/stores/landlordSpaces.store";
import type { SpaceMediaKind, SpaceStatus } from "@/types/api.types";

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

const statusLabels: Record<SpaceStatus, string> = {
  PENDING_VALIDATION: "In validazione Admin",
  FREE: "Pubblicato",
  OCCUPIED: "Occupato",
  SUSPENDED: "Sospeso",
  REJECTED: "Rifiutato (richiede modifiche)"
};

const title = ref<string>("");
const category = ref<string>(categories[0]);
const district = ref<string>(districts[0]);
const address = ref<string>("");
const latitude = ref<number>(46.0679);
const longitude = ref<number>(11.1211);
const areaSqm = ref<number>(50);
const dailyRateEur = ref<number>(90);
const description = ref<string>("");
const amenitiesText = ref<string>("");

const unavailablePeriods = ref<Array<{ startDate: string; endDate: string; reason: string }>>([]);
const newBlockStart = ref<string>("");
const newBlockEnd = ref<string>("");
const newBlockReason = ref<string>("");

const feedbackMessage = ref<string | null>(null);
const localError = ref<string | null>(null);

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
  longitude.value = current.location.coordinates[0];
  latitude.value = current.location.coordinates[1];
  areaSqm.value = current.areaSqm;
  dailyRateEur.value = current.dailyRateEur;
  description.value = current.description;
  amenitiesText.value = current.amenities.join(", ");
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
      location: {
        type: "Point",
        coordinates: [Number(longitude.value), Number(latitude.value)]
      },
      areaSqm: Number(areaSqm.value),
      dailyRateEur: Number(dailyRateEur.value),
      description: description.value.trim(),
      amenities: parsedAmenities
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
</script>

<template>
  <section class="mx-auto d-flex flex-column gap-4" style="max-width: 980px" data-testid="edit-space-page">
    <header class="tv-card p-4 d-flex flex-wrap justify-content-between align-items-center gap-3">
      <div>
        <span class="badge bg-primary-subtle text-primary text-uppercase fw-bold mb-2">
          Gestione Locale
        </span>
        <h1 class="h3 fw-bold mb-2">{{ space?.title || "Modifica Locale" }}</h1>
        <p v-if="space" class="small text-secondary mb-0 d-inline-flex align-items-center gap-2">
          <span>Stato attuale:</span>
          <StatusBadge :status="space.status" :custom-label="statusLabels[space.status]" />
        </p>
      </div>
      <RouterLink to="/landlord/spaces" class="btn btn-outline-secondary fw-semibold">
        <i class="bi bi-arrow-left me-1" aria-hidden="true" /> Torna ai Miei Locali
      </RouterLink>
    </header>

    <div
      v-if="space?.status === 'REJECTED' && space.rejectionReason"
      class="tv-card p-4 bg-danger-subtle border border-danger-subtle border-start border-4 border-danger"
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

    <div v-if="feedbackMessage" class="alert alert-success py-2 px-3 small mb-0" role="status">
      {{ feedbackMessage }}
    </div>
    <div v-if="localError || landlordStore.errorMessage" class="alert alert-danger py-2 px-3 small mb-0" role="alert">
      {{ localError || landlordStore.errorMessage }}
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

          <div class="col-12 col-md-6">
            <label for="edit-address" class="form-label small fw-semibold mb-1">Indirizzo</label>
            <input id="edit-address" v-model="address" type="text" class="form-control" required minlength="5" />
          </div>

          <div class="col-12 col-md-6">
            <label for="edit-district" class="form-label small fw-semibold mb-1">Quartiere</label>
            <select id="edit-district" v-model="district" class="form-select">
              <option v-for="dist in districts" :key="dist" :value="dist">{{ dist }}</option>
            </select>
          </div>

          <div class="col-12 col-md-3">
            <label for="edit-lat" class="form-label small fw-semibold mb-1">Latitudine</label>
            <input id="edit-lat" v-model.number="latitude" type="number" class="form-control" step="0.0001" required />
          </div>

          <div class="col-12 col-md-3">
            <label for="edit-lng" class="form-label small fw-semibold mb-1">Longitudine</label>
            <input id="edit-lng" v-model.number="longitude" type="number" class="form-control" step="0.0001" required />
          </div>

          <div class="col-12 col-md-3">
            <label for="edit-area" class="form-label small fw-semibold mb-1">Superficie (mq)</label>
            <input id="edit-area" v-model.number="areaSqm" type="number" class="form-control" min="5" required />
          </div>

          <div class="col-12 col-md-3">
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
          />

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
