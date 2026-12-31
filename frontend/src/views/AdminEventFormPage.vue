<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { HttpClientError, httpClient, resolveApiUrl } from "@/services/httpClient";
import { useToastStore } from "@/stores/toast.store";
import { getCategoryLabel } from "@/utils/statusLabels";
import type { EventDetail, EventSummary } from "@/types/api.types";

const route = useRoute();
const router = useRouter();
const toastStore = useToastStore();

const eventId = computed<string | null>(() => {
  const raw = route.params.id;
  return typeof raw === "string" && raw.length > 0 ? raw : null;
});
const isEditing = computed(() => eventId.value !== null);

const loading = ref<boolean>(false);
const saving = ref<boolean>(false);

// Gestione foto di copertina (upload da dispositivo o URL esterno)
const coverMode = ref<"UPLOAD" | "URL">("UPLOAD");
const selectedCoverFile = ref<File | null>(null);
const selectedCoverPreviewUrl = ref<string | null>(null);
const existingCoverUrl = ref<string | null>(null);
const existingImageUrls = ref<string[]>([]);
const queuedImageFiles = ref<Array<{ localId: string; file: File; previewUrl: string }>>([]);
const newEventImageUrl = ref<string>("");
const MAX_EVENT_IMAGES = 5;

const totalEventImagesCount = computed(() => existingImageUrls.value.length + queuedImageFiles.value.length);

function addEventImageUrl(): void {
  const trimmed = newEventImageUrl.value.trim();
  if (!trimmed) return;
  if (totalEventImagesCount.value >= MAX_EVENT_IMAGES) {
    coverError.value = `Puoi inserire al massimo ${MAX_EVENT_IMAGES} immagini.`;
    return;
  }
  if (!existingImageUrls.value.includes(trimmed)) {
    existingImageUrls.value.push(trimmed);
  }
  newEventImageUrl.value = "";
  coverError.value = null;
}

function addEventImageFiles(fileList: FileList | null): void {
  if (!fileList || fileList.length === 0) return;
  coverError.value = null;
  for (const file of Array.from(fileList)) {
    if (totalEventImagesCount.value >= MAX_EVENT_IMAGES) {
      coverError.value = `Limite massimo raggiunto: massimo ${MAX_EVENT_IMAGES} immagini.`;
      break;
    }
    if (file.size <= 0 || file.size > MAX_COVER_BYTES) {
      coverError.value = "Ogni immagine deve avere dimensione massima di 5 MB.";
      continue;
    }
    if (!/\.(jpe?g|png|webp)$/i.test(file.name)) {
      coverError.value = "Formato non valido: carica JPG, PNG o WEBP.";
      continue;
    }
    queuedImageFiles.value.push({
      localId: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      previewUrl: URL.createObjectURL(file)
    });
  }
  if (fileInputRef.value) fileInputRef.value.value = "";
}

function moveExistingEventImage(index: number, delta: number): void {
  const next = index + delta;
  if (next < 0 || next >= existingImageUrls.value.length) return;
  const [moved] = existingImageUrls.value.splice(index, 1);
  if (!moved) return;
  existingImageUrls.value.splice(next, 0, moved);
}

function makeExistingEventCover(index: number): void {
  if (index <= 0 || index >= existingImageUrls.value.length) return;
  const [moved] = existingImageUrls.value.splice(index, 1);
  if (!moved) return;
  existingImageUrls.value.unshift(moved);
}

function removeExistingEventImage(index: number): void {
  existingImageUrls.value.splice(index, 1);
}

function removeQueuedEventImage(localId: string): void {
  const idx = queuedImageFiles.value.findIndex((q) => q.localId === localId);
  if (idx === -1) return;
  const [removed] = queuedImageFiles.value.splice(idx, 1);
  if (removed) URL.revokeObjectURL(removed.previewUrl);
}
const removeExistingCover = ref<boolean>(false);
const isDraggingCover = ref<boolean>(false);
const coverError = ref<string | null>(null);
const fileInputRef = ref<HTMLInputElement | null>(null);

const MAX_COVER_BYTES = 5 * 1024 * 1024;

const categoryOptions = [
  "CULTURA",
  "ARTIGIANATO",
  "DESIGN",
  "FOOD",
  "POPUP",
  "RETAIL",
  "GALLERY",
  "EVENT_SPACE"
];

const districtSuggestions = [
  "Centro Storico",
  "San Martino",
  "Piedicastello",
  "Cristo Re",
  "Bolghera",
  "Solteri",
  "San Giuseppe",
  "Clarina",
  "Oltrefersina",
  "Povo"
];

const today = new Date().toISOString().slice(0, 10);

const form = reactive({
  title: "",
  category: "CULTURA",
  openingHours: "10:00 - 19:00",
  organizerName: "Comune di Trento",
  venueName: "",
  address: "",
  district: "Centro Storico",
  startDate: today,
  endDate: today,
  coverImageUrl: "",
  description: "",
  isPublished: true
});

const activeCoverPreview = computed<string | null>(() => {
  if (selectedCoverPreviewUrl.value) return selectedCoverPreviewUrl.value;
  if (coverMode.value === "URL" && form.coverImageUrl.trim()) {
    return resolveApiUrl(form.coverImageUrl.trim());
  }
  if (!removeExistingCover.value && existingCoverUrl.value) {
    return resolveApiUrl(existingCoverUrl.value);
  }
  return null;
});

function clearSelectedCoverFile(): void {
  if (selectedCoverPreviewUrl.value) {
    URL.revokeObjectURL(selectedCoverPreviewUrl.value);
    selectedCoverPreviewUrl.value = null;
  }
  selectedCoverFile.value = null;
  if (fileInputRef.value) {
    fileInputRef.value.value = "";
  }
}

function handleFileInputChange(event: Event): void {
  const input = event.target as HTMLInputElement;
  addEventImageFiles(input.files);
}

function handleCoverDrop(event: DragEvent): void {
  isDraggingCover.value = false;
  addEventImageFiles(event.dataTransfer?.files ?? null);
}

function handleRemoveCover(): void {
  coverError.value = null;
  if (selectedCoverFile.value) {
    clearSelectedCoverFile();
    return;
  }
  if (coverMode.value === "URL" && form.coverImageUrl.trim()) {
    form.coverImageUrl = "";
  }
  if (existingCoverUrl.value) {
    removeExistingCover.value = true;
  }
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

async function loadEventForEdit(id: string): Promise<void> {
  loading.value = true;
  try {
    const res = await httpClient.get<{ data: EventSummary[] }>("/api/v1/admin/events");
    const target = res.data.find((ev) => ev.id === id);
    if (!target) {
      toastStore.error("Evento cittadino non trovato.");
      await router.replace("/admin/events");
      return;
    }

    form.title = target.title;
    form.category = target.category;
    form.openingHours = target.openingHours;
    form.organizerName = target.organizerName || "Comune di Trento";
    form.venueName = target.venueName || "";
    form.address = target.address;
    form.district = target.district;
    form.startDate = target.startDate;
    form.endDate = target.endDate;
    form.description = target.description;
    form.isPublished = target.isPublished;
    existingCoverUrl.value = target.coverImageUrl; existingImageUrls.value = (target.imageUrls && target.imageUrls.length > 0 ? [...target.imageUrls] : (target.coverImageUrl ? [target.coverImageUrl] : [])).slice(0, MAX_EVENT_IMAGES);
    removeExistingCover.value = false;

    if (target.coverImageUrl && !target.coverImageUrl.startsWith("/uploads/events/")) {
      coverMode.value = "URL";
      form.coverImageUrl = target.coverImageUrl;
    } else {
      coverMode.value = "UPLOAD";
      form.coverImageUrl = "";
    }
  } catch (err) {
    toastStore.error(
      err instanceof HttpClientError ? err.message : "Errore nel caricamento dell'evento."
    );
    await router.replace("/admin/events");
  } finally {
    loading.value = false;
  }
}

async function handleSubmit(): Promise<void> {
  if (saving.value) return;
  if (form.endDate < form.startDate) {
    toastStore.error("La data di fine deve essere uguale o successiva alla data di inizio.");
    return;
  }

  saving.value = true;
  coverError.value = null;
  try {
    const basePayload: Record<string, unknown> = {
      title: form.title.trim(),
      category: form.category.trim(),
      openingHours: form.openingHours.trim(),
      organizerName: form.organizerName.trim() || "Comune di Trento",
      venueName: form.venueName.trim() || (eventId.value ? null : undefined),
      address: form.address.trim(),
      district: form.district.trim(),
      startDate: form.startDate,
      endDate: form.endDate,
      description: form.description.trim(),
      isPublished: form.isPublished
    };

    if (!selectedCoverFile.value) {
      if (coverMode.value === "URL") {
        basePayload.imageUrls = existingImageUrls.value.slice(0, MAX_EVENT_IMAGES); basePayload.coverImageUrl = existingImageUrls.value[0] ?? null;
      } else if (eventId.value && removeExistingCover.value) {
        basePayload.imageUrls = existingImageUrls.value.slice(0, MAX_EVENT_IMAGES); basePayload.coverImageUrl = existingImageUrls.value[0] ?? null;
      }
    }

    let savedEvent: EventDetail;
    const wasEditing = Boolean(eventId.value);
    if (eventId.value) {
      savedEvent = await httpClient.patch<EventDetail>(
        `/api/v1/admin/events/${eventId.value}`,
        basePayload
      );
    } else {
      savedEvent = await httpClient.post<EventDetail>("/api/v1/admin/events", { ...basePayload, imageUrls: existingImageUrls.value.slice(0, MAX_EVENT_IMAGES) });
    }

    if (queuedImageFiles.value.length > 0) {
      for (const q of [...queuedImageFiles.value]) {
        const fd = new FormData();
        fd.append("file", q.file);
        try {
          const updated = await httpClient.post<EventDetail>(`/api/v1/admin/events/${savedEvent.id}/images`, fd);
          savedEvent = updated;
        } catch (uploadErr) {
          toastStore.error(uploadErr instanceof HttpClientError ? `Caricamento foto non riuscito: ${uploadErr.message}` : "Caricamento foto non riuscito.");
        }
      }
      for (const q of queuedImageFiles.value) URL.revokeObjectURL(q.previewUrl);
      queuedImageFiles.value = [];
      existingImageUrls.value = (savedEvent.imageUrls ?? []).slice(0, MAX_EVENT_IMAGES);
    }
    if (selectedCoverFile.value) {
      const formData = new FormData();
      formData.append("file", selectedCoverFile.value);
      try {
        await httpClient.postFormData<EventDetail>(
          `/api/v1/admin/events/${savedEvent.id}/cover`,
          formData
        );
      } catch (uploadErr) {
        toastStore.error(
          uploadErr instanceof HttpClientError
            ? `Evento salvato, ma caricamento foto non riuscito: ${uploadErr.message}`
            : "Evento salvato, ma caricamento foto non riuscito."
        );
        await router.replace(`/admin/events/${savedEvent.id}/edit`);
        return;
      }
    }

    toastStore.success(
      wasEditing
        ? "Evento cittadino aggiornato con successo."
        : "Nuovo evento cittadino creato e geolocalizzato."
    );
    await router.push("/admin/events");
  } catch (err) {
    toastStore.error(
      err instanceof HttpClientError ? err.message : "Errore durante il salvataggio dell'evento."
    );
  } finally {
    saving.value = false;
  }
}

onMounted(() => {
  if (eventId.value) {
    void loadEventForEdit(eventId.value);
  }
});

onBeforeUnmount(() => {
  clearSelectedCoverFile();
});
</script>

<template>
  <section
    class="mx-auto d-flex flex-column gap-4 pb-5 mb-4 pb-lg-0 mb-lg-0"
    style="max-width: 980px"
    data-testid="admin-event-form-page"
  >
    <nav aria-label="Breadcrumb" class="mb-n2">
      <ol class="breadcrumb small mb-0">
        <li class="breadcrumb-item">
          <RouterLink to="/admin/events" class="text-decoration-none">Eventi Cittadini</RouterLink>
        </li>
        <li class="breadcrumb-item active" aria-current="page">
          {{ isEditing ? "Modifica evento" : "Nuovo evento" }}
        </li>
      </ol>
    </nav>

    <header class="tv-card p-3 p-md-4 d-flex flex-wrap justify-content-between align-items-center gap-3">
      <div>
        <span class="tv-eyebrow d-inline-block mb-1">
          Area Admin • Comune di Trento
        </span>
        <h1 class="h3 fw-bold mb-1">
          {{ isEditing ? "Modifica Evento Cittadino" : "Nuovo Evento Cittadino" }}
        </h1>
        <p class="text-secondary small mb-0" style="max-width: 680px">
          Compila i dati dell'evento pubblico manuale a Trento. Una volta pubblicato sarà visibile
          sulla mappa e nel calendario insieme ai pop-up store dei creator.
        </p>
      </div>
      <RouterLink to="/admin/events" class="btn btn-outline-secondary fw-semibold">
        <i class="bi bi-arrow-left me-1" aria-hidden="true" /> Annulla
      </RouterLink>
    </header>

    <div v-if="loading" class="tv-card p-5 text-center text-secondary">
      <div class="spinner-border text-primary mb-2" role="status" />
      <div>Caricamento dati evento...</div>
    </div>

    <form v-else class="d-flex flex-column gap-4" data-testid="admin-event-form" @submit.prevent="handleSubmit">
      <!-- Sezione 1 -->
      <section class="tv-card p-3 p-md-4">
        <h2 class="h5 fw-bold mb-3">1. Dati Principali</h2>
        <div class="row g-3">
          <div class="col-12">
            <label for="ev-title" class="form-label small fw-semibold mb-1">Titolo evento *</label>
            <input
              id="ev-title"
              v-model="form.title"
              type="text"
              class="form-control"
              required
              minlength="3"
              maxlength="140"
              placeholder="Es. Mercato degli Artigiani in Piazza Duomo"
            />
          </div>

          <div class="col-12 col-md-6">
            <label for="ev-cat" class="form-label small fw-semibold mb-1">Categoria *</label>
            <select id="ev-cat" v-model="form.category" class="form-select" required>
              <option v-for="cat in categoryOptions" :key="cat" :value="cat">
                {{ getCategoryLabel(cat) }}
              </option>
            </select>
          </div>

          <div class="col-12 col-md-6">
            <label for="ev-org" class="form-label small fw-semibold mb-1">Organizzatore</label>
            <input
              id="ev-org"
              v-model="form.organizerName"
              type="text"
              class="form-control"
              placeholder="Comune di Trento"
            />
          </div>

          <div class="col-12">
            <label for="ev-desc" class="form-label small fw-semibold mb-1">Descrizione *</label>
            <textarea
              id="ev-desc"
              v-model="form.description"
              rows="4"
              class="form-control"
              required
              minlength="10"
              maxlength="2000"
              placeholder="Programma, attività e informazioni utili per i visitatori..."
            />
            <div class="form-text text-end">{{ form.description.length }} / 2000</div>
          </div>
        </div>
      </section>

      <!-- Sezione 2 -->
      <section class="tv-card p-3 p-md-4">
        <h2 class="h5 fw-bold mb-3">2. Date e Orari</h2>
        <div class="row g-3">
          <div class="col-12 col-sm-6 col-md-4">
            <label for="ev-start" class="form-label small fw-semibold mb-1">Data inizio *</label>
            <input id="ev-start" v-model="form.startDate" type="date" class="form-control" required />
          </div>
          <div class="col-12 col-sm-6 col-md-4">
            <label for="ev-end" class="form-label small fw-semibold mb-1">Data fine *</label>
            <input id="ev-end" v-model="form.endDate" type="date" class="form-control" required />
          </div>
          <div class="col-12 col-md-4">
            <label for="ev-hours" class="form-label small fw-semibold mb-1">Orari di apertura *</label>
            <input
              id="ev-hours"
              v-model="form.openingHours"
              type="text"
              class="form-control"
              required
              placeholder="Es. 10:00 - 19:00"
            />
          </div>
        </div>
      </section>

      <!-- Sezione 3 -->
      <section class="tv-card p-3 p-md-4">
        <h2 class="h5 fw-bold mb-3">3. Luogo a Trento</h2>
        <div class="row g-3">
          <div class="col-12">
            <label for="ev-address" class="form-label small fw-semibold mb-1">Indirizzo civico (Trento) *</label>
            <input
              id="ev-address"
              v-model="form.address"
              type="text"
              class="form-control"
              required
              minlength="5"
              placeholder="Es. Piazza Duomo 1, 38122 Trento TN"
            />
            <div class="form-text small">
              La posizione sulla mappa viene calcolata automaticamente dall'indirizzo al salvataggio.
            </div>
          </div>

          <div class="col-12 col-md-6">
            <label for="ev-district" class="form-label small fw-semibold mb-1">Circoscrizione / Quartiere *</label>
            <input
              id="ev-district"
              v-model="form.district"
              type="text"
              list="trento-districts-list"
              class="form-control"
              required
              placeholder="Centro Storico"
            />
            <datalist id="trento-districts-list">
              <option v-for="d in districtSuggestions" :key="d" :value="d" />
            </datalist>
          </div>

          <div class="col-12 col-md-6">
            <label for="ev-venue" class="form-label small fw-semibold mb-1">Luogo / Piazza (opzionale)</label>
            <input
              id="ev-venue"
              v-model="form.venueName"
              type="text"
              class="form-control"
              placeholder="Es. Piazza Duomo"
            />
          </div>
        </div>
      </section>

      <!-- Sezione 4 -->
      <section class="tv-card p-3 p-md-4">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div>
            <h2 class="h5 fw-bold mb-1">4. Immagine di Copertina</h2>
            <p class="small text-secondary mb-0">
              Carica una foto dal dispositivo (JPG, PNG, WEBP, max 5 MB) oppure inserisci un URL esterno.
            </p>
          </div>
          <div class="tv-segmented" role="group" aria-label="Sorgente immagine">
            <button
              type="button"
              class="tv-seg-btn"
              :class="{ 'tv-seg-active': coverMode === 'UPLOAD' }"
              @click="coverMode = 'UPLOAD'"
            >
              Carica file
            </button>
            <button
              type="button"
              class="tv-seg-btn"
              :class="{ 'tv-seg-active': coverMode === 'URL' }"
              @click="coverMode = 'URL'; clearSelectedCoverFile()"
            >
              URL esterno
            </button>
          </div>
        </div>

        <div class="d-flex flex-column gap-3">
          <div v-if="activeCoverPreview" class="position-relative rounded-3 overflow-hidden border bg-light">
            <img
              :src="activeCoverPreview"
              alt="Anteprima copertina evento"
              class="w-100 object-fit-cover"
              style="max-height: 260px"
            />
            <button
              type="button"
              class="btn btn-sm btn-dark position-absolute top-0 end-0 m-2 opacity-75 d-inline-flex align-items-center gap-1"
              @click="handleRemoveCover"
            >
              <i class="bi bi-trash" aria-hidden="true" />
              <span>Rimuovi</span>
            </button>
            <div
              v-if="selectedCoverFile"
              class="px-3 py-2 bg-white border-top small text-secondary text-truncate"
            >
              {{ selectedCoverFile.name }} ({{ formatBytes(selectedCoverFile.size) }})
            </div>
          </div>

          <div v-if="coverMode === 'UPLOAD'">
            <div
              class="cover-dropzone rounded-3 p-4 text-center"
              :class="{ 'is-dragging': isDraggingCover }"
              role="button"
              tabindex="0"
              @click="fileInputRef?.click()"
              @keydown.enter.prevent="fileInputRef?.click()"
              @keydown.space.prevent="fileInputRef?.click()"
              @dragover.prevent="isDraggingCover = true"
              @dragleave.prevent="isDraggingCover = false"
              @drop.prevent="handleCoverDrop"
            >
              <input
                ref="fileInputRef"
                type="file"
                class="d-none"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                multiple data-testid="admin-event-cover-input"
                @change="handleFileInputChange"
              />
              <i class="bi bi-image fs-3 text-primary d-block mb-1" aria-hidden="true" />
              <div class="fw-semibold text-dark small">
                Trascina qui le foto (fino a 5) oppure clicca per selezionarle • {{ totalEventImagesCount }} / {{ MAX_EVENT_IMAGES }}
              </div>
              <div class="text-secondary" style="font-size: 0.8rem">
                Formati ammessi: JPG, PNG, WEBP • Dimensione massima 5 MB
              </div>
            </div>
          </div>

          <div v-else>
            <label for="ev-cover" class="form-label small fw-semibold mb-1">URL immagine</label>
            <div class="input-group">
              <input
                id="ev-cover"
                v-model="newEventImageUrl"
                type="url"
                class="form-control"
                :disabled="totalEventImagesCount >= MAX_EVENT_IMAGES"
                placeholder="https://esempio.it/foto-evento.jpg"
                @keydown.enter.prevent="addEventImageUrl"
              />
              <button
                type="button"
                class="btn btn-outline-primary fw-semibold"
                :disabled="totalEventImagesCount >= MAX_EVENT_IMAGES || !newEventImageUrl.trim()"
                @click="addEventImageUrl"
              >
                Aggiungi
              </button>
            </div>
          </div>

          <div v-if="existingImageUrls.length > 0 || queuedImageFiles.length > 0" class="d-flex flex-column gap-2 mt-2">
            <div
              v-for="(imgUrl, idx) in existingImageUrls"
              :key="`${imgUrl}-${idx}`"
              class="d-flex align-items-center gap-2 p-2 rounded-3 border bg-light"
            >
              <img :src="resolveApiUrl(imgUrl)" :alt="`Foto evento ${idx + 1}`" class="rounded-2 object-fit-cover flex-shrink-0 border" style="width: 64px; height: 46px" />
              <div class="min-w-0 flex-grow-1">
                <div class="d-flex align-items-center gap-2">
                  <span v-if="idx === 0" class="badge bg-primary text-white" style="font-size: 0.68rem">Copertina</span>
                  <span class="small text-truncate d-block">{{ imgUrl }}</span>
                </div>
              </div>
              <div class="d-flex align-items-center gap-1 flex-shrink-0">
                <button type="button" class="btn btn-sm btn-outline-secondary py-0 px-1" :disabled="idx === 0" @click="moveExistingEventImage(idx, -1)"><i class="bi bi-arrow-up" aria-hidden="true" /></button>
                <button type="button" class="btn btn-sm btn-outline-secondary py-0 px-1" :disabled="idx === existingImageUrls.length - 1" @click="moveExistingEventImage(idx, 1)"><i class="bi bi-arrow-down" aria-hidden="true" /></button>
                <button v-if="idx > 0" type="button" class="btn btn-sm btn-outline-primary py-0 px-2" @click="makeExistingEventCover(idx)">Copertina</button>
                <button type="button" class="btn btn-sm btn-outline-danger py-0 px-2" @click="removeExistingEventImage(idx)"><i class="bi bi-trash" aria-hidden="true" /></button>
              </div>
            </div>
            <div
              v-for="q in queuedImageFiles"
              :key="q.localId"
              class="d-flex align-items-center gap-2 p-2 rounded-3 border bg-white"
            >
              <img :src="q.previewUrl" :alt="q.file.name" class="rounded-2 object-fit-cover flex-shrink-0 border" style="width: 64px; height: 46px" />
              <div class="min-w-0 flex-grow-1">
                <span class="badge bg-secondary text-white me-2" style="font-size: 0.66rem">In coda</span>
                <span class="small text-truncate">{{ q.file.name }}</span>
              </div>
              <button type="button" class="btn btn-sm btn-outline-danger py-0 px-2" @click="removeQueuedEventImage(q.localId)"><i class="bi bi-trash" aria-hidden="true" /></button>
            </div>
          </div>

          <p v-if="coverError" class="small text-danger fw-semibold mb-0" role="alert">
            {{ coverError }}
          </p>
        </div>
      </section>

      <!-- Sezione 5 -->
      <section class="tv-card p-3 p-md-4 d-flex flex-column flex-sm-row justify-content-between align-items-sm-center gap-3">
        <div class="form-check form-switch mb-0">
          <input
            id="ev-pub"
            v-model="form.isPublished"
            class="form-check-input"
            type="checkbox"
            role="switch"
          />
          <label for="ev-pub" class="form-check-label small fw-semibold">
            Pubblica subito nel calendario e nella mappa pubblica
          </label>
        </div>

        <div class="d-flex flex-wrap gap-2 justify-content-end">
          <RouterLink to="/admin/events" class="btn btn-outline-secondary fw-semibold">
            Annulla
          </RouterLink>
          <button
            type="submit"
            class="btn btn-primary fw-semibold"
            :disabled="saving"
            data-testid="admin-event-submit-btn"
          >
            <span
              v-if="saving"
              class="spinner-border spinner-border-sm me-2"
              role="status"
              aria-hidden="true"
            />
            {{ saving ? "Salvataggio..." : isEditing ? "Salva modifiche" : "Crea Evento" }}
          </button>
        </div>
      </section>
    </form>
  </section>
</template>

<style scoped lang="scss">
.cover-dropzone {
  border: 2px dashed #cbd5e1;
  background: #f8fafc;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;

  &:hover,
  &.is-dragging {
    border-color: var(--tv-primary, #3b6666);
    background: #eef4f4;
  }
}
</style>