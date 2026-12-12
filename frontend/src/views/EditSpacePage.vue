<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { RouterLink, useRoute } from "vue-router";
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
  <section class="edit-space-page" data-testid="edit-space-page">
    <header class="page-header card">
      <div>
        <span class="eyebrow">Gestione Locale</span>
        <h1>{{ space?.title || "Modifica Locale" }}</h1>
        <p v-if="space" class="status-line">
          Stato attuale:
          <strong class="status-pill-inline" :class="`status-pill-inline--${space.status.toLowerCase()}`">
            {{ statusLabels[space.status] }}
          </strong>
        </p>
      </div>
      <RouterLink to="/landlord/spaces" class="btn-secondary">← Torna ai Miei Locali</RouterLink>
    </header>

    <div
      v-if="space?.status === 'REJECTED' && space.rejectionReason"
      class="rejection-alert card"
      role="alert"
    >
      <h2>Annuncio Rifiutato in Validazione</h2>
      <p><strong>Motivazione dell'Amministratore:</strong> {{ space.rejectionReason }}</p>
      <p class="note">
        Aggiorna i dati o carica la documentazione integrativa richiesta e salva: l'annuncio tornerà
        automaticamente in validazione.
      </p>
    </div>

    <div v-if="feedbackMessage" class="alert-success" role="status">
      {{ feedbackMessage }}
    </div>
    <div v-if="localError || landlordStore.errorMessage" class="alert-error" role="alert">
      {{ localError || landlordStore.errorMessage }}
    </div>

    <div v-if="landlordStore.loading && !space" class="card loading-box">
      Caricamento scheda locale...
    </div>

    <template v-else-if="space">
      <form class="card form-section" @submit.prevent="handleSaveDetails">
        <h2>1. Informazioni Commerciali & Tecniche</h2>

        <div class="grid-two">
          <div class="form-field">
            <label for="edit-title">Titolo annuncio</label>
            <input id="edit-title" v-model="title" type="text" required minlength="4" />
          </div>

          <div class="form-field">
            <label for="edit-category">Categoria</label>
            <select id="edit-category" v-model="category">
              <option v-for="cat in categories" :key="cat" :value="cat">{{ cat }}</option>
            </select>
          </div>

          <div class="form-field">
            <label for="edit-address">Indirizzo</label>
            <input id="edit-address" v-model="address" type="text" required minlength="5" />
          </div>

          <div class="form-field">
            <label for="edit-district">Quartiere</label>
            <select id="edit-district" v-model="district">
              <option v-for="dist in districts" :key="dist" :value="dist">{{ dist }}</option>
            </select>
          </div>

          <div class="form-field">
            <label for="edit-lat">Latitudine</label>
            <input id="edit-lat" v-model.number="latitude" type="number" step="0.0001" required />
          </div>

          <div class="form-field">
            <label for="edit-lng">Longitudine</label>
            <input id="edit-lng" v-model.number="longitude" type="number" step="0.0001" required />
          </div>

          <div class="form-field">
            <label for="edit-area">Superficie (mq)</label>
            <input id="edit-area" v-model.number="areaSqm" type="number" min="5" required />
          </div>

          <div class="form-field">
            <label for="edit-rate">Tariffa giornaliera (EUR)</label>
            <input id="edit-rate" v-model.number="dailyRateEur" type="number" min="1" required />
          </div>
        </div>

        <div class="form-field full-width">
          <label for="edit-amenities">Dotazioni (separate da virgola)</label>
          <input id="edit-amenities" v-model="amenitiesText" type="text" />
        </div>

        <div class="form-field full-width">
          <label for="edit-description">Descrizione</label>
          <textarea
            id="edit-description"
            v-model="description"
            rows="4"
            required
            minlength="10"
          ></textarea>
        </div>

        <div class="section-footer">
          <button
            type="submit"
            class="btn-primary"
            :disabled="landlordStore.actionLoading"
            data-testid="save-edit-space-btn"
          >
            {{ landlordStore.actionLoading ? "Salvataggio..." : "Salva Dati Locale" }}
          </button>
        </div>
      </form>

      <section class="card form-section">
        <h2>2. Foto, Planimetrie e Allegati Tecnici</h2>
        <div class="dropzones-stack">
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

      <section class="card form-section">
        <h2>3. Calendario Indisponibilità Manuale</h2>
        <div class="block-inputs">
          <input v-model="newBlockStart" type="date" aria-label="Inizio periodo" />
          <input v-model="newBlockEnd" type="date" aria-label="Fine periodo" />
          <input v-model="newBlockReason" type="text" placeholder="Motivo blocco (opzionale)" />
          <button type="button" class="btn-secondary" @click="addBlockPeriod">
            + Aggiungi periodo
          </button>
        </div>

        <ul v-if="unavailablePeriods.length > 0" class="periods-list">
          <li v-for="(period, idx) in unavailablePeriods" :key="`${period.startDate}-${idx}`">
            <span>
              Dal <strong>{{ period.startDate }}</strong> al <strong>{{ period.endDate }}</strong>
              <template v-if="period.reason"> — {{ period.reason }}</template>
            </span>
            <button type="button" class="btn-link-danger" @click="removeBlockPeriod(idx)">
              Rimuovi
            </button>
          </li>
        </ul>
        <p v-else class="empty-periods">Nessun blocco manuale configurato.</p>

        <div class="section-footer">
          <button
            type="button"
            class="btn-primary"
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

<style scoped lang="scss">
.edit-space-page {
  max-width: 980px;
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
}

.eyebrow {
  font-size: 0.76rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #0f766e;
}

.status-line {
  margin: 0;
  color: #475569;
  font-size: 0.92rem;
}

.status-pill-inline {
  padding: 2px 10px;
  border-radius: 999px;
  font-size: 0.8rem;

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
}

.rejection-alert {
  border-left: 4px solid #d62828;
  background: #fef2f2;

  h2 {
    margin: 0 0 0.4rem;
    font-size: 1.08rem;
    color: #991b1b;
  }

  p {
    margin: 0.25rem 0;
    color: #7f1d1d;
  }

  .note {
    font-size: 0.88rem;
  }
}

.form-section h2 {
  margin: 0 0 1rem;
  font-size: 1.18rem;
  color: #1b4965;
}

.grid-two {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 0.9rem;

  @media (max-width: 720px) {
    grid-template-columns: 1fr;
  }
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;

  label {
    font-size: 0.86rem;
    font-weight: 600;
    color: #334155;
  }

  input,
  select,
  textarea {
    padding: 0.58rem 0.75rem;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    font-size: 0.94rem;
    font-family: inherit;
  }

  &.full-width {
    margin-top: 0.9rem;
  }
}

.dropzones-stack {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.block-inputs {
  display: grid;
  grid-template-columns: 150px 150px 1fr auto;
  gap: 0.55rem;

  @media (max-width: 760px) {
    grid-template-columns: 1fr;
  }

  input {
    padding: 0.5rem 0.65rem;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
  }
}

.periods-list {
  margin: 0.75rem 0 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 0.4rem;

  li {
    background: #f8fafc;
    border: 1px solid #e2e8f0;
    border-radius: 8px;
    padding: 0.45rem 0.75rem;
    display: flex;
    justify-content: space-between;
    align-items: center;
    font-size: 0.88rem;
  }
}

.empty-periods {
  margin: 0.75rem 0 0;
  font-size: 0.88rem;
  color: #64748b;
}

.section-footer {
  margin-top: 1rem;
  display: flex;
  justify-content: flex-end;
}

.btn-primary {
  background: #1b4965;
  color: #ffffff;
  border: none;
  padding: 0.65rem 1.2rem;
  border-radius: 9px;
  font-weight: 600;
  cursor: pointer;

  &:disabled {
    opacity: 0.65;
    cursor: not-allowed;
  }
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

.btn-link-danger {
  background: none;
  border: none;
  color: #b91c1c;
  font-weight: 600;
  cursor: pointer;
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

.loading-box {
  text-align: center;
  padding: 2rem;
  color: #5c6773;
}
</style>
