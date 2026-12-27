<script setup lang="ts">
import { formatDateRange } from "@/utils/dateFormatter";
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import { HttpClientError, httpClient } from "@/services/httpClient";
import { useAuthStore } from "@/stores/auth.store";
import { useBookingsStore } from "@/stores/bookings.store";
import type { SpaceDetail } from "@/types/api.types";

const route = useRoute();
const router = useRouter();
const authStore = useAuthStore();
const bookingsStore = useBookingsStore();

const space = ref<SpaceDetail | null>(null);
const pageLoading = ref<boolean>(true);
const feedbackMessage = ref<string | null>(null);
const localError = ref<string | null>(null);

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
const simulatedOutcome = ref<"PAID" | "FAILED" | "TIMEOUT">("PAID");
const rejectionReason = ref<string>("");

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

async function initCheckout(): Promise<void> {
  pageLoading.value = true;
  localError.value = null;
  try {
    const spaceId = String(route.params.id ?? "");
    if (spaceId) {
      space.value = await httpClient.get<SpaceDetail>(`/api/v1/spaces/${spaceId}`);
    }
    const existingBookingId =
      typeof route.query.bookingId === "string" ? route.query.bookingId : "";
    if (existingBookingId) {
      const { booking } = await bookingsStore.fetchBookingAndContract(existingBookingId);
      startDate.value = booking.startDate;
      endDate.value = booking.endDate;
    } else {
      bookingsStore.activeBooking = null;
      bookingsStore.activeContract = null;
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
    const created = await bookingsStore.createFlashBooking({
      spaceId: space.value.id,
      startDate: startDate.value,
      endDate: endDate.value
    });
    await bookingsStore.fetchBookingAndContract(created.id);
    await router.replace({
      path: route.path,
      query: { ...route.query, bookingId: created.id }
    });
    feedbackMessage.value =
      "Richiesta registrata in stato PENDING_SIGNATURE. Esamina e accetta il contratto simulato per procedere al pagamento.";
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
    if (res.booking.status === "CANCELLED") {
      feedbackMessage.value =
        "Hai rifiutato il contratto simulato: la richiesta è stata annullata e le date restano libere.";
    } else {
      feedbackMessage.value =
        "Contratto simulato accettato! Ora puoi completare il pagamento simulato per confermare la prenotazione.";
    }
  } catch (err) {
    localError.value =
      err instanceof HttpClientError ? err.message : "Errore nella gestione del contratto.";
  }
}

async function handlePayCheckout(): Promise<void> {
  const bId = bookingIdFromQuery.value;
  if (!bId) return;
  localError.value = null;
  feedbackMessage.value = null;
  try {
    const res = await bookingsStore.checkoutPayment(bId, simulatedOutcome.value);
    feedbackMessage.value = `Pagamento simulato completato con successo! Ricevuta ${res.booking.payment.receiptId}. La prenotazione è ora CONFIRMED.`;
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
  <div class="container-fluid px-0" data-testid="booking-checkout-page">
    <nav aria-label="Breadcrumb" class="mb-3">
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

    <div v-if="pageLoading" class="tv-card p-5 text-center text-secondary">
      <div class="spinner-border text-primary mb-2" role="status" />
      <div>Preparazione flusso prenotazione e contratto simulato...</div>
    </div>

    <div v-else class="row g-4">
      <!-- Colonna principale: Step 1 Date -> Step 2 Contratto -> Step 3 Pagamento -->
      <div class="col-12 col-lg-8 d-flex flex-column gap-4">
        <div v-if="localError" class="alert alert-danger mb-0" role="alert" data-testid="checkout-error">
          <i class="bi bi-exclamation-triangle-fill me-2" aria-hidden="true" />
          {{ localError }}
        </div>

        <div
          v-if="feedbackMessage"
          class="alert alert-info mb-0"
          role="status"
          data-testid="checkout-feedback"
        >
          <i class="bi bi-info-circle-fill me-2" aria-hidden="true" />
          {{ feedbackMessage }}
        </div>

        <!-- STEP 1: Selezione Finestra Temporale (1–30 giorni) -->
        <section class="tv-card p-4">
          <div class="d-flex justify-content-between align-items-center mb-3">
            <h1 class="h4 fw-bold mb-0">1. Finestra Affitto Flash (1–30 giorni)</h1>
            <span v-if="bookingsStore.activeBooking" class="tv-meta-tag tv-meta-tag--primary">
              <span class="rounded-circle d-inline-block" style="width: 6px; height: 6px; background-color: currentColor" aria-hidden="true" />
              Stato: {{ bookingsStore.activeBooking.status }}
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
              <div class="bg-light border rounded-3 px-3 py-2 w-100 text-center">
                <div class="small text-secondary">Durata</div>
                <div class="fw-bold">{{ calculatedDurationDays }} gg</div>
              </div>
            </div>
          </div>

          <div v-if="space && space.bookedRanges.length > 0" class="mt-3">
            <div class="small fw-semibold text-secondary mb-1">Periodi già occupati:</div>
            <div class="d-flex flex-wrap gap-2">
              <span
                v-for="(rng, i) in space.bookedRanges"
                :key="i"
                class="tv-meta-tag tv-meta-tag--danger border border-danger-subtle"
              >
                {{ formatDateRange(rng.startDate, rng.endDate) }}
              </span>
            </div>
          </div>

          <div v-if="!bookingsStore.activeBooking" class="mt-4 d-flex flex-wrap gap-2">
            <button
              v-if="authStore.hasRole('CREATOR')"
              type="button"
              class="btn btn-primary fw-semibold"
              :disabled="bookingsStore.loading"
              data-testid="create-booking-btn"
              @click="handleCreateBookingRequest"
            >
              Genera Preventivo e Contratto Simulato
            </button>
            <RouterLink v-else to="/profile" class="btn btn-outline-primary">
              Abilita il ruolo Creatore per prenotare
            </RouterLink>
          </div>
        </section>

        <!-- STEP 2: Consultazione e Accettazione Contratto Simulato -->
        <section v-if="bookingsStore.activeBooking && bookingsStore.activeContract" class="tv-card p-4">
          <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <div>
              <h2 class="h4 fw-bold mb-0">2. Contratto di Affitto Temporaneo Simulato</h2>
              <div class="small text-secondary">
                Codice: <strong>{{ bookingsStore.activeContract.contractNumber }}</strong>
              </div>
            </div>
            <div class="d-flex gap-2">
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
                Scarica Contratto (PDF)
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
                HTML
              </button>
            </div>
          </div>

          <div
            class="border rounded-3 p-3 bg-light overflow-auto"
            style="max-height: 290px"
            data-testid="contract-preview-html"
            v-html="bookingsStore.activeContract.renderedHtml"
          />

          <div
            v-if="bookingsStore.activeBooking.status === 'PENDING_SIGNATURE'"
            class="mt-3 pt-3 border-top d-flex flex-column gap-3"
          >
            <div class="d-flex flex-wrap gap-2">
              <button
                type="button"
                class="btn btn-success fw-semibold"
                :disabled="bookingsStore.loading"
                data-testid="accept-contract-btn"
                @click="handleAcceptContract(true)"
              >
                <i class="bi bi-check2-circle me-1" aria-hidden="true" />
                Accetta Contratto Simulato e Procedi al Pagamento
              </button>
              <button
                type="button"
                class="btn btn-outline-danger"
                :disabled="bookingsStore.loading"
                data-testid="reject-contract-btn"
                @click="handleAcceptContract(false)"
              >
                Rifiuta Contratto e Annulla
              </button>
            </div>
            <div>
              <input
                v-model="rejectionReason"
                type="text"
                class="form-control form-control-sm"
                placeholder="Motivazione opzionale in caso di rifiuto..."
              />
            </div>
          </div>

          <div v-else-if="bookingsStore.activeContract.isSigned" class="alert alert-success mt-3 mb-0 py-2 small">
            <i class="bi bi-patch-check-fill me-1" aria-hidden="true" />
            Contratto accettato telematicamente.
          </div>
        </section>

        <!-- STEP 3: Gateway Pagamento Simulato (Nessun dato carta richiesto - RNF-07) -->
        <section v-if="bookingsStore.activeBooking" class="tv-card p-4">
          <h2 class="h4 fw-bold mb-2">3. Checkout Pagamento Simulato (RNF-07)</h2>
          <p class="small text-secondary">
            Simulazione prototipale: non viene richiesto né memorizzato alcun numero di carta di credito o dato bancario reale.
          </p>

          <div
            v-if="bookingsStore.activeBooking.status === 'PENDING_SIGNATURE'"
            class="alert alert-warning mb-0 small"
          >
            Accetta prima il contratto simulato al punto 2 per sbloccare il pagamento.
          </div>

          <div
            v-else-if="bookingsStore.activeBooking.status === 'PENDING_PAYMENT'"
            class="d-flex flex-column gap-3"
          >
            <div class="row g-2 align-items-end">
              <div class="col-12 col-sm-6">
                <label for="simulated-outcome-select" class="form-label small fw-semibold">
                  Esito simulato gateway
                </label>
                <select
                  id="simulated-outcome-select"
                  v-model="simulatedOutcome"
                  class="form-select"
                >
                  <option value="PAID">PAID — Pagamento riuscito</option>
                  <option value="FAILED">FAILED — Autorizzazione negata (simulata)</option>
                  <option value="TIMEOUT">TIMEOUT — Timeout gateway (simulato)</option>
                </select>
              </div>
              <div class="col-12 col-sm-6">
                <button
                  type="button"
                  class="btn btn-primary w-100 fw-semibold"
                  :disabled="bookingsStore.loading"
                  data-testid="pay-checkout-btn"
                  @click="handlePayCheckout"
                >
                  Conferma e Paga €{{ livePreventivo.totalChargedToCreatorEur.toFixed(2) }}
                </button>
              </div>
            </div>
          </div>

          <div
            v-else-if="bookingsStore.activeBooking.status === 'CONFIRMED'"
            class="alert alert-success mb-0 d-flex flex-wrap justify-content-between align-items-center gap-2"
            data-testid="booking-confirmed-banner"
          >
            <div>
              <strong>Prenotazione Confermata!</strong> Ricevuta:
              <code>{{ bookingsStore.activeBooking.payment.receiptId }}</code>
            </div>
            <div class="d-flex gap-2">
              <button
                type="button"
                class="btn btn-sm btn-success"
                data-testid="download-receipt-pdf-btn"
                @click="
                  bookingsStore.triggerDocumentDownload(
                    bookingsStore.activeBooking.id,
                    'receipt',
                    'pdf'
                  )
                "
              >
                Scarica Ricevuta (PDF)
              </button>
              <RouterLink to="/creator/bookings" class="btn btn-sm btn-outline-dark">
                Le Mie Prenotazioni
              </RouterLink>
            </div>
          </div>
        </section>
      </div>

      <!-- Colonna laterale: Riepilogo Split-Fee (+10% Creatore / -5% Proprietario) -->
      <aside class="col-12 col-lg-4">
        <div class="tv-card p-4 position-sticky" style="top: 1.5rem">
          <h2 class="h5 fw-bold mb-3">Riepilogo Economico Split-Fee</h2>
          <div v-if="space" class="mb-3 pb-3 border-bottom">
            <div class="fw-bold">{{ space.title }}</div>
            <div class="small text-secondary">{{ space.address }} • {{ space.district }}</div>
            <div class="small text-primary fw-semibold mt-1">
              Tariffa: €{{ space.dailyRateEur }} / giorno
            </div>
          </div>

          <dl class="row small mb-0 gy-2">
            <dt class="col-7 text-secondary">Canone base ({{ calculatedDurationDays }} gg)</dt>
            <dd class="col-5 text-end fw-semibold">
              €{{ livePreventivo.baseRentEur.toFixed(2) }}
            </dd>

            <dt class="col-7 text-secondary">Commissione servizio Creatore (+10%)</dt>
            <dd class="col-5 text-end fw-semibold">
              + €{{ livePreventivo.creatorFeeEur.toFixed(2) }}
            </dd>

            <dt class="col-7 fs-6 fw-bold border-top pt-2">Totale Creatore</dt>
            <dd class="col-5 fs-6 fw-bold text-primary text-end border-top pt-2">
              €{{ livePreventivo.totalChargedToCreatorEur.toFixed(2) }}
            </dd>

            <dt class="col-7 text-secondary pt-2">Trattenuta piattaforma Proprietario (-5%)</dt>
            <dd class="col-5 text-end text-secondary pt-2">
              - €{{ livePreventivo.landlordFeeEur.toFixed(2) }}
            </dd>

            <dt class="col-7 text-secondary">Netto stimato Proprietario</dt>
            <dd class="col-5 text-end fw-semibold text-success">
              €{{ livePreventivo.netPayoutToLandlordEur.toFixed(2) }}
            </dd>
          </dl>
        </div>
      </aside>
    </div>
  </div>
</template>
