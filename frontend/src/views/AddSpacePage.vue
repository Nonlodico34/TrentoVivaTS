<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink, useRouter } from "vue-router";
import MediaDropzone, { type QueuedMediaFile } from "@/components/landlord/MediaDropzone.vue";
import { useLandlordSpacesStore } from "@/stores/landlordSpaces.store";
import type { SpaceMediaKind } from "@/types/api.types";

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
const latitude = ref<number>(46.0679);
const longitude = ref<number>(11.1211);
const areaSqm = ref<number>(55);
const dailyRateEur = ref<number>(95);
const description = ref<string>("");
const selectedAmenities = ref<string[]>(["Wi-Fi Fibra", "Vetrina su strada"]);
const customAmenity = ref<string>("");

const unavailablePeriods = ref<Array<{ startDate: string; endDate: string; reason: string }>>([]);
const blockStart = ref<string>("");
const blockEnd = ref<string>("");
const blockReason = ref<string>("");

const queuedMedia = ref<QueuedMediaFile[]>([]);
const formError = ref<string | null>(null);
const uploadProgressText = ref<string | null>(null);

const queuedPhotos = computed(() => queuedMedia.value.filter((q) => q.kind === "PHOTO"));
const queuedFloorplans = computed(() => queuedMedia.value.filter((q) => q.kind === "FLOORPLAN"));
const queuedTechDocs = computed(() => queuedMedia.value.filter((q) => q.kind === "TECHNICAL_DOC"));

function addCustomAmenity(): void {
  const clean = customAmenity.value.trim();
  if (!clean) return;
  if (!selectedAmenities.value.includes(clean)) {
    selectedAmenities.value.push(clean);
  }
  customAmenity.value = "";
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
      location: {
        type: "Point",
        coordinates: [Number(longitude.value), Number(latitude.value)]
      },
      areaSqm: Number(areaSqm.value),
      dailyRateEur: Number(dailyRateEur.value),
      amenities: [...selectedAmenities.value],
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
  <section class="add-space-page" data-testid="add-space-page">
    <header class="page-header card">
      <div>
        <span class="eyebrow">Nuovo Spazio Commerciale</span>
        <h1>Inserisci un Locale in Validazione</h1>
        <p class="subtitle">
          Compila i dati tecnici e allega foto, planimetrie e certificazioni PDF. L'annuncio verrà
          inviato agli Amministratori del Comune per la verifica prima della pubblicazione.
        </p>
      </div>
      <RouterLink to="/landlord/spaces" class="btn-secondary">← Annulla</RouterLink>
    </header>

    <div v-if="formError" class="alert-error" role="alert">
      {{ formError }}
    </div>
    <div v-if="uploadProgressText" class="alert-info" role="status">
      {{ uploadProgressText }}
    </div>

    <form class="space-form" @submit.prevent="handleSubmit">
      <section class="card form-section">
        <h2>1. Dati Principali & Ubicazione</h2>

        <div class="grid-two">
          <div class="form-field">
            <label for="space-title">Titolo annuncio *</label>
            <input
              id="space-title"
              v-model="title"
              type="text"
              required
              minlength="4"
              maxlength="140"
              placeholder="Es. Bottega Storica Via Belenzani con due vetrine"
              data-testid="add-space-title"
            />
          </div>

          <div class="form-field">
            <label for="space-category">Categoria commerciale *</label>
            <select id="space-category" v-model="category" data-testid="add-space-category">
              <option v-for="cat in categories" :key="cat" :value="cat">{{ cat }}</option>
            </select>
          </div>

          <div class="form-field">
            <label for="space-address">Indirizzo civico (Trento) *</label>
            <input
              id="space-address"
              v-model="address"
              type="text"
              required
              minlength="5"
              placeholder="Es. Via Rodolfo Belenzani 18, 38122 Trento TN"
              data-testid="add-space-address"
            />
          </div>

          <div class="form-field">
            <label for="space-district">Circoscrizione / Quartiere *</label>
            <select id="space-district" v-model="district" data-testid="add-space-district">
              <option v-for="dist in districts" :key="dist" :value="dist">{{ dist }}</option>
            </select>
          </div>

          <div class="form-field">
            <label for="space-lat">Latitudine (WGS84) *</label>
            <input
              id="space-lat"
              v-model.number="latitude"
              type="number"
              step="0.0001"
              min="-90"
              max="90"
              required
              data-testid="add-space-lat"
            />
          </div>

          <div class="form-field">
            <label for="space-lng">Longitudine (WGS84) *</label>
            <input
              id="space-lng"
              v-model.number="longitude"
              type="number"
              step="0.0001"
              min="-180"
              max="180"
              required
              data-testid="add-space-lng"
            />
          </div>

          <div class="form-field">
            <label for="space-area">Superficie calpestabile (mq) *</label>
            <input
              id="space-area"
              v-model.number="areaSqm"
              type="number"
              min="5"
              step="1"
              required
              data-testid="add-space-area"
            />
          </div>

          <div class="form-field">
            <label for="space-rate">Tariffa giornaliera (EUR / giorno) *</label>
            <input
              id="space-rate"
              v-model.number="dailyRateEur"
              type="number"
              min="1"
              step="1"
              required
              data-testid="add-space-rate"
            />
          </div>
        </div>

        <div class="form-field full-width">
          <label for="space-desc">Descrizione dettagliata dello spazio *</label>
          <textarea
            id="space-desc"
            v-model="description"
            rows="4"
            required
            minlength="10"
            maxlength="2000"
            placeholder="Descrivi caratteristiche architettoniche, visibilità pedonale, altezza soffitti, impianti e destinazioni d'uso consigliate..."
            data-testid="add-space-description"
          ></textarea>
        </div>
      </section>

      <section class="card form-section">
        <h2>2. Dotazioni & Calendario Indisponibilità Iniziale</h2>

        <div class="amenities-grid">
          <label v-for="amenity in presetAmenities" :key="amenity" class="checkbox-pill">
            <input v-model="selectedAmenities" type="checkbox" :value="amenity" />
            <span>{{ amenity }}</span>
          </label>
        </div>

        <div class="inline-add-row">
          <input
            v-model="customAmenity"
            type="text"
            placeholder="Aggiungi altra dotazione (es. Canna fumaria, Pedana carico)"
            @keydown.enter.prevent="addCustomAmenity"
          />
          <button type="button" class="btn-secondary" @click="addCustomAmenity">
            + Aggiungi dotazione
          </button>
        </div>

        <div class="blocks-box">
          <h3>Finestre di indisponibilità manuale (opzionale)</h3>
          <div class="block-inputs">
            <input v-model="blockStart" type="date" aria-label="Inizio indisponibilità" />
            <input v-model="blockEnd" type="date" aria-label="Fine indisponibilità" />
            <input
              v-model="blockReason"
              type="text"
              placeholder="Motivo (es. Manutenzione ordinaria)"
            />
            <button type="button" class="btn-secondary" @click="addUnavailableWindow">
              + Blocca date
            </button>
          </div>

          <ul v-if="unavailablePeriods.length > 0" class="periods-list">
            <li v-for="(period, idx) in unavailablePeriods" :key="`${period.startDate}-${idx}`">
              <span>
                Dal <strong>{{ period.startDate }}</strong> al <strong>{{ period.endDate }}</strong>
                <template v-if="period.reason"> ({{ period.reason }})</template>
              </span>
              <button type="button" class="btn-link-danger" @click="removeUnavailableWindow(idx)">
                Rimuovi
              </button>
            </li>
          </ul>
        </div>
      </section>

      <section class="card form-section">
        <h2>3. Foto, Planimetrie e Documentazione Tecnica</h2>
        <p class="section-note">
          I file selezionati verranno caricati automaticamente subito dopo la creazione del locale.
          La documentazione tecnica (PDF) è riservata esclusivamente a te e all'Amministratore.
        </p>

        <div class="dropzones-stack">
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

      <div class="form-footer">
        <RouterLink to="/landlord/spaces" class="btn-secondary">Annulla</RouterLink>
        <button
          type="submit"
          class="btn-primary"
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

<style scoped lang="scss">
.add-space-page {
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

  .subtitle {
    margin: 0;
    color: #5c6773;
    max-width: 660px;
  }
}

.eyebrow {
  font-size: 0.76rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #0f766e;
}

.space-form {
  display: flex;
  flex-direction: column;
  gap: 1.2rem;
}

.form-section h2 {
  margin: 0 0 1rem;
  font-size: 1.18rem;
  color: #1b4965;
}

.section-note {
  margin: -0.5rem 0 1rem;
  font-size: 0.88rem;
  color: #5c6773;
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

.amenities-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 0.55rem;
  margin-bottom: 0.85rem;
}

.checkbox-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  background: #f1f5f9;
  border: 1px solid #cbd5e1;
  padding: 0.4rem 0.75rem;
  border-radius: 999px;
  font-size: 0.85rem;
  cursor: pointer;
}

.inline-add-row {
  display: flex;
  gap: 0.6rem;
  margin-bottom: 1.1rem;

  input {
    flex: 1;
    padding: 0.52rem 0.75rem;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
  }
}

.blocks-box {
  border-top: 1px solid #e2e8f0;
  padding-top: 1rem;

  h3 {
    margin: 0 0 0.6rem;
    font-size: 0.98rem;
    color: #334155;
  }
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

.dropzones-stack {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.form-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  padding-bottom: 1rem;
}

.btn-primary {
  background: #1b4965;
  color: #ffffff;
  border: none;
  padding: 0.68rem 1.25rem;
  border-radius: 9px;
  font-weight: 600;
  font-size: 0.95rem;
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

.alert-error {
  background: #fef2f2;
  color: #991b1b;
  border: 1px solid #fecaca;
  padding: 0.75rem 1rem;
  border-radius: 8px;
}

.alert-info {
  background: #eff6ff;
  color: #1e40af;
  border: 1px solid #bfdbfe;
  padding: 0.75rem 1rem;
  border-radius: 8px;
}
</style>
