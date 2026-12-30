<script setup lang="ts">
import { getCategoryLabel } from "@/utils/statusLabels";
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";
import ConfirmModal from "@/components/common/ConfirmModal.vue";
import StarRating from "@/components/common/StarRating.vue";
import StatusBadge from "@/components/common/StatusBadge.vue";
import UserAvatar from "@/components/common/UserAvatar.vue";
import TrentoMap from "@/components/map/TrentoMap.vue";
import { HttpClientError, httpClient } from "@/services/httpClient";
import { useAuthStore } from "@/stores/auth.store";
import { useToastStore } from "@/stores/toast.store";
import type { MapPinItem, ReviewItem, SpaceDetail, SpaceReviewsResponse } from "@/types/api.types";
import { formatDate, formatDateRange } from "@/utils/dateFormatter";

const route = useRoute();
const authStore = useAuthStore();

const isAdmin = computed<boolean>(() => authStore.hasRole("ADMIN"));
const adminBusy = ref<boolean>(false);
const reviewToDelete = ref<ReviewItem | null>(null);
const confirmSpaceStatusOpen = ref<boolean>(false);
const spaceModReason = ref<string>("");

const space = ref<SpaceDetail | null>(null);

const spaceMapPins = computed<MapPinItem[]>(() => {
  if (!space.value) return [];
  return [
    {
      id: space.value.id,
      kind: "SPACE",
      title: space.value.title,
      subtitle: space.value.district,
      category: space.value.category,
      address: space.value.address,
      district: space.value.district,
      latitude: space.value.location.coordinates[1],
      longitude: space.value.location.coordinates[0],
      badgeText: "Locale disponibile",
      coverImageUrl: null,
      detailRoute: `/spaces/${space.value.id}`,
      metaPrimary: getCategoryLabel(space.value.category),
      metaSecondary: space.value.district
    }
  ];
});
const reviewsSummary = ref<SpaceReviewsResponse | null>(null);
const loading = ref<boolean>(true);
const errorMessage = ref<string | null>(null);
const errorCode = ref<string | null>(null);
const activeMediaIndex = ref<number>(0);
const previewDays = ref<number>(5);

const reviewSort = ref<"recent" | "highest" | "lowest">("recent");
const replyingReviewId = ref<string | null>(null);
const replyDraft = ref<string>("");
const replySubmitting = ref<boolean>(false);
const toastStore = useToastStore();
const replyError = ref<string | null>(null);

watch(replyError, (msg) => {
  if (!msg) return;
  toastStore.error(msg);
  replyError.value = null;
});

const galleryItems = computed(() => {
  if (!space.value) return [];
  if (space.value.media && space.value.media.length > 0) {
    return space.value.media;
  }
  if (space.value.coverPhotoUrl) {
    return [
      {
        url: space.value.coverPhotoUrl,
        mimeType: "image/jpeg",
        sizeBytes: 0,
        kind: "PHOTO" as const,
        caption: space.value.title
      }
    ];
  }
  return [];
});

const estimatedRentEur = computed(() => {
  if (!space.value) return 0;
  const clampedDays = Math.min(30, Math.max(1, Number(previewDays.value) || 1));
  return space.value.dailyRateEur * clampedDays;
});

const sortedReviews = computed<ReviewItem[]>(() => {
  const list = [...(reviewsSummary.value?.data ?? [])];
  if (reviewSort.value === "highest") {
    return list.sort((a, b) => b.rating - a.rating || b.createdAt.localeCompare(a.createdAt));
  }
  if (reviewSort.value === "lowest") {
    return list.sort((a, b) => a.rating - b.rating || b.createdAt.localeCompare(a.createdAt));
  }
  return list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
});

const displayAverageRating = computed<number>(
  () => reviewsSummary.value?.averageRating ?? space.value?.averageRating ?? 0
);
const displayReviewsCount = computed<number>(
  () => reviewsSummary.value?.reviewsCount ?? space.value?.reviewsCount ?? 0
);

function distributionPercent(star: number): number {
  const total = reviewsSummary.value?.reviewsCount ?? 0;
  if (total === 0) return 0;
  const count = reviewsSummary.value?.distribution?.[star] ?? 0;
  return Math.round((count / total) * 100);
}

function canReplyToReview(rev: ReviewItem): boolean {
  return Boolean(
    authStore.user?.id &&
      authStore.user.id === rev.targetUserId &&
      !rev.landlordReply &&
      rev.isPublished !== false
  );
}

function adminToggleSpaceStatus(): void {
  if (!space.value || !isAdmin.value || adminBusy.value) return;
  spaceModReason.value = "";
  confirmSpaceStatusOpen.value = true;
}

async function adminConfirmToggleSpaceStatus(): Promise<void> {
  if (!space.value || !isAdmin.value || adminBusy.value) return;
  const nextStatus = space.value.status === "SUSPENDED" ? "FREE" : "SUSPENDED";
  const reason = spaceModReason.value.trim() || undefined;
  adminBusy.value = true;
  try {
    await httpClient.patch(`/api/v1/admin/moderation/spaces/${space.value.id}/status`, {
      status: nextStatus,
      ...(reason ? { reason } : {})
    });
    space.value = { ...space.value, status: nextStatus, isHiddenByAdmin: nextStatus === 'SUSPENDED', hiddenReason: nextStatus === 'SUSPENDED' ? reason : undefined };
    confirmSpaceStatusOpen.value = false;
    spaceModReason.value = "";
  } catch (err) {
    toastStore.error(
      err instanceof HttpClientError ? err.message : "Impossibile aggiornare lo stato del locale."
    );
  } finally {
    adminBusy.value = false;
  }
}

async function adminConfirmDeleteReview(): Promise<void> {
  const target = reviewToDelete.value;
  if (!target || !space.value || !isAdmin.value || adminBusy.value) return;
  const trimmed = spaceModReason.value.trim();
  const url = trimmed
    ? `/api/v1/admin/moderation/reviews/${target.id}?reason=${encodeURIComponent(trimmed)}`
    : `/api/v1/admin/moderation/reviews/${target.id}`;
  adminBusy.value = true;
  try {
    await httpClient.delete(url);
    reviewToDelete.value = null;
    spaceModReason.value = "";
    const revData = await httpClient
      .get<SpaceReviewsResponse>(`/api/v1/spaces/${space.value.id}/reviews`)
      .catch(() => null);
    reviewsSummary.value = revData;
    if (revData) {
      space.value = {
        ...space.value,
        averageRating: revData.averageRating,
        reviewsCount: revData.reviewsCount
      };
    }
  } catch (err) {
    toastStore.error(
      err instanceof HttpClientError ? err.message : "Impossibile eliminare la recensione."
    );
  } finally {
    adminBusy.value = false;
  }
}

function scrollToReviews(): void {
  const el = document.getElementById("reviews-section");
  if (el) {
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function openReplyForm(reviewId: string): void {
  replyingReviewId.value = reviewId;
  replyDraft.value = "";
  replyError.value = null;
}

function cancelReply(): void {
  replyingReviewId.value = null;
  replyDraft.value = "";
  replyError.value = null;
}

async function submitReply(rev: ReviewItem): Promise<void> {
  if (replySubmitting.value || replyDraft.value.trim().length < 2) return;
  replySubmitting.value = true;
  replyError.value = null;
  try {
    const updated = await httpClient.post<ReviewItem>(
      `/api/v1/bookings/${rev.bookingId}/reviews/${rev.id}/reply`,
      { comment: replyDraft.value.trim() }
    );
    if (reviewsSummary.value) {
      reviewsSummary.value = {
        ...reviewsSummary.value,
        data: reviewsSummary.value.data.map((r) => (r.id === updated.id ? updated : r))
      };
    }
    cancelReply();
  } catch (err) {
    replyError.value =
      err instanceof HttpClientError ? err.message : "Impossibile inviare la risposta.";
  } finally {
    replySubmitting.value = false;
  }
}

async function loadSpaceDetail(): Promise<void> {
  const spaceId = String(route.params.id ?? "");
  loading.value = true;
  errorMessage.value = null;
  errorCode.value = null;
  activeMediaIndex.value = 0;
  cancelReply();

  try {
    const [detailData, revData] = await Promise.all([
      httpClient.get<SpaceDetail>(`/api/v1/spaces/${spaceId}`),
      httpClient
        .get<SpaceReviewsResponse>(`/api/v1/spaces/${spaceId}/reviews`)
        .catch(() => null)
    ]);
    space.value = detailData;
    reviewsSummary.value = revData;
  } catch (err) {
    space.value = null;
    reviewsSummary.value = null;
    if (err instanceof HttpClientError) {
      errorCode.value = err.code;
      errorMessage.value = err.message;
    } else {
      errorMessage.value = "Errore durante il caricamento della scheda del locale.";
    }
  } finally {
    loading.value = false;
  }
}

function scrollToHashReview(): void {
  const hash = route.hash;
  if (!hash || !hash.startsWith("#review-")) return;
  window.setTimeout(() => {
    const el = document.querySelector(hash);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, 250);
}

onMounted(() => {
  void loadSpaceDetail().then(() => scrollToHashReview());
});

watch(
  () => route.hash,
  () => scrollToHashReview()
);

watch(
  () => route.params.id,
  () => {
    void loadSpaceDetail();
  }
);
</script>

<template>
  <div data-testid="space-detail-page">
    <nav aria-label="Breadcrumb" class="mb-3">
      <ol class="breadcrumb small mb-0">
        <li class="breadcrumb-item">
          <RouterLink to="/" class="text-decoration-none">Mappa Trento</RouterLink>
        </li>
        <li class="breadcrumb-item">
          <RouterLink to="/explore" class="text-decoration-none">Elenco</RouterLink>
        </li>
        <li class="breadcrumb-item active" aria-current="page">
          {{ space?.title || "Dettaglio Locale" }}
        </li>
      </ol>
    </nav>

    <div v-if="loading" class="tv-card p-5 text-center text-secondary">
      <div class="spinner-border text-primary mb-2" role="status" />
      <div>Caricamento scheda locale commerciale in corso...</div>
    </div>

    <div
      v-else-if="errorMessage"
      class="tv-card p-4 p-md-5 border border-danger-subtle text-center"
      role="alert"
      data-testid="space-detail-error"
    >
      <h2 class="h4 fw-bold text-danger">
        {{
          errorCode === "FORBIDDEN"
            ? "Accesso riservato ai Creatori"
            : "Locale non disponibile"
        }}
      </h2>
      <p class="text-secondary">{{ errorMessage }}</p>
      <p v-if="errorCode === 'FORBIDDEN'" class="small text-secondary">
        Accedi con un account dotato di ruolo Creatore o abilita il ruolo dal tuo profilo.
      </p>
      <RouterLink to="/" class="btn btn-primary mt-2">Torna all'esplorazione pubblica</RouterLink>
    </div>

    <article v-else-if="space" class="tv-card p-4 p-md-5">
      <header class="d-flex flex-wrap justify-content-between align-items-start gap-3 pb-4 border-bottom">
        <div>
          <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
            <span class="tv-meta-tag tv-meta-tag--success">Locale Commerciale Sfitto</span>
            <StatusBadge :status="space.status" size="sm" />
            <span class="tv-meta-tag tv-meta-tag--neutral text-uppercase">{{ getCategoryLabel(space.category) }}</span>
            <button
              type="button"
              class="btn btn-link p-0 text-decoration-none"
              @click="scrollToReviews"
            >
              <StarRating :rating="displayAverageRating" :count="displayReviewsCount" />
            </button>
          </div>
          
    <div
      v-if="space && space.isUnlisted && !space.isHiddenByAdmin && space.status !== 'SUSPENDED'"
      class="alert alert-warning border-warning d-flex align-items-start gap-2 rounded-4 mb-4"
      role="alert"
      data-testid="space-unlisted-banner"
    >
      <i class="bi bi-pause-circle-fill fs-5 mt-1" aria-hidden="true" />
      <div>
        <div class="fw-bold">Locale non in elenco (in pausa)</div>
        <div class="small">
          Il proprietario ha nascosto temporaneamente questo locale dal catalogo pubblico. Le prenotazioni già confermate restano valide, ma non è possibile effettuarne di nuove.
        </div>
      </div>
    </div>

    <div
      v-if="space && (space.isHiddenByAdmin || space.status === 'SUSPENDED')"
      class="alert alert-danger border-danger d-flex align-items-start gap-2 rounded-4 mb-4"
      role="alert"
    >
      <i class="bi bi-eye-slash-fill fs-5 mt-1" aria-hidden="true" />
      <div>
        <div class="fw-bold">Questo locale è stato Sospeso da un amministratore</div>
        <div class="small">
          Non è più visibile nel catalogo pubblico.
          <span v-if="space.hiddenReason">
            <strong>Motivazione:</strong> {{ space.hiddenReason }}
          </span>
        </div>
      </div>
    </div>
<h1 class="h2 fw-bold mb-1">{{ space.title }}</h1>
          <p class="text-secondary mb-0">
            <i class="bi bi-geo-alt me-1 text-primary" aria-hidden="true" />
            {{ space.address }} • Quartiere {{ space.district }}
          </p>
          <div v-if="isAdmin" class="d-flex flex-wrap align-items-center gap-2 mt-2" data-testid="space-admin-actions">
            <RouterLink
              v-if="space.status === 'PENDING_VALIDATION'"
              to="/admin/validation"
              class="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1"
            >
              <i class="bi bi-clipboard-check" aria-hidden="true" />
              <span>Vai a Validazione</span>
            </RouterLink>
            <button
              v-else-if="space.status === 'FREE' || space.status === 'SUSPENDED'"
              type="button"
              class="btn btn-sm d-inline-flex align-items-center gap-1"
              :class="space.status === 'SUSPENDED' ? 'btn-outline-success' : 'btn-outline-danger'"
              :disabled="adminBusy"
              @click="adminToggleSpaceStatus"
            >
              <i class="bi" :class="space.status === 'SUSPENDED' ? 'bi-check-circle' : 'bi-slash-circle'" aria-hidden="true" />
              <span>{{ space.status === "SUSPENDED" || space.isHiddenByAdmin ? "Ripristina" : "Sospendi" }}</span>
            </button>
            <RouterLink
              to="/admin/moderation"
              class="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1"
            >
              <i class="bi bi-shield-exclamation" aria-hidden="true" />
              <span>Moderazione</span>
            </RouterLink>
          </div>
        </div>

        <div class="bg-primary-subtle border border-primary-subtle rounded-3 px-4 py-3 text-end">
          <div class="fs-3 fw-bold text-primary lh-1">€{{ space.dailyRateEur }}</div>
          <div class="small text-primary-emphasis mt-1">/ giorno (1–30 gg)</div>
        </div>
      </header>

      <!-- Gallery -->
      <section v-if="galleryItems.length > 0" class="my-4" aria-label="Galleria fotografica locale">
        <div class="position-relative rounded-4 overflow-hidden bg-light" style="max-height: 380px">
          <img
            :src="galleryItems[activeMediaIndex]?.url"
            :alt="galleryItems[activeMediaIndex]?.caption || space.title"
            class="w-100 object-fit-cover"
            style="height: 360px"
          />
          <span
            v-if="galleryItems[activeMediaIndex]?.caption"
            class="rounded-2 bg-dark bg-opacity-75 text-white small position-absolute bottom-0 start-0 m-3 px-3 py-2"
          >
            {{ galleryItems[activeMediaIndex]?.caption }}
          </span>
        </div>

        <div v-if="galleryItems.length > 1" class="d-flex gap-2 mt-2 overflow-auto">
          <button
            v-for="(item, idx) in galleryItems"
            :key="item.url + idx"
            type="button"
            class="btn p-0 rounded-3 overflow-hidden border-2"
            :class="idx === activeMediaIndex ? 'border-primary' : 'border-transparent'"
            style="width: 84px; height: 58px"
            @click="activeMediaIndex = idx"
          >
            <img :src="item.url" :alt="item.caption || `Foto ${idx + 1}`" class="w-100 h-100 object-fit-cover" />
          </button>
        </div>
      </section>

      <!-- Metrics -->
      <section class="row g-3 my-4" aria-label="Metriche principali del locale">
        <div class="col-6 col-md-3">
          <div class="bg-light rounded-3 p-3 h-100">
            <div class="small text-secondary">Superficie</div>
            <div class="fw-bold fs-5">{{ space.areaSqm }} m²</div>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="bg-light rounded-3 p-3 h-100">
            <div class="small text-secondary">Tariffa giornaliera</div>
            <div class="fw-bold fs-5">€{{ space.dailyRateEur }}</div>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="bg-light rounded-3 p-3 h-100">
            <div class="small text-secondary">Quartiere</div>
            <div class="fw-bold fs-5">{{ space.district }}</div>
          </div>
        </div>
        <div class="col-6 col-md-3">
          <div class="bg-light rounded-3 p-3 h-100">
            <div class="small text-secondary">Valutazione</div>
            <button
              type="button"
              class="btn btn-link p-0 text-decoration-none fw-bold fs-6 mt-1"
              @click="scrollToReviews"
            >
              <StarRating :rating="displayAverageRating" :count="displayReviewsCount" />
            </button>
          </div>
        </div>
      </section>

      <div class="row g-4 mt-2">
        <section class="col-12 col-lg-7">
          <h2 class="h5 fw-bold">Descrizione dello spazio</h2>
          <p class="text-secondary lh-lg">{{ space.description }}</p>

          <h3 class="h6 fw-bold mt-4">Dotazioni e servizi inclusi</h3>
          <div v-if="space.amenities.length > 0" class="d-flex flex-wrap gap-2 mt-2">
            <span
              v-for="amenity in space.amenities"
              :key="amenity"
              class="rounded-2 bg-light text-dark border px-2 py-1 small fw-medium d-inline-flex align-items-center gap-1"
            >
              <i class="bi bi-check2-circle text-success me-1" aria-hidden="true" />
              {{ amenity }}
            </span>
          </div>
          <p v-else class="small text-secondary">Nessuna dotazione specifica dichiarata.</p>

          <h3 class="h6 fw-bold mt-4 mb-2">Posizione</h3>
          <p class="small text-secondary mb-2">
            <i class="bi bi-geo-alt me-1 text-primary" aria-hidden="true" />
            {{ space.address }} • Quartiere {{ space.district }}
          </p>
          <TrentoMap :pins="spaceMapPins" :compact="true" />
        </section>

        <aside class="col-12 col-lg-5" aria-label="Calendario disponibilità e stima affitto">
          <div class="bg-light rounded-4 p-4 border">
            <h2 class="h5 fw-bold">Disponibilità a calendario</h2>
            <p class="small text-secondary">
              Finestre temporali già occupate o bloccate dal proprietario:
            </p>

            <ul
              v-if="space.bookedRanges.length > 0"
              class="list-unstyled d-flex flex-column gap-2 my-3"
              data-testid="booked-ranges-list"
            >
              <li
                v-for="(range, idx) in space.bookedRanges"
                :key="idx"
                class="alert alert-danger py-2 px-3 mb-0 d-flex justify-content-between small"
              >
                <strong>{{ formatDateRange(range.startDate, range.endDate) }}</strong>
                <span>{{ range.source === "BOOKING" ? "Prenotato" : "Blocco proprietario" }}</span>
              </li>
            </ul>
            <div v-else class="alert alert-success py-2 px-3 small fw-semibold">
              Nessun blocco attivo: tutte le date risultano al momento disponibili.
            </div>

            <div class="pt-3 mt-3 border-top">
              <h3 class="h6 fw-bold">Simulatore affitto flash (1–30 giorni)</h3>
              <label for="preview-days-input" class="form-label small text-secondary">
                Durata desiderata (giorni):
              </label>
              <input
                id="preview-days-input"
                v-model.number="previewDays"
                type="number"
                min="1"
                max="30"
                class="form-control mb-2"
              />
              <div class="d-flex justify-content-between align-items-center fw-semibold mb-3">
                <span>Canone base stimato:</span>
                <span class="fs-5 text-primary">€{{ estimatedRentEur.toFixed(2) }}</span>
              </div>
              <RouterLink
                v-if="space.status === 'FREE' && !space.isUnlisted && !space.isHiddenByAdmin"
                :to="`/spaces/${space.id}/book`"
                class="btn btn-primary w-100 fw-semibold"
                data-testid="go-to-booking-checkout-btn"
              >
                Prenota questo Spazio (Affitto Flash)
              </RouterLink>
              <button
                v-else
                type="button"
                class="btn btn-secondary w-100 fw-semibold"
                disabled
                data-testid="booking-unavailable-btn"
              >
                {{ space.isUnlisted ? "Locale non prenotabile (in pausa)" : "Locale attualmente non prenotabile" }}
              </button>
            </div>
          </div>
        </aside>
      </div>

      <!-- Sezione Recensioni -->
      <section
        id="reviews-section"
        class="mt-5 pt-4 border-top"
        aria-label="Recensioni dei creatori sul locale"
        data-testid="space-reviews-section"
      >
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div>
            <h2 class="h5 fw-bold mb-0">
              Recensioni sullo spazio
              <span class="text-secondary fw-normal fs-6">({{ displayReviewsCount }})</span>
            </h2>
          </div>

          <select
            v-if="displayReviewsCount >= 4"
            v-model="reviewSort"
            class="form-select form-select-sm w-auto"
            aria-label="Ordina recensioni"
          >
            <option value="recent">Più recenti</option>
            <option value="highest">Voto più alto</option>
            <option value="lowest">Voto più basso</option>
          </select>
        </div>

        <div v-if="displayReviewsCount === 0" class="bg-light rounded-4 p-4 text-center border">
          <i class="bi bi-chat-square-heart fs-3 text-secondary mb-2 d-block" aria-hidden="true" />
          <p class="mb-0 text-secondary small">
            Questo spazio non ha ancora recensioni: sarà il tuo primo pop-up a raccontarlo.
          </p>
        </div>

        <template v-else>
          <!-- Riepilogo con barre 5★ -> 1★ e tag frequenti -->
          <div class="row g-3 align-items-center bg-light rounded-4 p-3 p-md-4 border mb-4">
            <div class="col-12 col-sm-4 col-md-3 text-center">
              <div class="display-5 fw-bold text-primary lh-1">
                {{ displayAverageRating.toFixed(1) }}
              </div>
              <div class="my-1">
                <i
                  v-for="s in 5"
                  :key="s"
                  class="bi me-1"
                  :class="s <= Math.round(displayAverageRating) ? 'bi-star-fill text-warning' : 'bi-star text-secondary'"
                />
              </div>
              <div class="small text-secondary">{{ displayReviewsCount }} recensioni verificate</div>
            </div>

            <div class="col-12 col-sm-8 col-md-5">
              <div
                v-for="star in [5, 4, 3, 2, 1]"
                :key="star"
                class="d-flex align-items-center gap-2 small mb-1"
              >
                <span class="d-inline-flex align-items-center justify-content-between fw-medium" style="width: 34px">{{ star }} <i class="bi bi-star-fill text-warning" aria-hidden="true" /></span>
                <div class="progress flex-grow-1" style="height: 8px">
                  <div
                    class="progress-bar bg-warning"
                    role="progressbar"
                    :style="{ width: `${distributionPercent(star)}%` }"
                    :aria-valuenow="distributionPercent(star)"
                    aria-valuemin="0"
                    aria-valuemax="100"
                  />
                </div>
                <span class="text-secondary text-end" style="width: 30px">
                  {{ reviewsSummary?.distribution?.[star] ?? 0 }}
                </span>
              </div>
            </div>

            <div class="col-12 col-md-4">
              <div v-if="reviewsSummary?.topTags?.length" class="d-flex flex-wrap gap-1">
                <span
                  v-for="item in reviewsSummary.topTags"
                  :key="item.tag"
                  class="badge rounded-pill bg-white text-dark border fw-normal px-2 py-1"
                >
                  {{ item.tag }}
                  <span class="text-primary fw-semibold ms-1">{{ item.count }}</span>
                </span>
              </div>
              <p v-else class="small text-secondary mb-0">
                Nessun tag rapido selezionato finora.
              </p>
            </div>
          </div>

          <!-- Elenco card recensioni -->
          <div class="d-flex flex-column gap-3">
            <div
              v-for="rev in sortedReviews"
              :id="`review-${rev.id}`"
              :key="rev.id"
              :class="rev.isHiddenByAdmin ? 'border-danger bg-danger-subtle bg-opacity-25' : 'bg-white'" class="rounded-4 p-3 p-md-4 border"
            >
              <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
                <div class="d-flex align-items-center gap-2">
                  <UserAvatar :name="rev.authorName || 'Utente Trento Viva'" :size="38" />
                  <div>
                    <div class="fw-semibold small text-dark">
                      {{ rev.authorName || "Utente Trento Viva" }}
                    </div>
                    <div class="text-secondary" style="font-size: 0.78rem">
                      {{ formatDate(rev.createdAt) }}
                    </div>
                  </div>
                </div>
                <div class="small fw-semibold">
                  <i
                    v-for="s in 5"
                    :key="s"
                    class="bi me-1"
                    :class="s <= rev.rating ? 'bi-star-fill text-warning' : 'bi-star text-secondary'"
                  />
                  <span class="text-secondary ms-1">{{ rev.rating }}/5</span>
                  <button
                    v-if="isAdmin"
                    type="button"
                    class="btn btn-sm btn-outline-danger ms-2 py-0 px-2"
                    :disabled="adminBusy"
                    title="Sospendi recensione (Admin)"
                    @click="spaceModReason = ''; reviewToDelete = rev"
                  >
                    <i class="bi bi-trash" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div v-if="rev.tags?.length" class="d-flex flex-wrap gap-1 mb-2">
                <span
                  v-for="t in rev.tags"
                  :key="t"
                  class="badge bg-primary-subtle text-primary fw-normal"
                >
                  {{ t }}
                </span>
              </div>

              <div
                v-if="rev.isHiddenByAdmin"
                class="alert alert-danger py-2 px-3 small rounded-3 mb-2 d-flex align-items-center gap-2"
              >
                <i class="bi bi-eye-slash-fill" aria-hidden="true" />
                <span>
                  <strong>Recensione Sospesa da un amministratore.</strong>
                  <span v-if="rev.hiddenReason"> Motivazione: {{ rev.hiddenReason }}</span>
                </span>
              </div>
              <p v-if="rev.comment" class="small text-dark mb-0 lh-base">{{ rev.comment }}</p>
              <p v-else class="small text-secondary fst-italic mb-0">Nessun commento aggiuntivo.</p>

              <!-- Replica pubblica del Proprietario -->
              <div
                v-if="rev.landlordReply"
                class="mt-3 p-3 rounded-3 bg-light border-start border-3 border-primary small"
              >
                <div class="fw-semibold text-primary mb-1">
                  Risposta del Proprietario
                  <span class="text-secondary fw-normal ms-1">
                    • {{ formatDate(rev.landlordReply.repliedAt) }}
                  </span>
                </div>
                <p class="mb-0 text-dark">{{ rev.landlordReply.comment }}</p>
              </div>

              <div v-else-if="canReplyToReview(rev)" class="mt-3">
                <button
                  v-if="replyingReviewId !== rev.id"
                  type="button"
                  class="btn btn-sm btn-outline-primary"
                  @click="openReplyForm(rev.id)"
                >
                  <i class="bi bi-reply me-1" aria-hidden="true" />
                  Rispondi
                </button>

                <form v-else class="mt-2 bg-light rounded-3 p-3 border" @submit.prevent="submitReply(rev)">
                  <label class="form-label small fw-semibold mb-1">La tua risposta pubblica (max 500 caratteri)</label>
                  <textarea
                    v-model="replyDraft"
                    rows="2"
                    class="form-control form-control-sm mb-2"
                    placeholder="Ringrazia il creatore o chiarisci un dettaglio..."
                    required
                    minlength="2"
                    maxlength="500"
                  />
                  <div class="d-flex justify-content-end gap-2">
                    <button type="button" class="btn btn-sm btn-light border" @click="cancelReply">
                      Annulla
                    </button>
                    <button type="submit" class="btn btn-sm btn-primary" :disabled="replySubmitting">
                      Pubblica risposta
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </template>
      </section>
    </article>

    <ConfirmModal
      :open="reviewToDelete !== null"
      title="Sospendere questa recensione?"
      :message="reviewToDelete ? `La recensione di ${reviewToDelete.authorName || 'questo utente'} verrà sospesa e nascosta agli altri utenti; la media del locale sarà ricalcolata.` : ''"
      confirm-label="Sospendi recensione"
      cancel-label="Annulla"
      tone="danger"
      :loading="adminBusy"
      @cancel="reviewToDelete = null"
      @confirm="adminConfirmDeleteReview"
    >
      <label for="sp-review-reason" class="form-label small fw-semibold text-dark mb-1">
        Motivazione <span class="text-secondary fw-normal">(opzionale)</span>
      </label>
      <textarea
        id="sp-review-reason"
        v-model="spaceModReason"
        class="form-control form-control-sm"
        rows="2"
        maxlength="500"
        placeholder="Motivo della rimozione inviato all'autore..."
      />
    </ConfirmModal>

    <ConfirmModal
      :open="confirmSpaceStatusOpen"
      :title="space?.status === 'SUSPENDED' ? 'Ripristinare questo locale?' : 'Sospendere questo locale?'"
      :message="space?.status === 'SUSPENDED' ? 'Il locale tornerà visibile nel catalogo pubblico. Il locatario riceverà una notifica.' : 'Il locale non sarà più visibile nel catalogo pubblico. Il locatario riceverà una notifica.'"
      :confirm-label="space?.status === 'SUSPENDED' ? 'Ripristina locale' : 'Sospendi locale'"
      cancel-label="Annulla"
      :tone="space?.status === 'SUSPENDED' ? 'primary' : 'danger'"
      :loading="adminBusy"
      @cancel="confirmSpaceStatusOpen = false"
      @confirm="adminConfirmToggleSpaceStatus"
    >
      <label for="sp-status-reason" class="form-label small fw-semibold text-dark mb-1">
        Motivazione <span class="text-secondary fw-normal">(opzionale)</span>
      </label>
      <textarea
        id="sp-status-reason"
        v-model="spaceModReason"
        class="form-control form-control-sm"
        rows="2"
        maxlength="500"
        placeholder="Motivo inviato al locatario..."
      />
    </ConfirmModal>
  </div>
</template>
