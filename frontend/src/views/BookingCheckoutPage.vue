<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import PaymentHistoryTimeline from "@/components/payments/PaymentHistoryTimeline.vue";
import { HttpClientError, httpClient } from "@/services/httpClient";
import { useAuthStore } from "@/stores/auth.store";
import { useBookingsStore } from "@/stores/bookings.store";
import { useToastStore } from "@/stores/toast.store";
import type { SpaceDetail } from "@/types/api.types";
import { formatDateRange, formatDateTime } from "@/utils/dateFormatter";
import { formatCurrencyEur, getBookingStatusMeta, getPaymentStatusMeta, getProviderLabel } from "@/utils/statusLabels";

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const bookingsStore = useBookingsStore();
const toastStore = useToastStore();

const space = ref<SpaceDetail | null>(null);
const pageLoading = ref<boolean>(true);
const feedbackMessage = ref<string | null>(null);
const localError = ref<string | null>(null);

watch(localError, (msg) => {
  if (!msg) return;
  toastStore.error(msg);
  localError.value = null;
});

watch(feedbackMessage, (msg) => {
  if (!msg) return;
  const lower = msg.toLowerCase();
  if (
    lower.includes("confermato con successo") ||
    lower.includes("completato con successo") ||
    lower.includes("contratto accettato")
  ) {
    toastStore.success(msg);
  } else if (lower.includes("annullato") || lower.includes("rifiutato")) {
    toastStore.warning(msg);
  } else {
    toastStore.info(msg);
  }
  feedbackMessage.value = null;
});

function formatFutureDate(daysFromToday: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + daysFromToday);
  return d.toISOString().slice(0, 10);
}

const startDate = ref<string>(
  typeof route.query.startDate === "string" && route.query.startDate
    ? route.query.startDate
    : formatFutureDate(7)
);
const endDate = ref<string>(
  typeof route.query.endDate === "string" && route.query.endDate
    ? route.query.endDate
    : formatFutureDate(9)
);
const transienceReason = ref<string>("");
const simulatedOutcome = ref<"PAID" | "FAILED" | "TIMEOUT">("PAID");
const simulationPanelOpen = ref<boolean>(false);
const rejectionPanelOpen = ref<boolean>(false);
const rejectionReason = ref<string>("");
const receiptCopied = ref<boolean>(false);
const splitTransparencyOpen = ref<boolean>(true);
const stripeRedirecting = ref<boolean>(false);
const confirmingStripe = ref<boolean>(false);
const lastConfirmedSessionId = ref<string | null>(null);

const stripeEnabled = computed(() => Boolean(bookingsStore.paymentConfig?.stripeEnabled));
const stripeTestMode = computed(() => bookingsStore.paymentConfig?.stripeMode === "test");
const simulatedFallbackEnabled = computed(
  () => bookingsStore.paymentConfig?.simulatedFallbackEnabled ?? true
);

const bookingIdFromQuery = computed(() =>
  typeof route.query.bookingId === "string" && route.query.bookingId
    ? route.query.bookingId
    : bookingsStore.activeBooking?.id ?? null
);

const calculatedDurationDays = computed(() => {
  if (!startDate.value || !endDate.value) return 0;
  const s = Date.parse(`${startDate.value}T00:00:00Z`);
  const e = Date.parse(`${endDate.value}T00:00:00Z`);
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 0;
  return Math.floor((e - s) / 86400000) + 1;
});

const dateRangeInvalidMessage = computed<string | null>(() => {
  if (!startDate.value || !endDate.value) return "Seleziona entrambe le date.";
  if (calculatedDurationDays.value === 0) {
    return "La data di fine deve essere uguale o successiva alla data di inizio.";
  }
  if (calculatedDurationDays.value > 30) {
    return "La durata massima di un affitto flash è di 30 giorni inclusi.";
  }
  return null;
});

const livePreventivo = computed(() => {
  if (bookingsStore.activeBooking) {
    return bookingsStore.activeBooking.fees;
  }
  const rate = space.value?.dailyRateEur ?? 0;
  const days = Math.min(30, Math.max(1, calculatedDurationDays.value || 1));
  const baseCents = Math.round(rate * 100) * days;
  const creatorFeeCents = Math.round(baseCents * 0.1);
  const landlordFeeCents = Math.round(baseCents * 0.05);
  return {
    baseRentEur: baseCents / 100,
    creatorFeeEur: creatorFeeCents / 100,
    landlordFeeEur: landlordFeeCents / 100,
    totalChargedToCreatorEur: (baseCents + creatorFeeCents) / 100,
    netPayoutToLandlordEur: (baseCents - landlordFeeCents) / 100
  };
});

const currentBookingMeta = computed(() => {
  if (!bookingsStore.activeBooking) return null;
  return getBookingStatusMeta(bookingsStore.activeBooking.status);
});

const currentPaymentMeta = computed(() => {
  if (!bookingsStore.activeBooking) return null;
  return getPaymentStatusMeta(bookingsStore.activeBooking.payment.status);
});

interface StepItem {
  number: number;
  label: string;
  hint: string;
  state: "completed" | "active" | "upcoming" | "cancelled";
}

const workflowSteps = computed<StepItem[]>(() => {
  const status = bookingsStore.activeBooking?.status;
  if (!status) {
    return [
      { number: 1, label: "Date", hint: "Periodo 1–30 gg", state: "active" },
      { number: 2, label: "Contratto", hint: "Firma digitale", state: "upcoming" },
      { number: 3, label: "Pagamento", hint: "Checkout sicuro", state: "upcoming" },
      { number: 4, label: "Conferma", hint: "Ricevuta PDF", state: "upcoming" }
    ];
  }
  if (status === "CANCELLED" || status === "EXPIRED") {
    return [
      { number: 1, label: "Date", hint: "Selezionate", state: "completed" },
      { number: 2, label: "Contratto", hint: status === "CANCELLED" ? "Annullato" : "Scaduto", state: "cancelled" },
      { number: 3, label: "Pagamento", hint: "Bloccato", state: "upcoming" },
      { number: 4, label: "Conferma", hint: "Non emessa", state: "upcoming" }
    ];
  }
  if (status === "PENDING_SIGNATURE") {
    return [
      { number: 1, label: "Date", hint: `${bookingsStore.activeBooking?.durationDays ?? 0} gg`, state: "completed" },
      { number: 2, label: "Contratto", hint: "Da accettare", state: "active" },
      { number: 3, label: "Pagamento", hint: "Dopo firma", state: "upcoming" },
      { number: 4, label: "Conferma", hint: "Ricevuta PDF", state: "upcoming" }
    ];
  }
  if (status === "PENDING_PAYMENT") {
    return [
      { number: 1, label: "Date", hint: `${bookingsStore.activeBooking?.durationDays ?? 0} gg`, state: "completed" },
      { number: 2, label: "Contratto", hint: "Accettato", state: "completed" },
      { number: 3, label: "Pagamento", hint: "Da completare", state: "active" },
      { number: 4, label: "Conferma", hint: "Ricevuta PDF", state: "upcoming" }
    ];
  }
  return [
    { number: 1, label: "Date", hint: `${bookingsStore.activeBooking?.durationDays ?? 0} gg`, state: "completed" },
    { number: 2, label: "Contratto", hint: "Accettato", state: "completed" },
    { number: 3, label: "Pagamento", hint: "Pagato", state: "completed" },
    { number: 4, label: "Conferma", hint: "Attiva", state: "completed" }
  ];
});

const simulatedOutcomeLabel = computed(() => {
  switch (simulatedOutcome.value) {
    case "FAILED":
      return "Autorizzazione negata (simulata)";
    case "TIMEOUT":
      return "Timeout gateway (simulato)";
    default:
      return "Pagamento approvato (simulato)";
  }
});

async function copyReceiptCode(code: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(code);
    receiptCopied.value = true;
    window.setTimeout(() => {
      receiptCopied.value = false;
    }, 2000);
  } catch {
    receiptCopied.value = false;
  }
}

async function clearStripeQueryParams(): Promise<void> {
  const cleanQuery = { ...route.query };
  delete cleanQuery.stripe_session_id;
  delete cleanQuery.stripe_cancelled;
  await router.replace({ path: route.path, query: cleanQuery });
}

async function initCheckout(): Promise<void> {
  pageLoading.value = true;
  localError.value = null;
  try {
    const spaceId = String(route.params.id ?? "");
    const [, fetchedSpace] = await Promise.all([
      bookingsStore.fetchPaymentConfig(true),
      spaceId ? httpClient.get<SpaceDetail>(`/api/v1/spaces/${spaceId}`) : Promise.resolve(null)
    ]);
    if (fetchedSpace) {
      space.value = fetchedSpace;
    }

    const existingBookingId =
      typeof route.query.bookingId === "string" ? route.query.bookingId : "";
    if (existingBookingId) {
      const { booking } = await bookingsStore.fetchBookingAndContract(existingBookingId);
      startDate.value = booking.startDate;
      endDate.value = booking.endDate;
      transienceReason.value = booking.transienceReason ?? "";

      const returnedSessionId =
        typeof route.query.stripe_session_id === "string"
          ? route.query.stripe_session_id.trim()
          : "";
      const stripeCancelled = route.query.stripe_cancelled === "1";

      if (returnedSessionId && returnedSessionId !== lastConfirmedSessionId.value) {
        confirmingStripe.value = true;
        lastConfirmedSessionId.value = returnedSessionId;
        try {
          const confirmRes = await bookingsStore.confirmStripeSession(
            existingBookingId,
            returnedSessionId
          );
          feedbackMessage.value = `Pagamento Stripe confermato con successo! Ricevuta emessa: ${confirmRes.booking.payment.receiptId}. La prenotazione è ora confermata.`;
          if (space.value) {
            space.value = await httpClient.get<SpaceDetail>(`/api/v1/spaces/${space.value.id}`);
          }
        } catch (confirmErr) {
          localError.value =
            confirmErr instanceof HttpClientError
              ? confirmErr.message
              : "Impossibile verificare la sessione Stripe al rientro.";
        } finally {
          confirmingStripe.value = false;
          await clearStripeQueryParams();
        }
      } else if (stripeCancelled) {
        feedbackMessage.value =
          "Pagamento Stripe annullato: nessun addebito effettuato. Puoi riprovare quando desideri.";
        await clearStripeQueryParams();
      }
    } else {
      bookingsStore.activeBooking = null;
      bookingsStore.activeContract = null;
      bookingsStore.activeTransactions = [];
    }
  } catch (err) {
    localError.value =
      err instanceof HttpClientError ? err.message : "Impossibile inizializzare il checkout.";
  } finally {
    pageLoading.value = false;
  }
}

async function handleCreateBookingRequest(): Promise<void> {
  if (!space.value) return;
  localError.value = null;
  feedbackMessage.value = null;

  if (calculatedDurationDays.value < 1 || calculatedDurationDays.value > 30) {
    localError.value = "La durata dell'affitto flash deve essere compresa tra 1 e 30 giorni inclusi.";
    return;
  }

  try {
    const trimmedReason = transienceReason.value.trim();
    const created = await bookingsStore.createFlashBooking({
      spaceId: space.value.id,
      startDate: startDate.value,
      endDate: endDate.value,
      ...(trimmedReason ? { transienceReason: trimmedReason } : {})
    });
    await bookingsStore.fetchBookingAndContract(created.id);
    await router.replace({
      path: route.path,
      query: { ...route.query, bookingId: created.id }
    });
    feedbackMessage.value =
      "Richiesta registrata in stato In attesa di firma. Esamina e accetta il contratto simulato per sbloccare il pagamento.";
  } catch (err) {
    localError.value =
      err instanceof HttpClientError ? err.message : "Errore durante la creazione della prenotazione.";
  }
}

async function handleAcceptContract(accepted: boolean): Promise<void> {
  const bId = bookingIdFromQuery.value;
  if (!bId) return;
  localError.value = null;
  feedbackMessage.value = null;
  try {
    const res = await bookingsStore.acceptOrRejectContract(
      bId,
      accepted,
      accepted ? undefined : rejectionReason.value
    );
    rejectionPanelOpen.value = false;
    if (res.booking.status === "CANCELLED") {
      feedbackMessage.value =
        "Hai rifiutato il contratto simulato: la richiesta è stata annullata e le date restano libere.";
    } else {
      feedbackMessage.value =
        "Contratto accettato! Ora puoi confermare il pagamento simulato per riservare definitivamente le date.";
    }
  } catch (err) {
    localError.value =
      err instanceof HttpClientError ? err.message : "Errore nella gestione del contratto.";
  }
}

async function handleStripeCheckout(): Promise<void> {
  const bId = bookingIdFromQuery.value;
  if (!bId) return;
  localError.value = null;
  feedbackMessage.value = null;
  stripeRedirecting.value = true;
  try {
    const session = await bookingsStore.createStripeSession(bId);
    window.location.assign(session.checkoutUrl);
  } catch (err) {
    stripeRedirecting.value = false;
    localError.value =
      err instanceof HttpClientError
        ? err.message
        : "Impossibile avviare la sessione Stripe Checkout.";
  }
}

async function handlePayCheckout(): Promise<void> {
  const bId = bookingIdFromQuery.value;
  if (!bId) return;
  localError.value = null;
  feedbackMessage.value = null;
  try {
    const res = await bookingsStore.checkoutPayment(bId, simulatedOutcome.value);
    feedbackMessage.value = `Pagamento completato con successo. Ricevuta emessa: ${res.booking.payment.receiptId}. La prenotazione è ora confermata.`;
    if (space.value) {
      space.value = await httpClient.get<SpaceDetail>(`/api/v1/spaces/${space.value.id}`);
    }
  } catch (err) {
    localError.value =
      err instanceof HttpClientError
        ? err.message
        : "Pagamento simulato non riuscito. La prenotazione resta non confermata.";
  }
}

onMounted(() => {
  void initCheckout();
});

watch(
  () => [route.params.id, route.query.bookingId],
  () => {
    void initCheckout();
  }
);
</script>

<template>
  <div class="container-fluid px-0 pb-4" data-testid="booking-checkout-page">
    <!-- Breadcrumb -->
    <nav aria-label="Breadcrumb" class="mb-2">
      <ol class="breadcrumb small mb-0">
        <li class="breadcrumb-item">
          <RouterLink to="/explore" class="text-decoration-none">Esplora</RouterLink>
        </li>
        <li v-if="space" class="breadcrumb-item">
          <RouterLink :to="`/spaces/${space.id}`" class="text-decoration-none">
            {{ space.title }}
          </RouterLink>
        </li>
        <li class="breadcrumb-item active" aria-current="page">Checkout Affitto Flash</li>
      </ol>
    </nav>

    <!-- Testata + Stepper di avanzamento -->
    <header class="tv-card p-3 p-md-4 mb-4">
      <div class="d-flex flex-wrap justify-content-between align-items-start gap-3 mb-3">
        <div>
          <div class="tv-eyebrow mb-1">
            <i class="bi bi-shield-check me-1" aria-hidden="true" />
            Prenotazione Protetta • Affitto Flash
          </div>
          <h1 class="h3 fw-bold mb-1">Checkout e Contratto Simulato</h1>
          <p class="small text-secondary mb-0">
            Completa i passaggi in sequenza: le date vengono bloccate solo dopo firma, esito positivo del pagamento e verifica di disponibilità.
          </p>
        </div>

        <div v-if="currentBookingMeta" class="d-flex flex-wrap align-items-center gap-2">
          <span class="tv-meta-tag" :class="currentBookingMeta.tagClass">
            <i class="bi" :class="currentBookingMeta.icon" aria-hidden="true" />
            {{ currentBookingMeta.label }}
          </span>
          <span
            v-if="currentPaymentMeta && bookingsStore.activeBooking?.payment.status !== 'PENDING'"
            class="tv-meta-tag"
            :class="currentPaymentMeta.tagClass"
          >
            <i class="bi" :class="currentPaymentMeta.icon" aria-hidden="true" />
            Pagamento: {{ currentPaymentMeta.label }}
          </span>
        </div>
      </div>

      <ol class="checkout-stepper list-unstyled mb-0" aria-label="Avanzamento prenotazione">
        <li
          v-for="step in workflowSteps"
          :key="step.number"
          class="checkout-step"
          :class="`checkout-step--${step.state}`"
        >
          <span class="checkout-step__circle" aria-hidden="true">
            <i v-if="step.state === 'completed'" class="bi bi-check-lg" />
            <i v-else-if="step.state === 'cancelled'" class="bi bi-x-lg" />
            <span v-else>{{ step.number }}</span>
          </span>
          <div class="checkout-step__text">
            <div class="checkout-step__label">{{ step.label }}</div>
            <div class="checkout-step__hint">{{ step.hint }}</div>
          </div>
        </li>
      </ol>
    </header>

    <div v-if="pageLoading" class="tv-card p-5 text-center text-secondary">
      <div class="spinner-border text-primary mb-2" role="status" />
      <div>Preparazione flusso prenotazione e contratto simulato...</div>
    </div>

    <div v-else class="row g-4">
      <!-- Colonna principale -->
      <div class="col-12 col-lg-8 d-flex flex-column gap-4">

        <!-- STEP 1: Finestra Affitto Flash -->
        <section class="tv-card p-4">
          <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <div class="d-flex align-items-center gap-2">
              <span class="step-pill">1</span>
              <h2 class="h5 fw-bold mb-0">Finestra Affitto Flash (1–30 giorni)</h2>
            </div>
            <span v-if="bookingsStore.activeBooking" class="small text-secondary">
              <i class="bi bi-calendar3 me-1" aria-hidden="true" />
              {{ formatDateRange(bookingsStore.activeBooking.startDate, bookingsStore.activeBooking.endDate) }}
            </span>
          </div>

          <div class="row g-3">
            <div class="col-12 col-sm-5">
              <label for="checkout-start-date" class="form-label small fw-semibold">
                Data inizio (inclusa)
              </label>
              <input
                id="checkout-start-date"
                v-model="startDate"
                type="date"
                class="form-control"
                :disabled="Boolean(bookingsStore.activeBooking)"
              />
            </div>
            <div class="col-12 col-sm-5">
              <label for="checkout-end-date" class="form-label small fw-semibold">
                Data fine (inclusa)
              </label>
              <input
                id="checkout-end-date"
                v-model="endDate"
                type="date"
                class="form-control"
                :disabled="Boolean(bookingsStore.activeBooking)"
              />
            </div>
            <div class="col-12 col-sm-2 d-flex align-items-end">
              <div class="duration-box w-100 text-center">
                <div class="small text-secondary">Durata</div>
                <div class="fw-bold text-primary">{{ calculatedDurationDays }} gg</div>
              </div>
            </div>
          </div>

          <div class="mt-3">
            <label for="checkout-transience-reason" class="form-label small fw-semibold mb-1">
              Motivo specifico di transitorietà (L. 392/1978, opzionale)
            </label>
            <input
              id="checkout-transience-reason"
              v-model="transienceReason"
              type="text"
              maxlength="500"
              class="form-control"
              placeholder="Es. Pop-up store natalizio e presentazione nuova collezione"
              :disabled="Boolean(bookingsStore.activeBooking)"
              data-testid="transience-reason-input"
            />
            <div class="form-text small">
              Se indicato, verrà inserito nella clausola 4.1 e nell'oggetto del contratto.
            </div>
          </div>

          <div v-if="!bookingsStore.activeBooking && dateRangeInvalidMessage" class="small text-danger mt-2">
            <i class="bi bi-exclamation-circle me-1" aria-hidden="true" />
            {{ dateRangeInvalidMessage }}
          </div>

          <div v-if="space && space.bookedRanges.length > 0" class="mt-3 pt-3 border-top">
            <div class="small fw-semibold text-secondary mb-2">
              Periodi già prenotati (non selezionabili):
            </div>
            <div class="d-flex flex-wrap gap-2">
              <span
                v-for="(rng, i) in space.bookedRanges"
                :key="i"
                class="tv-meta-tag tv-meta-tag--danger border border-danger-subtle"
              >
                <i class="bi bi-calendar-x" aria-hidden="true" />
                {{ formatDateRange(rng.startDate, rng.endDate) }}
              </span>
            </div>
          </div>

          <div v-if="!bookingsStore.activeBooking" class="mt-4 d-flex flex-wrap align-items-center gap-2">
            <button
              v-if="authStore.hasRole('CREATOR')"
              type="button"
              class="btn btn-primary fw-semibold px-4"
              :disabled="bookingsStore.loading || Boolean(dateRangeInvalidMessage)"
              data-testid="create-booking-btn"
              @click="handleCreateBookingRequest"
            >
              <span
                v-if="bookingsStore.loading"
                class="spinner-border spinner-border-sm me-2"
                role="status"
                aria-hidden="true"
              />
              Genera Preventivo e Contratto Simulato
            </button>
            <RouterLink v-else to="/profile" class="btn btn-outline-primary">
              Abilita il ruolo Creatore per prenotare
            </RouterLink>
            <RouterLink
              v-if="space"
              :to="`/spaces/${space.id}`"
              class="btn btn-outline-secondary"
            >
              <i class="bi bi-arrow-left me-1" aria-hidden="true" />
              Torna al locale
            </RouterLink>
          </div>
        </section>

        <!-- STEP 2: Contratto Simulato -->
        <section v-if="bookingsStore.activeBooking && bookingsStore.activeContract" class="tv-card p-4">
          <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-3">
            <div class="d-flex align-items-start gap-2">
              <span class="step-pill">2</span>
              <div>
                <h2 class="h5 fw-bold mb-0">Contratto di Affitto Temporaneo Simulato</h2>
                <div class="small text-secondary">
                  Riferimento: <code class="ref-code">{{ bookingsStore.activeContract.contractNumber }}</code>
                </div>
              </div>
            </div>
            <div class="d-flex flex-wrap gap-2">
              <button
                type="button"
                class="btn btn-sm btn-outline-secondary"
                data-testid="download-contract-pdf-btn"
                @click="
                  bookingsStore.triggerDocumentDownload(
                    bookingsStore.activeBooking.id,
                    'contract',
                    'pdf'
                  )
                "
              >
                <i class="bi bi-file-earmark-pdf me-1" aria-hidden="true" />
                PDF
              </button>
              <button
                type="button"
                class="btn btn-sm btn-outline-secondary"
                @click="
                  bookingsStore.triggerDocumentDownload(
                    bookingsStore.activeBooking.id,
                    'contract',
                    'html'
                  )
                "
              >
                <i class="bi bi-file-earmark-code me-1" aria-hidden="true" />
                HTML
              </button>
            </div>
          </div>

          <div
            v-if="bookingsStore.activeBooking.annualThresholdWarning"
            class="alert alert-warning py-2 px-3 small mb-3"
            role="alert"
            data-testid="annual-threshold-warning"
          >
            <i class="bi bi-exclamation-triangle-fill me-1" aria-hidden="true" />
            {{ bookingsStore.activeBooking.annualThresholdWarning.message }}
          </div>

          <div
            class="contract-preview-frame overflow-auto"
            data-testid="contract-preview-html"
            v-html="bookingsStore.activeContract.renderedHtml"
          />

          <div
            v-if="bookingsStore.activeBooking.status === 'PENDING_SIGNATURE'"
            class="mt-3 pt-3 border-top d-flex flex-column gap-3"
          >
            <p class="small text-secondary mb-0">
              Accettando il contratto confermi di aver preso visione dei
              <RouterLink to="/termini" class="text-primary fw-semibold text-decoration-none">Termini e Condizioni</RouterLink>
              e dell'
              <RouterLink to="/privacy" class="text-primary fw-semibold text-decoration-none">Informativa Privacy & DAC7</RouterLink>.
            </p>
            <div class="d-flex flex-wrap gap-2">
              <button
                type="button"
                class="btn btn-success fw-semibold px-3"
                :disabled="bookingsStore.loading"
                data-testid="accept-contract-btn"
                @click="handleAcceptContract(true)"
              >
                <i class="bi bi-check2-circle me-1" aria-hidden="true" />
                Accetta Contratto e Procedi al Pagamento
              </button>
              <button
                type="button"
                class="btn btn-outline-danger"
                :disabled="bookingsStore.loading"
                @click="rejectionPanelOpen = !rejectionPanelOpen"
              >
                Rifiuta Contratto
              </button>
            </div>

            <div v-if="rejectionPanelOpen" class="reject-box">
              <label for="contract-reject-reason" class="form-label small fw-semibold mb-1">
                Motivazione rifiuto (opzionale)
              </label>
              <div class="d-flex flex-column flex-sm-row gap-2">
                <input
                  id="contract-reject-reason"
                  v-model="rejectionReason"
                  type="text"
                  class="form-control form-control-sm"
                  placeholder="Es. Date non più compatibili con l'evento..."
                />
                <button
                  type="button"
                  class="btn btn-sm btn-danger fw-semibold text-nowrap"
                  :disabled="bookingsStore.loading"
                  data-testid="reject-contract-btn"
                  @click="handleAcceptContract(false)"
                >
                  Conferma Rifiuto e Annulla
                </button>
              </div>
            </div>
          </div>

          <div
            v-else-if="bookingsStore.activeContract.isSigned"
            class="signed-banner mt-3 small"
          >
            <i class="bi bi-patch-check-fill me-2" aria-hidden="true" />
            <span>
              Contratto accettato telematicamente
              <span v-if="bookingsStore.activeContract.signedAt">
                il {{ formatDateTime(bookingsStore.activeContract.signedAt) }}
              </span>.
            </span>
          </div>

          <div
            v-else-if="bookingsStore.activeBooking.status === 'CANCELLED'"
            class="alert alert-secondary mt-3 mb-0 small d-flex flex-wrap justify-content-between align-items-center gap-2"
          >
            <span>
              <i class="bi bi-x-circle me-1" aria-hidden="true" />
              Questa richiesta di prenotazione è stata annullata. Le date sono tornate libere.
            </span>
            <RouterLink v-if="space" :to="`/spaces/${space.id}/book`" class="btn btn-sm btn-primary">
              Nuova Prenotazione
            </RouterLink>
          </div>
        </section>

        <!-- STEP 3: Checkout Pagamento Simulato (RNF-07) -->
        <section v-if="bookingsStore.activeBooking" class="tv-card p-4">
          <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <div class="d-flex align-items-center gap-2">
              <span class="step-pill">3</span>
              <h2 class="h5 fw-bold mb-0">Pagamento Digitale Protetto</h2>
            </div>
            <span class="tv-meta-tag tv-meta-tag--primary">
              <i class="bi bi-lock-fill" aria-hidden="true" />
              RNF-07 • Nessun dato carta
            </span>
          </div>

          <!-- Stato: contratto non ancora accettato -->
          <div
            v-if="bookingsStore.activeBooking.status === 'PENDING_SIGNATURE'"
            class="locked-step-box small"
          >
            <i class="bi bi-shield-lock me-2" aria-hidden="true" />
            Accetta prima il contratto simulato al punto 2 per sbloccare il pagamento.
          </div>

          <!-- Stato: pronto al pagamento -->
          <div
            v-else-if="bookingsStore.activeBooking.status === 'PENDING_PAYMENT'"
            class="d-flex flex-column gap-3"
          >
            <div class="gateway-card">
              <div class="d-flex flex-wrap justify-content-between align-items-center gap-3">
                <div class="d-flex align-items-center gap-3">
                  <div
                    class="gateway-icon"
                    :class="{ 'gateway-icon--stripe': stripeEnabled }"
                    aria-hidden="true"
                  >
                    <i
                      class="bi"
                      :class="stripeEnabled ? 'bi-shield-lock-fill' : 'bi-credit-card-2-front'"
                    />
                  </div>
                  <div>
                    <div class="d-flex flex-wrap align-items-center gap-2">
                      <span class="fw-bold">
                        {{ stripeEnabled ? "Stripe Checkout" : "Gateway PCI Simulato" }}
                      </span>
                      <span
                        v-if="stripeEnabled"
                        class="stripe-mode-pill"
                        :class="stripeTestMode ? 'stripe-mode-pill--test' : 'stripe-mode-pill--live'"
                        data-testid="payment-provider-badge"
                      >
                        <i
                          class="bi"
                          :class="stripeTestMode ? 'bi-flask' : 'bi-check-circle-fill'"
                          aria-hidden="true"
                        />
                        {{ stripeTestMode ? "Test Mode" : "Live" }}
                      </span>
                      <span
                        v-else
                        class="stripe-mode-pill stripe-mode-pill--sim"
                        data-testid="payment-provider-badge"
                      >
                        <i class="bi bi-sliders" aria-hidden="true" />
                        Simulato
                      </span>
                    </div>
                    <div class="small text-secondary">
                      {{
                        stripeEnabled
                          ? "Verrai reindirizzato alla pagina di pagamento ospitata da Stripe: nessun dato carta transita né viene salvato su TrentoViva."
                          : "Ambiente prototipale: non viene richiesto né salvato alcun numero di carta o IBAN reale."
                      }}
                    </div>
                  </div>
                </div>
                <div class="text-sm-end">
                  <div class="small text-secondary">Importo da autorizzare</div>
                  <div class="fs-5 fw-bold text-primary">
                    {{ formatCurrencyEur(livePreventivo.totalChargedToCreatorEur) }}
                  </div>
                </div>
              </div>

              <div
                v-if="!stripeEnabled || simulatedFallbackEnabled"
                class="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-3 pt-3 border-top"
              >
                <button
                  type="button"
                  class="btn btn-sm btn-link text-decoration-none px-0 text-secondary"
                  data-testid="toggle-qa-fallback-btn"
                  @click="simulationPanelOpen = !simulationPanelOpen"
                >
                  <i class="bi bi-sliders me-1" aria-hidden="true" />
                  {{
                    stripeEnabled
                      ? "Controlli fallback simulato (Demo / QA)"
                      : "Controlli simulazione (Demo / QA)"
                  }}
                  <i
                    class="bi ms-1"
                    :class="simulationPanelOpen ? 'bi-chevron-up' : 'bi-chevron-down'"
                    aria-hidden="true"
                  />
                </button>

                <span
                  v-if="simulatedOutcome !== 'PAID'"
                  class="tv-meta-tag"
                  :class="simulatedOutcome === 'TIMEOUT' ? 'tv-meta-tag--warning' : 'tv-meta-tag--danger'"
                >
                  Modalità test: {{ simulatedOutcome }}
                </span>
              </div>

              <div v-if="simulationPanelOpen" class="simulation-drawer mt-2">
                <label for="simulated-outcome-select" class="form-label small fw-semibold mb-1">
                  Esito simulato gateway
                </label>
                <select
                  id="simulated-outcome-select"
                  v-model="simulatedOutcome"
                  class="form-select form-select-sm"
                >
                  <option value="PAID">Pagamento approvato (simulato)</option>
                  <option value="FAILED">Autorizzazione negata (simulata)</option>
                  <option value="TIMEOUT">Timeout del gateway (simulato)</option>
                </select>
                <div class="small text-secondary mt-1">
                  Esito selezionato: <strong>{{ simulatedOutcomeLabel }}</strong>. Ogni chiamata usa una chiave di idempotenza univoca.
                </div>
              </div>

              <div class="mt-3 d-flex flex-column gap-2">
                <button
                  v-if="stripeEnabled"
                  type="button"
                  class="btn btn-primary btn-lg w-100 fw-semibold"
                  :disabled="bookingsStore.loading || stripeRedirecting || confirmingStripe"
                  data-testid="stripe-checkout-btn"
                  @click="handleStripeCheckout"
                >
                  <span
                    v-if="stripeRedirecting || confirmingStripe || bookingsStore.loading"
                    class="spinner-border spinner-border-sm me-2"
                    role="status"
                    aria-hidden="true"
                  />
                  <i v-else class="bi bi-lock-fill me-2" aria-hidden="true" />
                  {{
                    confirmingStripe
                      ? "Verifica pagamento Stripe..."
                      : `Paga con Stripe Checkout • ${formatCurrencyEur(livePreventivo.totalChargedToCreatorEur)}`
                  }}
                </button>

                <button
                  v-if="!stripeEnabled || (simulatedFallbackEnabled && simulationPanelOpen)"
                  type="button"
                  class="btn w-100 fw-semibold"
                  :class="stripeEnabled ? 'btn-outline-secondary' : 'btn-primary btn-lg'"
                  :disabled="bookingsStore.loading || stripeRedirecting || confirmingStripe"
                  data-testid="pay-checkout-btn"
                  @click="handlePayCheckout"
                >
                  <span
                    v-if="bookingsStore.loading && !stripeRedirecting"
                    class="spinner-border spinner-border-sm me-2"
                    role="status"
                    aria-hidden="true"
                  />
                  <i v-else class="bi bi-shield-check me-2" aria-hidden="true" />
                  {{
                    stripeEnabled
                      ? `Esegui Fallback Simulato (${simulatedOutcome})`
                      : `Conferma e Paga ${formatCurrencyEur(livePreventivo.totalChargedToCreatorEur)}`
                  }}
                </button>
              </div>
            </div>
          </div>

          <!-- Stato: Confermata -->
          <div
            v-else-if="
              bookingsStore.activeBooking.status === 'CONFIRMED' ||
              bookingsStore.activeBooking.status === 'ACTIVE' ||
              bookingsStore.activeBooking.status === 'COMPLETED'
            "
            class="confirmed-card"
            data-testid="booking-confirmed-banner"
          >
            <div class="d-flex flex-wrap align-items-start gap-3">
              <div class="confirmed-icon" aria-hidden="true">
                <i class="bi bi-check-lg" />
              </div>
              <div class="flex-grow-1">
                <div class="tv-eyebrow text-success mb-1">Conferma Emessa</div>
                <h3 class="h5 fw-bold mb-1">Prenotazione Confermata!</h3>
                <p class="small text-secondary mb-3">
                  Periodo riservato: <strong>{{ formatDateRange(bookingsStore.activeBooking.startDate, bookingsStore.activeBooking.endDate) }}</strong>
                  • Totale pagato: <strong>{{ formatCurrencyEur(bookingsStore.activeBooking.fees.totalChargedToCreatorEur) }}</strong>
                </p>

                <div
                  v-if="bookingsStore.activeBooking.payment.receiptId"
                  class="receipt-chip mb-3"
                >
                  <div>
                    <div class="small text-secondary">Codice Ricevuta</div>
                    <div class="d-flex flex-wrap align-items-center gap-2">
                      <code class="fw-semibold text-dark">{{ bookingsStore.activeBooking.payment.receiptId }}</code>
                      <span class="stripe-mode-pill stripe-mode-pill--provider">
                        <i class="bi bi-patch-check" aria-hidden="true" />
                        {{ getProviderLabel(bookingsStore.activeBooking.payment.provider) }}
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    class="btn btn-sm btn-outline-secondary"
                    @click="copyReceiptCode(bookingsStore.activeBooking.payment.receiptId!)"
                  >
                    <i
                      class="bi me-1"
                      :class="receiptCopied ? 'bi-check-lg' : 'bi-copy'"
                      aria-hidden="true"
                    />
                    {{ receiptCopied ? "Copiato" : "Copia" }}
                  </button>
                </div>

                <div class="d-flex flex-wrap gap-2">
                  <button
                    type="button"
                    class="btn btn-success fw-semibold"
                    data-testid="download-receipt-pdf-btn"
                    @click="
                      bookingsStore.triggerDocumentDownload(
                        bookingsStore.activeBooking.id,
                        'receipt',
                        'pdf'
                      )
                    "
                  >
                    <i class="bi bi-receipt me-1" aria-hidden="true" />
                    Scarica Ricevuta (PDF)
                  </button>
                  <RouterLink
                    :to="`/creator/bookings/${bookingsStore.activeBooking.id}/popup`"
                    class="btn btn-tv-dark fw-semibold"
                  >
                    <i class="bi bi-shop me-1" aria-hidden="true" />
                    Pubblica Pop-Up Store
                  </RouterLink>
                  <RouterLink to="/creator/bookings" class="btn btn-outline-secondary">
                    <i class="bi bi-list-check me-1" aria-hidden="true" />
                    Le Mie Prenotazioni
                  </RouterLink>
                </div>
              </div>
            </div>
          </div>

          <!-- Stato: annullata / scaduta -->
          <div v-else class="locked-step-box small">
            <i class="bi bi-info-circle me-2" aria-hidden="true" />
            Pagamento non disponibile per una prenotazione in stato
            <strong>{{ currentBookingMeta?.label ?? getBookingStatusMeta(bookingsStore.activeBooking.status).label }}</strong>.
          </div>

          <!-- Storico tentativi di pagamento -->
          <div class="mt-4 pt-3 border-top">
            <div class="d-flex justify-content-between align-items-center mb-2">
              <h3 class="h6 fw-bold mb-0">
                <i class="bi bi-clock-history me-1 text-primary" aria-hidden="true" />
                Storico tentativi di pagamento
              </h3>
              <span class="small text-secondary">
                {{ bookingsStore.activeTransactions.length }}
                {{ bookingsStore.activeTransactions.length === 1 ? "registrazione" : "registrazioni" }}
              </span>
            </div>
            <PaymentHistoryTimeline :transactions="bookingsStore.activeTransactions" />
          </div>
        </section>
      </div>

      <!-- Sidebar riepilogo economico split-fee -->
      <aside class="col-12 col-lg-4">
        <div class="tv-card p-4 position-sticky" style="top: 1.5rem">
          <div class="tv-eyebrow mb-1">Riepilogo Ordine</div>
          <h2 class="h5 fw-bold mb-3">Dettaglio Importi</h2>

          <div v-if="space" class="mb-3 pb-3 border-bottom">
            <div class="fw-bold">{{ space.title }}</div>
            <div class="small text-secondary">{{ space.address }} • {{ space.district }}</div>
            <div class="d-flex justify-content-between align-items-center mt-2 small">
              <span class="text-secondary">Tariffa giornaliera</span>
              <span class="fw-semibold text-primary">{{ formatCurrencyEur(space.dailyRateEur) }} / gg</span>
            </div>
            <div v-if="calculatedDurationDays > 0" class="d-flex justify-content-between align-items-center mt-1 small">
              <span class="text-secondary">Periodo</span>
              <span class="fw-semibold">{{ formatDateRange(startDate, endDate) }}</span>
            </div>
          </div>

          <dl class="row small mb-0 gy-2">
            <dt class="col-7 text-secondary">
              Canone base ({{ calculatedDurationDays }} gg)
            </dt>
            <dd class="col-5 text-end fw-semibold mb-0">
              {{ formatCurrencyEur(livePreventivo.baseRentEur) }}
            </dd>

            <dt class="col-7 text-secondary">
              Commissione servizio (+10%)
            </dt>
            <dd class="col-5 text-end fw-semibold mb-0">
              + {{ formatCurrencyEur(livePreventivo.creatorFeeEur) }}
            </dd>
          </dl>

          <div class="total-highlight mt-3">
            <div>
              <div class="small text-secondary">Totale a carico Creatore</div>
              <div class="fw-bold text-primary fs-4">
                {{ formatCurrencyEur(livePreventivo.totalChargedToCreatorEur) }}
              </div>
            </div>
            <i class="bi bi-shield-check fs-4 text-primary" aria-hidden="true" />
          </div>

          <!-- Trasparenza Split-Fee RF-10 (box secondario separato) -->
          <div class="split-transparency mt-3">
            <button
              type="button"
              class="btn btn-sm w-100 d-flex justify-content-between align-items-center px-0 py-0 text-secondary"
              @click="splitTransparencyOpen = !splitTransparencyOpen"
            >
              <span class="small fw-semibold">Trasparenza Split-Fee (RF-10)</span>
              <i
                class="bi"
                :class="splitTransparencyOpen ? 'bi-chevron-up' : 'bi-chevron-down'"
                aria-hidden="true"
              />
            </button>
            <dl v-if="splitTransparencyOpen" class="row small mb-0 mt-2 gy-1">
              <dt class="col-7 text-secondary">Trattenuta piattaforma (-5%)</dt>
              <dd class="col-5 text-end text-secondary mb-0">
                − {{ formatCurrencyEur(livePreventivo.landlordFeeEur) }}
              </dd>
              <dt class="col-7 text-secondary">Netto stimato Proprietario</dt>
              <dd class="col-5 text-end fw-semibold text-success mb-0">
                {{ formatCurrencyEur(livePreventivo.netPayoutToLandlordEur) }}
              </dd>
            </dl>
          </div>

          <ul class="trust-list list-unstyled small text-secondary mb-0 mt-3 pt-3 border-top">
            <li><i class="bi bi-check2 text-success me-2" aria-hidden="true" />Protezione atomica anti double-booking</li>
            <li><i class="bi bi-check2 text-success me-2" aria-hidden="true" />Richiesta protetta da idempotenza</li>
            <li><i class="bi bi-check2 text-success me-2" aria-hidden="true" />Nessuna carta o IBAN memorizzati</li>
          </ul>
        </div>
      </aside>
    </div>
  </div>
</template>

<style scoped lang="scss">
.checkout-stepper {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 0.75rem;
}

@media (max-width: 767.98px) {
  .checkout-stepper {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

.checkout-step {
  display: flex;
  align-items: center;
  gap: 0.65rem;
  padding: 0.6rem 0.75rem;
  border-radius: 10px;
  border: 1px solid #e1e8e8;
  background-color: #f8fafa;

  &__circle {
    width: 30px;
    height: 30px;
    border-radius: 50%;
    flex-shrink: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    font-size: 0.85rem;
    font-weight: 700;
    background-color: #e4ebeb;
    color: #5b6666;
  }

  &__label {
    font-size: 0.86rem;
    font-weight: 700;
    line-height: 1.2;
    color: #1E2424;
  }

  &__hint {
    font-size: 0.74rem;
    color: #637070;
    line-height: 1.2;
  }

  &--active {
    border-color: #3B6666;
    background-color: rgba(59, 102, 102, 0.08);

    .checkout-step__circle {
      background-color: #3B6666;
      color: #ffffff;
    }
  }

  &--completed {
    border-color: rgba(35, 107, 67, 0.25);
    background-color: rgba(35, 107, 67, 0.06);

    .checkout-step__circle {
      background-color: #236B43;
      color: #ffffff;
    }
  }

  &--cancelled {
    border-color: rgba(180, 35, 24, 0.25);
    background-color: rgba(180, 35, 24, 0.06);

    .checkout-step__circle {
      background-color: #B42318;
      color: #ffffff;
    }
  }
}

.step-pill {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background-color: #3B6666;
  color: #ffffff;
  font-size: 0.82rem;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.duration-box {
  background-color: #f4f7f7;
  border: 1px solid #d5dddd;
  border-radius: 10px;
  padding: 0.4rem 0.6rem;
}

.ref-code {
  background-color: #eef2f2;
  color: #2C4E4E;
  padding: 1px 6px;
  border-radius: 5px;
}

.contract-preview-frame {
  max-height: 300px;
  padding: 1rem 1.25rem;
  background-color: #fbfcfc;
  border: 1px solid #d5dddd;
  border-radius: 12px;
  box-shadow: inset 0 1px 3px rgba(30, 36, 36, 0.04);
}

.reject-box {
  padding: 0.85rem;
  border-radius: 10px;
  background-color: rgba(180, 35, 24, 0.04);
  border: 1px solid rgba(180, 35, 24, 0.2);
}

.signed-banner {
  display: flex;
  align-items: center;
  padding: 0.65rem 0.9rem;
  border-radius: 10px;
  background-color: rgba(35, 107, 67, 0.1);
  color: #236B43;
  font-weight: 600;
}

.locked-step-box {
  padding: 0.85rem 1rem;
  border-radius: 10px;
  background-color: rgba(154, 103, 0, 0.08);
  border: 1px solid rgba(154, 103, 0, 0.2);
  color: #7c5200;
}

.gateway-card {
  padding: 1.15rem;
  border-radius: 14px;
  background: linear-gradient(180deg, #ffffff 0%, #f5f8f8 100%);
  border: 1px solid #cfd9d9;
}

.gateway-icon {
  width: 44px;
  height: 44px;
  border-radius: 12px;
  background-color: rgba(59, 102, 102, 0.12);
  color: #2C4E4E;
  font-size: 1.3rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.simulation-drawer {
  padding: 0.85rem;
  border-radius: 10px;
  background-color: #eef2f2;
  border: 1px dashed #b8c5c5;
}

.confirmed-card {
  padding: 1.25rem;
  border-radius: 14px;
  background: linear-gradient(180deg, rgba(35, 107, 67, 0.06) 0%, #ffffff 100%);
  border: 1px solid rgba(35, 107, 67, 0.28);
}

.confirmed-icon {
  width: 46px;
  height: 46px;
  border-radius: 50%;
  background-color: #236B43;
  color: #ffffff;
  font-size: 1.5rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}

.receipt-chip {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.85rem;
  padding: 0.55rem 0.8rem;
  border-radius: 10px;
  background-color: #f4f7f7;
  border: 1px solid #d5dddd;
}

.total-highlight {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.85rem 1rem;
  border-radius: 12px;
  background-color: rgba(59, 102, 102, 0.08);
  border: 1px solid rgba(59, 102, 102, 0.2);
}

.split-transparency {
  padding: 0.7rem 0.85rem;
  border-radius: 10px;
  background-color: #f6f8f8;
  border: 1px solid #e1e8e8;
}

.trust-list li + li {
  margin-top: 0.35rem;
}

.gateway-icon--stripe {
  background: rgba(99, 91, 255, 0.12);
  color: #4b43e5;
  border: 1px solid rgba(99, 91, 255, 0.28);
}

.stripe-mode-pill {
  display: inline-flex;
  align-items: center;
  gap: 0.3rem;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.02em;
  padding: 0.18rem 0.55rem;
  border-radius: 999px;
  line-height: 1.25;
}

.stripe-mode-pill--test {
  background: rgba(255, 193, 7, 0.18);
  color: #7a5800;
  border: 1px solid rgba(255, 193, 7, 0.45);
}

.stripe-mode-pill--live {
  background: rgba(25, 135, 84, 0.14);
  color: #0f5132;
  border: 1px solid rgba(25, 135, 84, 0.35);
}

.stripe-mode-pill--sim {
  background: rgba(108, 117, 125, 0.14);
  color: #495057;
  border: 1px solid rgba(108, 117, 125, 0.3);
}

.stripe-mode-pill--provider {
  background: rgba(99, 91, 255, 0.1);
  color: #3f38c9;
  border: 1px solid rgba(99, 91, 255, 0.25);
}
</style>
