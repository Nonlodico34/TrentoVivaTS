<script setup lang="ts">
import { getBookingStatusMeta } from "@/utils/statusLabels";
import { formatDateRange } from "@/utils/dateFormatter";
import { computed, onMounted, ref, watch } from "vue";
import { useToastStore } from "@/stores/toast.store";
import { RouterLink, useRoute } from "vue-router";
import TrentoMap from "@/components/map/TrentoMap.vue";
import { HttpClientError, httpClient } from "@/services/httpClient";
import type { BookingDetail, EventDetail, MapPinItem, SpaceDetail } from "@/types/api.types";

const route = useRoute();
const bookingId = computed(() => String(route.params.id ?? ""));

const booking = ref<BookingDetail | null>(null);
const space = ref<SpaceDetail | null>(null);
const existingEvent = ref<EventDetail | null>(null);
const loading = ref<boolean>(true);
const saving = ref<boolean>(false);
const toastStore = useToastStore();
const errorMessage = ref<string | null>(null);
const successMessage = ref<string | null>(null);

watch(errorMessage, (msg) => {
  if (!msg) return;
  toastStore.error(msg);
  errorMessage.value = null;
});

watch(successMessage, (msg) => {
  if (!msg) return;
  toastStore.success(msg);
  successMessage.value = null;
});

const title = ref<string>("");
const category = ref<string>("Design & Artigianato");
const openingHours = ref<string>("10:00 - 19:30");
const description = ref<string>("");
const imageUrlsList = ref<string[]>([]);
const newImageUrlInput = ref<string>("");
const MAX_POPUP_IMAGES = 5;

function addPopupImageUrl(): void {
  const trimmed = newImageUrlInput.value.trim();
  if (!trimmed) return;
  if (imageUrlsList.value.length >= MAX_POPUP_IMAGES) {
    toastStore.warning(`Puoi inserire al massimo ${MAX_POPUP_IMAGES} foto.`);
    return;
  }
  if (!imageUrlsList.value.includes(trimmed)) {
    imageUrlsList.value.push(trimmed);
  }
  newImageUrlInput.value = "";
}

function removePopupImage(index: number): void {
  imageUrlsList.value.splice(index, 1);
}

function movePopupImage(index: number, delta: number): void {
  const next = index + delta;
  if (next < 0 || next >= imageUrlsList.value.length) return;
  const [moved] = imageUrlsList.value.splice(index, 1);
  if (!moved) return;
  imageUrlsList.value.splice(next, 0, moved);
}

function makePopupCover(index: number): void {
  if (index <= 0 || index >= imageUrlsList.value.length) return;
  const [moved] = imageUrlsList.value.splice(index, 1);
  if (!moved) return;
  imageUrlsList.value.unshift(moved);
}

const categories = [
  "Design & Artigianato",
  "Moda & Accessori",
  "Enogastronomia Locale",
  "Arte & Fotografia",
  "Tecnologia & Innovazione",
  "Cultura & Editoria"
];

const canPublishOrEdit = computed(() => {
  if (!booking.value) return false;
  return booking.value.status === "CONFIRMED" || booking.value.status === "ACTIVE";
});

const previewPins = computed<MapPinItem[]>(() => {
  if (!space.value) return [];
  const coords = space.value.location.coordinates;
  const lng = coords[0];
  const lat = coords[1];
  const rangeText = booking.value ? formatDateRange(booking.value.startDate, booking.value.endDate) : "Pop-Up";
  const detailPath = existingEvent.value ? "/events/" + existingEvent.value.id : "/explore";
  return [
    {
      id: existingEvent.value?.id ?? "preview-popup-pin",
      kind: "EVENT",
      title: title.value.trim() || "Anteprima Pop-Up Store",
      subtitle: category.value,
      category: category.value,
      address: space.value.address,
      district: space.value.district,
      latitude: lat,
      longitude: lng,
      badgeText: rangeText,
      coverImageUrl: imageUrlsList.value[0] || space.value.coverPhotoUrl,
      detailRoute: detailPath,
      metaPrimary: openingHours.value || "10:00 - 19:00",
      metaSecondary: space.value.district
    }
  ];
});

async function loadPopupWorkspace(): Promise<void> {
  loading.value = true;
  errorMessage.value = null;
  try {
    const b = await httpClient.get<BookingDetail>("/api/v1/bookings/" + bookingId.value);
    booking.value = b;
    space.value = await httpClient.get<SpaceDetail>("/api/v1/spaces/" + b.spaceId);
    try {
      const ev = await httpClient.get<EventDetail>("/api/v1/bookings/" + bookingId.value + "/popup");
      existingEvent.value = ev;
      title.value = ev.title;
      category.value = ev.category;
      openingHours.value = ev.openingHours;
      description.value = ev.description;
      imageUrlsList.value = (ev.imageUrls && ev.imageUrls.length > 0 ? ev.imageUrls : (ev.coverImageUrl ? [ev.coverImageUrl] : [])).slice(0, MAX_POPUP_IMAGES);
    } catch (popupErr) {
      if (!(popupErr instanceof HttpClientError && popupErr.statusCode === 404)) {
        throw popupErr;
      }
      existingEvent.value = null;
      imageUrlsList.value = (space.value.media ?? []).filter((m) => m.kind === "PHOTO").map((m) => m.url).slice(0, MAX_POPUP_IMAGES);
    }
  } catch (err) {
    errorMessage.value = err instanceof HttpClientError ? err.message : "Errore nel caricamento della gestione Pop-Up Store.";
  } finally {
    loading.value = false;
  }
}

async function handleSubmit(): Promise<void> {
  if (!booking.value || !canPublishOrEdit.value) return;
  saving.value = true;
  errorMessage.value = null;
  successMessage.value = null;
  const payload = {
    title: title.value.trim(),
    category: category.value.trim(),
    openingHours: openingHours.value.trim(),
    description: description.value.trim(),
    imageUrls: imageUrlsList.value.slice(0, MAX_POPUP_IMAGES), ...(imageUrlsList.value[0] ? { coverImageUrl: imageUrlsList.value[0] } : {})
  };
  try {
    const endpoint = "/api/v1/bookings/" + bookingId.value + "/popup";
    if (existingEvent.value) {
      existingEvent.value = await httpClient.patch<EventDetail>(endpoint, payload);
      successMessage.value = "Scheda Pop-Up Store aggiornata e visibile pubblicamente ai Cittadini.";
    } else {
      existingEvent.value = await httpClient.post<EventDetail>(endpoint, payload);
      successMessage.value = "Pop-Up Store pubblicato sulla mappa e nel catalogo eventi di Trento!";
    }
  } catch (err) {
    errorMessage.value = err instanceof HttpClientError ? err.message : "Errore durante il salvataggio della scheda Pop-Up Store.";
  } finally {
    saving.value = false;
  }
}

async function togglePopupVisibility(): Promise<void> {
  if (!booking.value || !existingEvent.value || !canPublishOrEdit.value || existingEvent.value.isHiddenByAdmin) return;
  const nextPublished = !existingEvent.value.isPublished;
  saving.value = true;
  errorMessage.value = null;
  successMessage.value = null;
  try {
    const endpoint = "/api/v1/bookings/" + bookingId.value + "/popup";
    existingEvent.value = await httpClient.patch<EventDetail>(endpoint, { isPublished: nextPublished });
    successMessage.value = nextPublished
      ? "Pop-Up Store nuovamente visibile nel calendario pubblico."
      : "Pop-Up Store nascosto dal calendario pubblico senza eliminarlo.";
  } catch (err) {
    errorMessage.value = err instanceof HttpClientError ? err.message : "Errore durante l'aggiornamento della visibilità del Pop-Up Store.";
  } finally {
    saving.value = false;
  }
}

onMounted(() => {
  void loadPopupWorkspace();
});
</script>

<template>
  <div data-testid="manage-popup-event-page">
    <nav aria-label="Breadcrumb" class="mb-3">
      <ol class="breadcrumb small mb-0">
        <li class="breadcrumb-item">
          <RouterLink to="/creator/bookings" class="text-decoration-none">Le Mie Prenotazioni</RouterLink>
        </li>
        <li class="breadcrumb-item active" aria-current="page">Gestione Scheda Pop-Up Store</li>
      </ol>
    </nav>

    <div v-if="loading" class="tv-card p-5 text-center text-secondary">
      <div class="spinner-border text-primary mb-2" role="status" />
      <div>Caricamento dati prenotazione e anteprima mappa...</div>
    </div>

    <div v-else-if="booking" class="row g-4">
      <div class="col-12 col-lg-7">
        <section class="tv-card p-4">
          <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <div>
              <h1 class="h3 fw-bold mb-1">{{ existingEvent ? "Aggiorna Scheda Pop-Up Store" : "Pubblica il tuo Pop-Up Store" }}</h1>
              <p class="small text-secondary mb-0">Date vincolate alla prenotazione: <strong>{{ formatDateRange(booking.startDate, booking.endDate) }}</strong> ({{ booking.durationDays }} gg)</p>
              <div
                v-if="existingEvent && existingEvent.isHiddenByAdmin"
                class="alert alert-danger border border-danger-subtle rounded-4 p-3 mt-3 mb-0 d-flex align-items-start gap-2"
                role="alert"
              >
                <i class="bi bi-eye-slash-fill fs-5 mt-1 flex-shrink-0" aria-hidden="true" />
                <div>
                  <div class="fw-bold">Evento Sospeso da un amministratore</div>
                  <div class="small">
                    Questo evento non è più visibile nel calendario pubblico.
                  </div>
                  <div v-if="existingEvent.hiddenReason" class="small mt-1">
                    <strong>Motivazione:</strong> {{ existingEvent.hiddenReason }}
                  </div>
                </div>
              </div>
              <div
                v-else-if="existingEvent && !existingEvent.isPublished"
                class="alert alert-warning border border-warning-subtle rounded-4 p-3 mt-3 mb-0 d-flex align-items-start gap-2"
                role="alert"
                data-testid="popup-unlisted-banner"
              >
                <i class="bi bi-eye-slash fs-5 mt-1 flex-shrink-0" aria-hidden="true" />
                <div>
                  <div class="fw-bold">Pop-Up Store nascosto dal catalogo pubblico</div>
                  <div class="small">
                    La scheda è salvata ma non compare sulla mappa o nell'elenco eventi. Puoi ripubblicarla in qualsiasi momento.
                  </div>
                </div>
              </div>
            </div>
            <span
              class="tv-meta-tag"
              :class="
                !existingEvent
                  ? 'tv-meta-tag--warning'
                  : existingEvent.isHiddenByAdmin
                    ? 'tv-meta-tag--danger'
                    : existingEvent.isPublished
                      ? 'tv-meta-tag--success'
                      : 'tv-meta-tag--neutral'
              "
            >
              <span
                class="rounded-circle d-inline-block"
                :style="{ width: '6px', height: '6px', backgroundColor: 'currentColor' }"
                aria-hidden="true"
              />
              {{
                !existingEvent
                  ? "Bozza da pubblicare"
                  : existingEvent.isHiddenByAdmin
                    ? "Sospeso"
                    : existingEvent.isPublished
                      ? "Pubblicato"
                      : "Nascosto"
              }}
            </span>
          </div>

          <div v-if="!canPublishOrEdit" class="alert alert-warning" role="alert">
            La scheda Pop-Up Store richiede una prenotazione in stato «{{ getBookingStatusMeta("CONFIRMED").label }}» o «{{ getBookingStatusMeta("ACTIVE").label }}» (stato attuale: {{ getBookingStatusMeta(booking.status).label }}).
          </div>

          <form class="d-flex flex-column gap-3" @submit.prevent="handleSubmit">
            <div>
              <label for="popup-title" class="form-label small fw-semibold">Nome Insegna / Titolo Evento Pop-Up *</label>
              <input id="popup-title" v-model="title" type="text" class="form-control" required minlength="3" maxlength="140" :disabled="!canPublishOrEdit || saving" placeholder="Es. Atelier Ceramica Dolomiti - Temporary Store" />
            </div>

            <div class="row g-3">
              <div class="col-12 col-sm-6">
                <label for="popup-category" class="form-label small fw-semibold">Categoria *</label>
                <select id="popup-category" v-model="category" class="form-select" :disabled="!canPublishOrEdit || saving">
                  <option v-for="cat in categories" :key="cat" :value="cat">{{ cat }}</option>
                </select>
              </div>
              <div class="col-12 col-sm-6">
                <label for="popup-hours" class="form-label small fw-semibold">Orari di apertura al pubblico *</label>
                <input id="popup-hours" v-model="openingHours" type="text" class="form-control" required minlength="3" maxlength="120" :disabled="!canPublishOrEdit || saving" placeholder="Es. Lun-Dom 10:00 - 19:30" />
              </div>
            </div>

            <div>
              <label for="popup-description" class="form-label small fw-semibold">Descrizione pubblica evento e prodotti *</label>
              <textarea id="popup-description" v-model="description" rows="4" class="form-control" required minlength="10" maxlength="2000" :disabled="!canPublishOrEdit || saving" placeholder="Racconta ai cittadini di Trento cosa troveranno nel tuo temporary store..." />
            </div>

            <div>
              <div class="d-flex justify-content-between align-items-center mb-1">
                <label for="popup-cover" class="form-label small fw-semibold mb-0">
                  Foto del Pop-Up Store ({{ imageUrlsList.length }} / {{ MAX_POPUP_IMAGES }})
                </label>
                <span class="text-secondary" style="font-size: 0.78rem">La prima foto è automaticamente la copertina</span>
              </div>
              <div class="input-group mb-2">
                <input
                  id="popup-cover"
                  v-model="newImageUrlInput"
                  type="url"
                  class="form-control"
                  :disabled="!canPublishOrEdit || saving || imageUrlsList.length >= MAX_POPUP_IMAGES"
                  placeholder="https://esempio.it/foto-popup.jpg"
                  @keydown.enter.prevent="addPopupImageUrl"
                />
                <button
                  type="button"
                  class="btn btn-outline-primary fw-semibold"
                  :disabled="!canPublishOrEdit || saving || imageUrlsList.length >= MAX_POPUP_IMAGES || !newImageUrlInput.trim()"
                  @click="addPopupImageUrl"
                >
                  Aggiungi
                </button>
              </div>
              <div v-if="imageUrlsList.length > 0" class="d-flex flex-column gap-2">
                <div
                  v-for="(imgUrl, idx) in imageUrlsList"
                  :key="`${imgUrl}-${idx}`"
                  class="d-flex align-items-center gap-2 p-2 rounded-3 border bg-light"
                >
                  <img
                    :src="imgUrl"
                    :alt="`Foto pop-up ${idx + 1}`"
                    class="rounded-2 object-fit-cover flex-shrink-0 border"
                    style="width: 64px; height: 46px"
                  />
                  <div class="min-w-0 flex-grow-1">
                    <div class="d-flex align-items-center gap-2">
                      <span v-if="idx === 0" class="badge bg-primary text-white" style="font-size: 0.68rem">Copertina</span>
                      <span class="small text-truncate d-block">{{ imgUrl }}</span>
                    </div>
                  </div>
                  <div class="d-flex align-items-center gap-1 flex-shrink-0">
                    <button
                      type="button"
                      class="btn btn-sm btn-outline-secondary py-0 px-1"
                      :disabled="!canPublishOrEdit || saving || idx === 0"
                      title="Sposta prima"
                      @click="movePopupImage(idx, -1)"
                    >
                      <i class="bi bi-arrow-up" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      class="btn btn-sm btn-outline-secondary py-0 px-1"
                      :disabled="!canPublishOrEdit || saving || idx === imageUrlsList.length - 1"
                      title="Sposta dopo"
                      @click="movePopupImage(idx, 1)"
                    >
                      <i class="bi bi-arrow-down" aria-hidden="true" />
                    </button>
                    <button
                      v-if="idx > 0"
                      type="button"
                      class="btn btn-sm btn-outline-primary py-0 px-2"
                      :disabled="!canPublishOrEdit || saving"
                      @click="makePopupCover(idx)"
                    >
                      Copertina
                    </button>
                    <button
                      type="button"
                      class="btn btn-sm btn-outline-danger py-0 px-2"
                      :disabled="!canPublishOrEdit || saving"
                      @click="removePopupImage(idx)"
                    >
                      <i class="bi bi-trash" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div class="d-flex flex-wrap gap-2 pt-2">
              <button type="submit" class="btn btn-primary fw-semibold" :disabled="!canPublishOrEdit || saving" data-testid="save-popup-btn">
                {{ saving ? "Salvataggio..." : existingEvent ? "Salva Aggiornamenti" : "Pubblica Pop-Up Store" }}
              </button>
              <button
                v-if="existingEvent && !existingEvent.isHiddenByAdmin && canPublishOrEdit"
                type="button"
                class="btn"
                :class="existingEvent.isPublished ? 'btn-outline-warning' : 'btn-outline-success'"
                :disabled="saving"
                data-testid="toggle-popup-visibility-btn"
                @click="togglePopupVisibility"
              >
                <i class="bi me-1" :class="existingEvent.isPublished ? 'bi-eye-slash' : 'bi-eye'" aria-hidden="true" />
                {{ existingEvent.isPublished ? "Nascondi dal catalogo" : "Ripubblica nel catalogo" }}
              </button>
              <RouterLink v-if="existingEvent" :to="'/events/' + existingEvent.id" class="btn btn-outline-secondary">
                Apri Scheda Pubblica
              </RouterLink>
            </div>
          </form>
        </section>
      </div>

      <aside class="col-12 col-lg-5">
        <div class="tv-card p-4">
          <h2 class="h5 fw-bold mb-2">Anteprima Pin sulla Mappa di Trento</h2>
          <p class="small text-secondary mb-3">Posizione e indirizzo sono ereditati automaticamente dal locale affittato.</p>
          <TrentoMap v-if="previewPins.length > 0" :pins="previewPins" selected-pin-id="preview-popup-pin" compact />
          <div v-if="space" class="mt-3 pt-3 border-top small">
            <div class="fw-bold">{{ title || "Anteprima Pop-Up Store" }}</div>
            <div class="text-secondary">{{ space.address }} - Quartiere {{ space.district }}</div>
            <div class="text-primary fw-semibold mt-1">Orari: {{ openingHours }} - {{ formatDateRange(booking.startDate, booking.endDate) }}</div>
          </div>
        </div>
      </aside>
    </div>
  </div>
</template>
