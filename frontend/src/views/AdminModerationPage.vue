<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import ConfirmModal from "@/components/common/ConfirmModal.vue";
import { HttpClientError, httpClient, resolveApiUrl } from "@/services/httpClient";
import { useToastStore } from "@/stores/toast.store";
import { formatDate, formatDateRange } from "@/utils/dateFormatter";
import { getBookingStatusMeta, getCategoryLabel } from "@/utils/statusLabels";

type ModerationTab = "REVIEWS" | "SPACES" | "EVENTS" | "USERS" | "BOOKINGS";

interface ModerationOverview {
  usersTotal: number;
  usersAnonymized: number;
  spacesTotal: number;
  spacesPending: number;
  spacesSuspended: number;
  eventsTotal: number;
  eventsHidden: number;
  reviewsTotal: number;
  bookingsTotal: number;
  bookingsActive: number;
}

interface ModerationReview {
  id: string;
  bookingId: string;
  spaceId: string;
  spaceTitle: string;
  spaceDistrict: string;
  authorId: string;
  authorName: string;
  authorEmail: string;
  targetUserId: string;
  targetName: string;
  direction: "CREATOR_TO_SPACE" | "LANDLORD_TO_CREATOR";
  rating: number;
  comment: string;
  tags: string[];
  landlordReply: { comment: string; repliedAt: string } | null;
  createdAt: string;
  isHiddenByAdmin?: boolean;
  hiddenReason?: string | null;
}

interface ModerationSpace {
  id: string;
  title: string;
  category: string;
  address: string;
  district: string;
  dailyRateEur: number;
  areaSqm: number;
  status: string;
  averageRating: number;
  reviewsCount: number;
  landlordName: string;
  landlordEmail: string;
  createdAt: string;
}

interface ModerationEvent {
  id: string;
  sourceType: "ADMIN_CUSTOM" | "POPUP_BOOKING";
  title: string;
  category: string;
  address: string;
  district: string;
  organizerName: string;
  startDate: string;
  endDate: string;
  openingHours: string;
  isPublished: boolean;
  coverImageUrl: string | null;
}

interface ModerationUser {
  id: string;
  fullName: string;
  email: string;
  role: string;
  roles: string[];
  organizationName: string | null;
  isAnonymized: boolean;
  createdAt: string;
}

interface ModerationBooking {
  id: string;
  spaceId: string;
  spaceTitle: string;
  spaceDistrict: string;
  creatorName: string;
  creatorEmail: string;
  landlordName: string;
  landlordEmail: string;
  startDate: string;
  endDate: string;
  totalAmountEur: number;
  status: string;
  paymentStatus: string;
  createdAt: string;
}

const toastStore = useToastStore();

const activeTab = ref<ModerationTab>("REVIEWS");
const searchQuery = ref<string>("");
const loading = ref<boolean>(false);
const actionBusyId = ref<string | null>(null);

const overview = ref<ModerationOverview>({
  usersTotal: 0,
  usersAnonymized: 0,
  spacesTotal: 0,
  spacesPending: 0,
  spacesSuspended: 0,
  eventsTotal: 0,
  eventsHidden: 0,
  reviewsTotal: 0,
  bookingsTotal: 0,
  bookingsActive: 0
});

const reviews = ref<ModerationReview[]>([]);
const spaces = ref<ModerationSpace[]>([]);
const events = ref<ModerationEvent[]>([]);
const users = ref<ModerationUser[]>([]);
const bookings = ref<ModerationBooking[]>([]);

const moderationReason = ref<string>("");

const confirmState = ref<{
  kind: "DELETE_REVIEW" | "RESTORE_REVIEW" | "DELETE_EVENT" | "TOGGLE_SPACE" | "TOGGLE_EVENT";
  id: string;
  title: string;
  message: string;
  confirmLabel: string;
  tone: "primary" | "warning" | "danger";
  nextStatus?: "FREE" | "SUSPENDED";
  nextPublished?: boolean;
} | null>(null);

function withReasonQuery(url: string, reason: string): string {
  const trimmed = reason.trim();
  return trimmed ? `${url}?reason=${encodeURIComponent(trimmed)}` : url;
}

function getRoleLabel(role: string): string {
  switch (role) {
    case "ADMIN":
      return "Amministratore";
    case "PUBLIC_ENTITY":
      return "Ente Pubblico";
    case "LANDLORD":
      return "Locatario";
    case "CREATOR":
      return "Creator";
    case "CITIZEN":
      return "Cittadino";
    default:
      return role;
  }
}

function getSpaceStatusMeta(status: string): { label: string; cls: string } {
  switch (status) {
    case "FREE":
      return { label: "Pubblicato", cls: "tv-meta-tag--success" };
    case "OCCUPIED":
      return { label: "Occupato", cls: "tv-meta-tag--neutral" };
    case "PENDING_VALIDATION":
      return { label: "In verifica", cls: "tv-meta-tag--warning" };
    case "SUSPENDED":
      return { label: "Sospeso", cls: "tv-meta-tag--danger" };
    case "REJECTED":
      return { label: "Rifiutato", cls: "tv-meta-tag--danger" };
    default:
      return { label: status, cls: "tv-meta-tag--neutral" };
  }
}

function getPaymentStatusLabel(status: string): string {
  switch (status) {
    case "PAID":
      return "Pagato";
    case "PENDING":
      return "In attesa";
    case "FAILED":
      return "Fallito";
    case "TIMEOUT":
      return { label: "Scaduto" }.label;
    case "REFUNDED":
      return "Rimborsato";
    default:
      return status;
  }
}

const filteredReviews = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  if (!q) return reviews.value;
  return reviews.value.filter(
    (r) =>
      r.spaceTitle.toLowerCase().includes(q) ||
      r.authorName.toLowerCase().includes(q) ||
      r.targetName.toLowerCase().includes(q) ||
      r.comment.toLowerCase().includes(q)
  );
});

const filteredSpaces = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  if (!q) return spaces.value;
  return spaces.value.filter(
    (s) =>
      s.title.toLowerCase().includes(q) ||
      s.address.toLowerCase().includes(q) ||
      s.district.toLowerCase().includes(q) ||
      s.landlordName.toLowerCase().includes(q)
  );
});

const filteredEvents = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  if (!q) return events.value;
  return events.value.filter(
    (ev) =>
      ev.title.toLowerCase().includes(q) ||
      ev.address.toLowerCase().includes(q) ||
      ev.district.toLowerCase().includes(q) ||
      ev.organizerName.toLowerCase().includes(q)
  );
});

const filteredUsers = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  if (!q) return users.value;
  return users.value.filter(
    (u) =>
      u.fullName.toLowerCase().includes(q) ||
      u.email.toLowerCase().includes(q) ||
      (u.organizationName ?? "").toLowerCase().includes(q) ||
      u.roles.some((role) => getRoleLabel(role).toLowerCase().includes(q))
  );
});

const filteredBookings = computed(() => {
  const q = searchQuery.value.trim().toLowerCase();
  if (!q) return bookings.value;
  return bookings.value.filter(
    (b) =>
      b.spaceTitle.toLowerCase().includes(q) ||
      b.creatorName.toLowerCase().includes(q) ||
      b.landlordName.toLowerCase().includes(q)
  );
});

async function fetchOverview(): Promise<void> {
  try {
    overview.value = await httpClient.get<ModerationOverview>("/api/v1/admin/moderation/overview");
  } catch {
    // non bloccante
  }
}

async function fetchActiveTab(): Promise<void> {
  loading.value = true;
  try {
    if (activeTab.value === "REVIEWS") {
      const res = await httpClient.get<{ data: ModerationReview[] }>("/api/v1/admin/moderation/reviews");
      reviews.value = res.data;
    } else if (activeTab.value === "SPACES") {
      const res = await httpClient.get<{ data: ModerationSpace[] }>("/api/v1/admin/moderation/spaces");
      spaces.value = res.data;
    } else if (activeTab.value === "EVENTS") {
      const res = await httpClient.get<{ data: ModerationEvent[] }>("/api/v1/admin/moderation/events");
      events.value = res.data;
    } else if (activeTab.value === "USERS") {
      const res = await httpClient.get<{ data: ModerationUser[] }>("/api/v1/admin/moderation/users");
      users.value = res.data;
    } else if (activeTab.value === "BOOKINGS") {
      const res = await httpClient.get<{ data: ModerationBooking[] }>("/api/v1/admin/moderation/bookings");
      bookings.value = res.data;
    }
  } catch (err) {
    toastStore.error(
      err instanceof HttpClientError ? err.message : "Errore nel caricamento dei dati di moderazione."
    );
  } finally {
    loading.value = false;
  }
}

function requestRestoreReview(r: ModerationReview): void {
  moderationReason.value = "";
  confirmState.value = {
    kind: "RESTORE_REVIEW",
    id: r.id,
    title: "Ripristinare questa recensione?",
    message: `La recensione di ${r.authorName} su "${r.spaceTitle}" tornerà visibile pubblicamente e verrà ricalcolata la media del locale.`,
    confirmLabel: "Ripristina recensione",
    tone: "primary"
  };
}

function requestDeleteReview(r: ModerationReview): void {
  moderationReason.value = "";
  confirmState.value = {
    kind: "DELETE_REVIEW",
    id: r.id,
    title: "Sospendere questa recensione?",
    message:
      r.direction === "CREATOR_TO_SPACE"
        ? `La recensione di ${r.authorName} su "${r.spaceTitle}" verrà rimossa definitivamente e la media stelle del locale sarà ricalcolata.`
        : `La recensione di ${r.authorName} verso ${r.targetName} verrà rimossa definitivamente.`,
    confirmLabel: "Sospendi recensione",
    tone: "danger"
  };
}


function toggleSpaceStatus(space: ModerationSpace): void {
  const nextStatus = space.status === "SUSPENDED" ? "FREE" : "SUSPENDED";
  moderationReason.value = "";
  confirmState.value = {
    kind: "TOGGLE_SPACE",
    id: space.id,
    title: nextStatus === "SUSPENDED" ? "Sospendere questo locale?" : "Ripristinare questo locale?",
    message:
      nextStatus === "SUSPENDED"
        ? `Il locale "${space.title}" non sarà più visibile nel catalogo pubblico. Il locatario riceverà una notifica.`
        : `Il locale "${space.title}" tornerà visibile nel catalogo pubblico. Il locatario riceverà una notifica.`,
    confirmLabel: nextStatus === "SUSPENDED" ? "Sospendi locale" : "Ripristina locale",
    tone: nextStatus === "SUSPENDED" ? "danger" : "primary",
    nextStatus
  };
}

function toggleEventVisibility(ev: ModerationEvent): void {
  const nextPublished = !ev.isPublished;
  moderationReason.value = "";
  confirmState.value = {
    kind: "TOGGLE_EVENT",
    id: ev.id,
    title: nextPublished ? "Ripubblicare questo evento?" : "Sospendere questo evento?",
    message: nextPublished
      ? `L'evento "${ev.title}" tornerà visibile nel calendario pubblico.`
      : `L'evento "${ev.title}" sarà Sospeso dal calendario pubblico.`,
    confirmLabel: nextPublished ? "Ripristina evento" : "Sospendi evento",
    tone: nextPublished ? "primary" : "danger",
    nextPublished
  };
}

async function handleConfirmAction(): Promise<void> {
  const target = confirmState.value;
  if (!target) return;
  const reason = moderationReason.value.trim() || undefined;
  actionBusyId.value = target.id;
  try {
    if (target.kind === "RESTORE_REVIEW") {
      await httpClient.patch(`/api/v1/admin/moderation/reviews/${target.id}/restore`, {
        ...(reason ? { reason } : {})
      });
      reviews.value = reviews.value.map((item) =>
        item.id === target.id
          ? { ...item, isHiddenByAdmin: false, hiddenReason: null }
          : item
      );
      toastStore.success("Recensione ripristinata.");
    } else if (target.kind === "DELETE_REVIEW") {
      await httpClient.delete(withReasonQuery(`/api/v1/admin/moderation/reviews/${target.id}`, moderationReason.value));
      reviews.value = reviews.value.map((item) =>
        item.id === target.id
          ? { ...item, isHiddenByAdmin: true, hiddenReason: reason ?? null }
          : item
      );
      toastStore.success("Recensione sospesa.");
    } else if (target.kind === "DELETE_EVENT") {
      await httpClient.delete(withReasonQuery(`/api/v1/admin/moderation/events/${target.id}`, moderationReason.value));
    } else if (target.kind === "TOGGLE_SPACE" && target.nextStatus) {
      await httpClient.patch(`/api/v1/admin/moderation/spaces/${target.id}/status`, {
        status: target.nextStatus,
        ...(reason ? { reason } : {})
      });
    } else if (target.kind === "TOGGLE_EVENT" && target.nextPublished !== undefined) {
      await httpClient.patch(`/api/v1/admin/moderation/events/${target.id}/visibility`, {
        isPublished: target.nextPublished,
        ...(reason ? { reason } : {})
      });
    }
    confirmState.value = null;
    moderationReason.value = "";
    await Promise.all([fetchOverview(), fetchActiveTab()]);
  } catch (err) {
    toastStore.error(
      err instanceof HttpClientError ? err.message : "Operazione di moderazione non riuscita."
    );
  } finally {
    actionBusyId.value = null;
  }
}

watch(activeTab, () => {
  searchQuery.value = "";
  void fetchActiveTab();
});

onMounted(() => {
  void Promise.all([fetchOverview(), fetchActiveTab()]);
});
</script>

<template>
  <section
    class="mx-auto d-flex flex-column gap-3 gap-md-4 pb-5 mb-4 pb-lg-0 mb-lg-0"
    style="max-width: 1180px"
    data-testid="admin-moderation-page"
  >
    <header class="tv-card p-3 p-md-4 d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3">
      <div>
        <span class="tv-eyebrow d-inline-block mb-1">
          Area Admin • Moderazione Piattaforma
        </span>
        <h1 class="h3 fw-bold mb-1">Moderazione Contenuti & Utenti</h1>
        <p class="text-secondary small mb-0" style="max-width: 720px">
          Monitora e modera recensioni, locali pubblicati, eventi cittadini, pop-up store, utenti
          registrati e prenotazioni attive su Trento Viva.
        </p>
      </div>

      <RouterLink
        to="/admin/validation"
        class="btn btn-outline-primary fw-semibold d-inline-flex align-items-center justify-content-center gap-2 flex-shrink-0"
      >
        <i class="bi bi-clipboard-check" aria-hidden="true" />
        <span>Validazione Locali ({{ overview.spacesPending }})</span>
      </RouterLink>
    </header>

    <!-- KPI Row -->
    <div class="row g-2 g-md-3">
      <div class="col-6 col-md-4 col-lg">
        <div class="tv-card p-3 text-center h-100">
          <div class="fs-4 fw-bold text-primary lh-1">{{ overview.reviewsTotal }}</div>
          <div class="small text-secondary fw-medium mt-1">Recensioni</div>
        </div>
      </div>
      <div class="col-6 col-md-4 col-lg">
        <div class="tv-card p-3 text-center h-100">
          <div class="fs-4 fw-bold text-dark lh-1">{{ overview.spacesTotal }}</div>
          <div class="small text-secondary fw-medium mt-1">
            Locali
            <span v-if="overview.spacesSuspended > 0" class="text-danger">({{ overview.spacesSuspended }} sosp.)</span>
          </div>
        </div>
      </div>
      <div class="col-6 col-md-4 col-lg">
        <div class="tv-card p-3 text-center h-100">
          <div class="fs-4 fw-bold text-dark lh-1">{{ overview.eventsTotal }}</div>
          <div class="small text-secondary fw-medium mt-1">
            Eventi
            <span v-if="overview.eventsHidden > 0" class="text-secondary">({{ overview.eventsHidden }} nasc.)</span>
          </div>
        </div>
      </div>
      <div class="col-6 col-md-6 col-lg">
        <div class="tv-card p-3 text-center h-100">
          <div class="fs-4 fw-bold text-dark lh-1">{{ overview.usersTotal }}</div>
          <div class="small text-secondary fw-medium mt-1">Utenti</div>
        </div>
      </div>
      <div class="col-12 col-md-6 col-lg">
        <div class="tv-card p-3 text-center h-100">
          <div class="fs-4 fw-bold text-success lh-1">{{ overview.bookingsActive }}</div>
          <div class="small text-secondary fw-medium mt-1">Prenotazioni attive / {{ overview.bookingsTotal }}</div>
        </div>
      </div>
    </div>

    <!-- Main Moderation Panel -->
    <div class="tv-card p-3 p-md-4 d-flex flex-column gap-3">
      <div class="d-flex flex-column flex-xl-row justify-content-between align-items-xl-center gap-3">
        <div class="tv-segmented align-self-start" role="tablist" aria-label="Sezioni moderazione">
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'REVIEWS'"
            class="tv-seg-btn"
            :class="{ 'tv-seg-active': activeTab === 'REVIEWS' }"
            @click="activeTab = 'REVIEWS'"
          >
            <span>Recensioni</span>
            <span class="tv-seg-count">{{ overview.reviewsTotal }}</span>
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'SPACES'"
            class="tv-seg-btn"
            :class="{ 'tv-seg-active': activeTab === 'SPACES' }"
            @click="activeTab = 'SPACES'"
          >
            <span>Locali</span>
            <span class="tv-seg-count">{{ overview.spacesTotal }}</span>
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'EVENTS'"
            class="tv-seg-btn"
            :class="{ 'tv-seg-active': activeTab === 'EVENTS' }"
            @click="activeTab = 'EVENTS'"
          >
            <span>Eventi</span>
            <span class="tv-seg-count">{{ overview.eventsTotal }}</span>
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'USERS'"
            class="tv-seg-btn"
            :class="{ 'tv-seg-active': activeTab === 'USERS' }"
            @click="activeTab = 'USERS'"
          >
            <span>Utenti</span>
            <span class="tv-seg-count">{{ overview.usersTotal }}</span>
          </button>
          <button
            type="button"
            role="tab"
            :aria-selected="activeTab === 'BOOKINGS'"
            class="tv-seg-btn"
            :class="{ 'tv-seg-active': activeTab === 'BOOKINGS' }"
            @click="activeTab = 'BOOKINGS'"
          >
            <span>Prenotazioni</span>
            <span class="tv-seg-count">{{ overview.bookingsTotal }}</span>
          </button>
        </div>

        <div class="input-group input-group-sm mod-search-group">
          <span class="input-group-text bg-white text-secondary">
            <i class="bi bi-search" aria-hidden="true" />
          </span>
          <input
            v-model="searchQuery"
            type="search"
            class="form-control"
            placeholder="Cerca nella sezione attuale..."
            aria-label="Filtra elementi di moderazione"
          />
        </div>
      </div>

      <div v-if="loading" class="text-center text-secondary py-5">
        <div class="spinner-border text-primary mb-2" role="status" />
        <div>Caricamento in corso...</div>
      </div>

      <!-- TAB: RECENSIONI -->
      <template v-else-if="activeTab === 'REVIEWS'">
        <div v-if="filteredReviews.length === 0" class="text-center text-secondary py-5">
          <i class="bi bi-chat-square-text fs-2 d-block mb-2 opacity-50" aria-hidden="true" />
          <p class="mb-0">Nessuna recensione trovata.</p>
        </div>
        <div v-else class="d-flex flex-column gap-3">
          <article
            v-for="r in filteredReviews"
            :key="r.id"
            class="border rounded-3 p-3 d-flex flex-column gap-2"
            :class="r.isHiddenByAdmin ? 'border-danger bg-danger-subtle bg-opacity-25' : ''"
            :data-testid="`mod-review-${r.id}`"
          >
            <div class="d-flex flex-wrap justify-content-between align-items-start gap-2">
              <div class="min-w-0">
                <div class="d-flex flex-wrap align-items-center gap-2 mb-1">
                  <span class="tv-meta-tag tv-meta-tag--neutral">
                    {{ r.direction === "CREATOR_TO_SPACE" ? "Creator → Locale" : "Locatario → Creator" }}
                  </span>
                  <span v-if="r.isHiddenByAdmin" class="tv-meta-tag tv-meta-tag--danger">
                    Sospesa
                  </span>
                  <span class="fw-bold text-warning small">
                    <i class="bi bi-star-fill me-1" aria-hidden="true" />{{ r.rating }}/5
                  </span>
                  <span class="small text-secondary">{{ formatDate(r.createdAt) }}</span>
                </div>
                <div class="fw-semibold small text-dark">
                  {{ r.authorName }} → {{ r.targetName }}
                  <span class="text-secondary fw-normal">• {{ r.spaceTitle }}</span>
                </div>
                <div v-if="r.isHiddenByAdmin && r.hiddenReason" class="small text-danger mt-1">
                  <strong>Motivazione:</strong> {{ r.hiddenReason }}
                </div>
              </div>
              <button
                v-if="r.isHiddenByAdmin"
                type="button"
                class="btn btn-sm btn-outline-success d-inline-flex align-items-center gap-1"
                :disabled="actionBusyId === r.id"
                @click="requestRestoreReview(r)"
              >
                <i class="bi bi-arrow-counterclockwise" aria-hidden="true" />
                <span>Ripristina</span>
              </button>
              <button
                v-else
                type="button"
                class="btn btn-sm btn-outline-danger d-inline-flex align-items-center gap-1"
                :disabled="actionBusyId === r.id"
                @click="requestDeleteReview(r)"
              >
                <i class="bi bi-eye-slash" aria-hidden="true" />
                <span>Sospendi</span>
              </button>
            </div>
            <p v-if="r.comment" class="small mb-0 text-dark">{{ r.comment }}</p>
            <p v-else class="small mb-0 text-secondary fst-italic">Nessun testo inserito.</p>
            <div v-if="r.landlordReply" class="bg-light rounded-2 px-3 py-2 small text-secondary">
              <strong class="text-dark">Risposta del locatario:</strong> {{ r.landlordReply.comment }}
            </div>
          </article>
        </div>
      </template>

      <!-- TAB: LOCALI -->
      <template v-else-if="activeTab === 'SPACES'">
        <div v-if="filteredSpaces.length === 0" class="text-center text-secondary py-5">
          <i class="bi bi-shop fs-2 d-block mb-2 opacity-50" aria-hidden="true" />
          <p class="mb-0">Nessun locale trovato.</p>
        </div>
        <div v-else class="d-flex flex-column gap-3">
          <article
            v-for="s in filteredSpaces"
            :key="s.id"
            class="border rounded-3 p-3 d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3"
          >
            <div class="min-w-0 flex-grow-1">
              <div class="d-flex flex-wrap align-items-center gap-1 mb-1">
                <span class="tv-meta-tag" :class="getSpaceStatusMeta(s.status).cls">
                  {{ getSpaceStatusMeta(s.status).label }}
                </span>
                <span class="tv-meta-tag tv-meta-tag--neutral">{{ getCategoryLabel(s.category) }}</span>
              </div>
              <h2 class="h6 fw-bold mb-1 text-truncate">{{ s.title }}</h2>
              <p class="small text-secondary mb-0 text-truncate">
                {{ s.address }} ({{ s.district }}) • Locatario: {{ s.landlordName }} • {{ s.dailyRateEur }} €/g
              </p>
            </div>
            <div class="d-flex flex-wrap justify-content-end gap-2 flex-shrink-0">
              <RouterLink :to="`/spaces/${s.id}`" class="btn btn-sm btn-outline-secondary">
                Apri
              </RouterLink>
              <RouterLink
                v-if="s.status === 'PENDING_VALIDATION'"
                to="/admin/validation"
                class="btn btn-sm btn-outline-primary"
              >
                Valida
              </RouterLink>
              <button
                v-else-if="s.status === 'FREE' || s.status === 'SUSPENDED'"
                type="button"
                class="btn btn-sm"
                :class="s.status === 'SUSPENDED' ? 'btn-outline-success' : 'btn-outline-danger'"
                :disabled="actionBusyId === s.id"
                @click="toggleSpaceStatus(s)"
              >
                {{ s.status === "SUSPENDED" ? "Ripristina" : "Sospendi" }}
              </button>
            </div>
          </article>
        </div>
      </template>

      <!-- TAB: EVENTI -->
      <template v-else-if="activeTab === 'EVENTS'">
        <div v-if="filteredEvents.length === 0" class="text-center text-secondary py-5">
          <i class="bi bi-calendar-event fs-2 d-block mb-2 opacity-50" aria-hidden="true" />
          <p class="mb-0">Nessun evento trovato.</p>
        </div>
        <div v-else class="d-flex flex-column gap-3">
          <article
            v-for="ev in filteredEvents"
            :key="ev.id"
            class="border rounded-3 p-3 d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-3"
          >
            <div class="d-flex gap-3 align-items-center min-w-0 flex-grow-1">
              <div class="mod-thumb rounded-3 overflow-hidden border bg-light flex-shrink-0">
                <img
                  v-if="ev.coverImageUrl"
                  :src="resolveApiUrl(ev.coverImageUrl)"
                  :alt="ev.title"
                  class="w-100 h-100 object-fit-cover"
                />
                <div v-else class="w-100 h-100 d-flex align-items-center justify-content-center text-secondary">
                  <i class="bi bi-calendar-event" aria-hidden="true" />
                </div>
              </div>
              <div class="min-w-0 flex-grow-1">
                <div class="d-flex flex-wrap align-items-center gap-1 mb-1">
                  <span class="tv-meta-tag tv-meta-tag--neutral">
                    {{ ev.sourceType === "ADMIN_CUSTOM" ? "Evento Cittadino" : "Pop-Up Creator" }}
                  </span>
                  <span
                    class="tv-meta-tag"
                    :class="ev.isPublished ? 'tv-meta-tag--success' : 'tv-meta-tag--danger'"
                  >
                    {{ ev.isPublished ? "Pubblicato" : "Sospeso" }}
                  </span>
                </div>
                <h2 class="h6 fw-bold mb-1 text-truncate">{{ ev.title }}</h2>
                <p class="small text-secondary mb-0 text-truncate">
                  {{ formatDateRange(ev.startDate, ev.endDate) }} • {{ ev.district }} • {{ ev.organizerName }}
                </p>
              </div>
            </div>
            <div class="d-flex flex-wrap justify-content-end gap-2 flex-shrink-0">
              <RouterLink
                v-if="ev.sourceType === 'ADMIN_CUSTOM'"
                :to="`/admin/events/${ev.id}/edit`"
                class="btn btn-sm btn-outline-primary"
              >
                Modifica
              </RouterLink>
              <button
                type="button"
                class="btn btn-sm"
                :class="ev.isPublished ? 'btn-outline-danger' : 'btn-outline-success'"
                :disabled="actionBusyId === ev.id"
                @click="toggleEventVisibility(ev)"
              >
                {{ ev.isPublished ? "Sospendi" : "Ripristina" }}
              </button>
            </div>
          </article>
        </div>
      </template>

      <!-- TAB: UTENTI -->
      <template v-else-if="activeTab === 'USERS'">
        <div v-if="filteredUsers.length === 0" class="text-center text-secondary py-5">
          <i class="bi bi-people fs-2 d-block mb-2 opacity-50" aria-hidden="true" />
          <p class="mb-0">Nessun utente trovato.</p>
        </div>
        <div v-else class="d-flex flex-column gap-2">
          <article
            v-for="u in filteredUsers"
            :key="u.id"
            class="border rounded-3 p-3 d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2"
          >
            <div class="min-w-0">
              <div class="d-flex flex-wrap align-items-center gap-1 mb-1">
                <span class="fw-bold text-dark">{{ u.fullName }}</span>
                <span v-if="u.isAnonymized" class="tv-meta-tag tv-meta-tag--warning">Anonimizzato</span>
              </div>
              <div class="small text-secondary text-truncate">
                {{ u.email }}
                <template v-if="u.organizationName"> • {{ u.organizationName }}</template>
                • Registrato il {{ formatDate(u.createdAt) }}
              </div>
            </div>
            <div class="d-flex flex-wrap gap-1 flex-shrink-0">
              <span
                v-for="role in u.roles"
                :key="role"
                class="tv-meta-tag tv-meta-tag--neutral"
              >
                {{ getRoleLabel(role) }}
              </span>
            </div>
          </article>
        </div>
      </template>

      <!-- TAB: PRENOTAZIONI -->
      <template v-else-if="activeTab === 'BOOKINGS'">
        <div v-if="filteredBookings.length === 0" class="text-center text-secondary py-5">
          <i class="bi bi-calendar-check fs-2 d-block mb-2 opacity-50" aria-hidden="true" />
          <p class="mb-0">Nessuna prenotazione trovata.</p>
        </div>
        <div v-else class="d-flex flex-column gap-2">
          <article
            v-for="b in filteredBookings"
            :key="b.id"
            class="border rounded-3 p-3 d-flex flex-column flex-md-row justify-content-between align-items-md-center gap-2"
          >
            <div class="min-w-0">
              <div class="d-flex flex-wrap align-items-center gap-1 mb-1">
                <span class="tv-meta-tag tv-meta-tag--neutral">
                  {{ getBookingStatusMeta(b.status).label }}
                </span>
                <span class="tv-meta-tag tv-meta-tag--neutral">
                  Pagamento: {{ getPaymentStatusLabel(b.paymentStatus) }}
                </span>
              </div>
              <div class="fw-bold small text-dark text-truncate">
                {{ b.spaceTitle }} <span class="text-secondary fw-normal">({{ b.spaceDistrict }})</span>
              </div>
              <div class="small text-secondary text-truncate">
                {{ formatDateRange(b.startDate, b.endDate) }} • Creator: {{ b.creatorName }} • Locatario: {{ b.landlordName }}
              </div>
            </div>
            <div class="fw-bold text-primary flex-shrink-0">
              {{ b.totalAmountEur.toFixed(2) }} €
            </div>
          </article>
        </div>
      </template>
    </div>

    <ConfirmModal
      :open="confirmState !== null"
      :title="confirmState?.title ?? ''"
      :message="confirmState?.message ?? ''"
      :confirm-label="confirmState?.confirmLabel ?? 'Conferma'"
      cancel-label="Annulla"
      :tone="confirmState?.tone ?? 'danger'"
      :loading="actionBusyId !== null"
      @cancel="confirmState = null"
      @confirm="handleConfirmAction"
    >
      <label for="mod-reason-input" class="form-label small fw-semibold text-dark mb-1">
        Motivazione <span class="text-secondary fw-normal">(opzionale — inviata nella notifica)</span>
      </label>
      <textarea
        id="mod-reason-input"
        v-model="moderationReason"
        class="form-control form-control-sm"
        rows="2"
        maxlength="500"
        placeholder="Es. Contenuto non conforme alle linee guida della piattaforma..."
      />
    </ConfirmModal>
  </section>
</template>

<style scoped lang="scss">
.mod-search-group {
  width: 100%;
}

@media (min-width: 1200px) {
  .mod-search-group {
    max-width: 300px;
  }
}

.mod-thumb {
  width: 60px;
  height: 60px;
}
</style>