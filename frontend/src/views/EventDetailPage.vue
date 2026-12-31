<script setup lang="ts">
import { getCategoryLabel } from "@/utils/statusLabels";
import { formatDate, formatDateRange } from "@/utils/dateFormatter";
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import ConfirmModal from "@/components/common/ConfirmModal.vue";
import TrentoMap from "@/components/map/TrentoMap.vue";
import { HttpClientError, httpClient, resolveApiUrl } from "@/services/httpClient";
import { useAuthStore } from "@/stores/auth.store";
import { useToastStore } from "@/stores/toast.store";
import type { EventDetail, MapPinItem } from "@/types/api.types";

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const toastStore = useToastStore();

const isAdmin = computed<boolean>(() => authStore.hasRole("ADMIN"));
const adminBusy = ref<boolean>(false);
const confirmDeleteOpen = ref<boolean>(false);
const confirmVisibilityOpen = ref<boolean>(false);
const eventModReason = ref<string>("");

const eventItem = ref<EventDetail | null>(null);
const loading = ref<boolean>(true);
const togglingFavorite = ref<boolean>(false);
const errorMessage = ref<string | null>(null);

const isFavorite = computed<boolean>(() => {
  if (!eventItem.value) return false;
  return authStore.isFavoriteEvent(eventItem.value.id);
});

const eventGalleryItems = computed(() => {
  const ev = eventItem.value;
  if (!ev) return [];
  const rawList =
    ev.imageUrls && ev.imageUrls.length > 0
      ? ev.imageUrls
      : ev.coverImageUrl
        ? [ev.coverImageUrl]
        : [];
  return rawList.slice(0, 5).map((u) => ({ url: resolveApiUrl(u) }));
});

const singlePin = computed<MapPinItem[]>(() => {
  if (!eventItem.value) return [];
  const ev = eventItem.value;
  return [
    {
      id: ev.id,
      kind: "EVENT",
      title: ev.title,
      subtitle: `${ev.openingHours} · ${ev.district}`,
      category: ev.category,
      address: ev.address,
      district: ev.district,
      latitude: ev.location.coordinates[1],
      longitude: ev.location.coordinates[0],
      badgeText: ev.isActiveToday ? "Attivo oggi" : `Dal ${formatDate(ev.startDate)}`,
      coverImageUrl: ev.coverImageUrl ? resolveApiUrl(ev.coverImageUrl) : null,
      detailRoute: `/events/${ev.id}`,
      metaPrimary: formatDateRange(ev.startDate, ev.endDate),
      metaSecondary: ev.openingHours
    }
  ];
});

async function handleToggleFavorite(): Promise<void> {
  if (!eventItem.value || !authStore.isAuthenticated || togglingFavorite.value) return;
  togglingFavorite.value = true;
  try {
    await authStore.toggleFavoriteEvent(eventItem.value.id);
  } finally {
    togglingFavorite.value = false;
  }
}

async function loadEventDetail(): Promise<void> {
  const eventId = String(route.params.id ?? "");
  loading.value = true;
  errorMessage.value = null;

  try {
    eventItem.value = await httpClient.get<EventDetail>(`/api/v1/events/${eventId}`);
  } catch (err) {
    eventItem.value = null;
    if (err instanceof HttpClientError) {
      errorMessage.value = err.message;
    } else {
      errorMessage.value = "Errore durante il caricamento della scheda dell'evento.";
    }
  } finally {
    loading.value = false;
  }
}

function adminToggleVisibility(): void {
  if (!eventItem.value || !isAdmin.value || adminBusy.value) return;
  eventModReason.value = "";
  confirmVisibilityOpen.value = true;
}

async function adminConfirmToggleVisibility(): Promise<void> {
  if (!eventItem.value || !isAdmin.value || adminBusy.value) return;
  const nextPublished = !eventItem.value.isPublished;
  const reason = eventModReason.value.trim() || undefined;
  adminBusy.value = true;
  try {
    await httpClient.patch(`/api/v1/admin/moderation/events/${eventItem.value.id}/visibility`, {
      isPublished: nextPublished,
      ...(reason ? { reason } : {})
    });
    eventItem.value = { ...eventItem.value, isPublished: nextPublished, isHiddenByAdmin: !nextPublished, hiddenReason: nextPublished ? undefined : reason };
    confirmVisibilityOpen.value = false;
    eventModReason.value = "";
  } catch (err) {
    toastStore.error(
      err instanceof HttpClientError ? err.message : "Impossibile aggiornare la visibilità dell'evento."
    );
  } finally {
    adminBusy.value = false;
  }
}

async function adminConfirmDelete(): Promise<void> {
  if (!eventItem.value || !isAdmin.value || adminBusy.value) return;
  const trimmed = eventModReason.value.trim();
  const url = trimmed
    ? `/api/v1/admin/moderation/events/${eventItem.value.id}?reason=${encodeURIComponent(trimmed)}`
    : `/api/v1/admin/moderation/events/${eventItem.value.id}`;
  adminBusy.value = true;
  try {
    await httpClient.delete(url);
    toastStore.success("Evento eliminato definitivamente.");
    confirmDeleteOpen.value = false;
    eventModReason.value = "";
    await router.push("/admin/moderation");
  } catch (err) {
    toastStore.error(
      err instanceof HttpClientError ? err.message : "Impossibile eliminare l'evento."
    );
  } finally {
    adminBusy.value = false;
  }
}

onMounted(() => {
  void loadEventDetail();
});

watch(
  () => route.params.id,
  () => {
    void loadEventDetail();
  }
);
</script>

<template>
  <div data-testid="event-detail-page">
    <nav aria-label="Breadcrumb" class="mb-3">
      <ol class="breadcrumb small mb-0">
        <li class="breadcrumb-item">
          <RouterLink to="/" class="text-decoration-none">Mappa Trento</RouterLink>
        </li>
        <li class="breadcrumb-item">
          <RouterLink to="/explore" class="text-decoration-none">Elenco Eventi</RouterLink>
        </li>
        <li class="breadcrumb-item active" aria-current="page">
          {{ eventItem?.title || "Dettaglio Evento" }}
        </li>
      </ol>
    </nav>

    <div v-if="loading" class="tv-card p-5 text-center text-secondary">
      <div class="spinner-border text-primary mb-2" role="status" />
      <div>Caricamento scheda evento in corso...</div>
    </div>

    <div
      v-else-if="errorMessage"
      class="tv-card p-4 p-md-5 border border-danger-subtle text-center"
      role="alert"
      data-testid="event-detail-error"
    >
      <h2 class="h4 fw-bold text-danger">Evento non disponibile</h2>
      <p class="text-secondary">{{ errorMessage }}</p>
      <RouterLink to="/" class="btn btn-primary mt-2">Torna alla mappa degli eventi</RouterLink>
    </div>

    <article v-else-if="eventItem" class="tv-card p-4 p-md-5">
      <header class="d-flex flex-wrap justify-content-between align-items-start gap-3 pb-4 border-bottom">
        <div>
          <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
            <span class="tv-meta-tag tv-meta-tag--primary">{{ eventItem.sourceType === "ADMIN_CUSTOM" ? "Evento Cittadino" : "Pop-Up Store & Evento" }}</span>
            <span
              class="tv-meta-tag"
              :class="eventItem.isActiveToday ? 'tv-meta-tag--success' : 'tv-meta-tag--neutral'"
            >
              <span
                class="rounded-circle d-inline-block"
                :style="{ width: '6px', height: '6px', backgroundColor: 'currentColor' }"
                aria-hidden="true"
              />
              {{ eventItem.isActiveToday ? "Attivo oggi" : `Dal ${formatDate(eventItem.startDate)}` }}
            </span>
            <span class="tv-meta-tag tv-meta-tag--neutral text-uppercase">{{ getCategoryLabel(eventItem.category) }}</span>
          </div>
          <h1 class="h2 fw-bold mb-1">{{ eventItem.title }}</h1>
          <p class="text-secondary mb-0">
            <i class="bi bi-geo-alt me-1 text-primary" aria-hidden="true" />
            {{ eventItem.address }} • {{ eventItem.district }}
          </p>
          <div v-if="isAdmin" class="d-flex flex-wrap align-items-center gap-2 mt-2" data-testid="event-admin-actions">
            <RouterLink
              v-if="eventItem.sourceType === 'ADMIN_CUSTOM'"
              :to="`/admin/events/${eventItem.id}/edit`"
              class="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1"
            >
              <i class="bi bi-pencil" aria-hidden="true" />
              <span>Modifica</span>
            </RouterLink>
            <button
              type="button"
              class="btn btn-sm btn-outline-warning d-inline-flex align-items-center gap-1"
              :disabled="adminBusy"
              @click="adminToggleVisibility"
            >
              <i class="bi" :class="eventItem.isPublished ? 'bi-eye-slash' : 'bi-eye'" aria-hidden="true" />
              <span>{{ eventItem.isPublished ? "Sospendi" : "Pubblica" }}</span>
            </button>
            <button
              type="button"
              class="btn btn-sm btn-outline-danger d-inline-flex align-items-center gap-1"
              :disabled="adminBusy"
              @click="eventModReason = ''; confirmDeleteOpen = true"
            >
              <i class="bi bi-trash" aria-hidden="true" />
              <span>Elimina</span>
            </button>
          </div>
        </div>

        <div class="d-flex flex-wrap align-items-center gap-3">
          <button
            v-if="authStore.isAuthenticated"
            type="button"
            class="btn px-3 fw-semibold"
            :class="isFavorite ? 'btn-danger' : 'btn-outline-danger'"
            :disabled="togglingFavorite"
            data-testid="toggle-favorite-btn"
            @click="handleToggleFavorite"
          >
            <i class="bi me-1" :class="isFavorite ? 'bi-heart-fill' : 'bi-heart'" aria-hidden="true" />
            {{ isFavorite ? "Nei preferiti" : "Salva nei preferiti" }}
          </button>
          <RouterLink
            v-else
            to="/login"
            class="btn btn-outline-secondary px-3 small"
          >
            <i class="bi bi-heart me-1" aria-hidden="true" /> Accedi per salvare
          </RouterLink>

          <div class="bg-primary-subtle border border-primary-subtle rounded-3 px-4 py-3 text-end">
            <div class="small text-uppercase fw-semibold text-primary">Orari di apertura</div>
            <div class="fs-5 fw-bold text-dark" data-testid="event-opening-hours">
              {{ eventItem.openingHours }}
            </div>
            <div class="small text-secondary">
              {{ formatDateRange(eventItem.startDate, eventItem.endDate) }}
            </div>
          </div>
        </div>
      </header>
    <div
      v-if="eventItem && eventItem.isHiddenByAdmin"
      class="alert alert-danger border-danger d-flex align-items-start gap-2 rounded-4 mb-4"
      role="alert"
    >
      <i class="bi bi-eye-slash-fill fs-5 mt-1" aria-hidden="true" />
      <div>
        <div class="fw-bold">Questo evento è stato Sospeso da un amministratore</div>
        <div class="small">
          Non è più visibile nel calendario pubblico.
          <span v-if="eventItem.hiddenReason">
            <strong>Motivazione:</strong> {{ eventItem.hiddenReason }}
          </span>
        </div>
      </div>
    </div>
    <div
      v-else-if="eventItem && !eventItem.isPublished"
      class="alert alert-warning border-warning d-flex align-items-start gap-2 rounded-4 mb-4"
      role="alert"
    >
      <i class="bi bi-eye-slash fs-5 mt-1" aria-hidden="true" />
      <div>
        <div class="fw-bold">Evento nascosto dal catalogo pubblico</div>
        <div class="small">
          Questo evento non è attualmente visibile al pubblico, ma resta accessibile al creatore e agli amministratori.
        </div>
      </div>
    </div>

      <MediaGallery :items="eventGalleryItems" :alt-fallback="eventItem.title" :height-px="360" />

      <div class="row g-4 mt-2">
        <section class="col-12 col-lg-7">
          <h2 class="h5 fw-bold">Informazioni sull'iniziativa</h2>
          <p class="text-secondary lh-lg">{{ eventItem.description }}</p>

          <h3 class="h6 fw-bold mt-4">Dove trovarci</h3>
          <p class="small text-secondary mb-3">
            <strong class="text-dark">{{ eventItem.space?.title || eventItem.venueName || "Spazio temporaneo Trento Viva" }}</strong><br />
            {{ eventItem.address }} ({{ eventItem.district }})
          </p>

          <TrentoMap :pins="singlePin" :selected-pin-id="eventItem.id" compact />
        </section>

        <aside class="col-12 col-lg-5 d-flex flex-column gap-3" aria-label="Informazioni organizzatore e orari">
          <div class="bg-light rounded-4 p-4 border" data-testid="event-creator-card">
            <h2 class="h6 text-uppercase text-secondary fw-bold mb-2">Organizzato da</h2>
            <div class="fs-5 fw-bold text-dark mb-1">
              {{ eventItem.creator?.fullName || eventItem.organizerName || "Comune di Trento" }}
            </div>
            <div v-if="eventItem.creator?.organizationName" class="fw-semibold text-primary small mb-2">
              {{ eventItem.creator.organizationName }}
            </div>
            <p class="small text-secondary mb-0">
              Progetto temporaneo verificato sulla piattaforma di rigenerazione urbana Trento Viva.
            </p>
          </div>

          <div class="bg-light rounded-4 p-4 border">
            <h3 class="h6 fw-bold mb-3">Riepilogo visita</h3>
            <dl class="row mb-0 small g-2">
              <dt class="col-4 text-secondary">Orari</dt>
              <dd class="col-8 fw-semibold mb-1">{{ eventItem.openingHours }}</dd>

              <dt class="col-4 text-secondary">Periodo</dt>
              <dd class="col-8 fw-semibold mb-1">{{ formatDateRange(eventItem.startDate, eventItem.endDate, " – ") }}</dd>

              <dt class="col-4 text-secondary">Quartiere</dt>
              <dd class="col-8 fw-semibold mb-1">{{ eventItem.district }}</dd>

              <dt class="col-4 text-secondary">Ingresso</dt>
              <dd class="col-8 fw-semibold mb-0">Libero per tutti i visitatori</dd>
            </dl>
          </div>
        </aside>
      </div>
    </article>

    <ConfirmModal
      :open="confirmDeleteOpen"
      title="Eliminare questo evento?"
      :message="eventItem ? `L'evento '${eventItem.title}' verrà rimosso definitivamente dal calendario pubblico.` : ''"
      confirm-label="Elimina evento"
      cancel-label="Annulla"
      tone="danger"
      :loading="adminBusy"
      @cancel="confirmDeleteOpen = false"
      @confirm="adminConfirmDelete"
    >
      <label for="ev-delete-reason" class="form-label small fw-semibold text-dark mb-1">
        Motivazione <span class="text-secondary fw-normal">(opzionale)</span>
      </label>
      <textarea
        id="ev-delete-reason"
        v-model="eventModReason"
        class="form-control form-control-sm"
        rows="2"
        maxlength="500"
        placeholder="Motivo della rimozione inviato all'organizzatore..."
      />
    </ConfirmModal>

    <ConfirmModal
      :open="confirmVisibilityOpen"
      :title="eventItem?.isPublished ? 'Sospendere questo evento?' : 'Ripristinare questo evento?'"
      :message="eventItem?.isPublished ? 'L\'evento non sarà più visibile nel calendario pubblico.' : 'L\'evento tornerà visibile nel calendario pubblico.'"
      :confirm-label="eventItem?.isPublished ? 'Sospendi evento' : 'Ripristina evento'"
      cancel-label="Annulla"
      :tone="eventItem?.isPublished ? 'danger' : 'primary'"
      :loading="adminBusy"
      @cancel="confirmVisibilityOpen = false"
      @confirm="adminConfirmToggleVisibility"
    >
      <label for="ev-vis-reason" class="form-label small fw-semibold text-dark mb-1">
        Motivazione <span class="text-secondary fw-normal">(opzionale)</span>
      </label>
      <textarea
        id="ev-vis-reason"
        v-model="eventModReason"
        class="form-control form-control-sm"
        rows="2"
        maxlength="500"
        placeholder="Motivo inviato all'organizzatore..."
      />
    </ConfirmModal>
  </div>
</template>
