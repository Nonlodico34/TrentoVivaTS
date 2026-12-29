<script setup lang="ts">
import { onMounted, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import PaymentHistoryTimeline from "@/components/payments/PaymentHistoryTimeline.vue";
import BookingReviewPanel from "@/components/reviews/BookingReviewPanel.vue";
import { httpClient, HttpClientError } from "@/services/httpClient";
import { useBookingsStore } from "@/stores/bookings.store";
import { useToastStore } from "@/stores/toast.store";
import { formatDateRange } from "@/utils/dateFormatter";
import {
  formatCurrencyEur,
  getBookingStatusMeta,
  getPaymentStatusMeta
} from "@/utils/statusLabels";

const bookingsStore = useBookingsStore();
const toastStore = useToastStore();
const actionMessage = ref<string | null>(null);

watch(actionMessage, (msg) => {
  if (!msg) return;
  toastStore.success(msg);
  actionMessage.value = null;
});
const expandedHistory = ref<Record<string, boolean>>({});
const loadingHistory = ref<Record<string, boolean>>({});

onMounted(() => {
  void bookingsStore.fetchCreatorBookings();
});

async function handleCancel(bookingId: string): Promise<void> {
  actionMessage.value = null;
  await bookingsStore.cancelBooking(bookingId, "Annullamento richiesto dal Creatore");
  actionMessage.value = "Prenotazione annullata e calendario aggiornato.";
}

async function handleDownloadHandoverReport(bookingId: string): Promise<void> {
  try {
    const blob = await httpClient.downloadBlob(`/api/v1/bookings/${bookingId}/handover-report.pdf`);
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Verbale-Consegna-${bookingId.slice(-6).toUpperCase()}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  } catch (err) {
    toastStore.error(
      err instanceof HttpClientError ? err.message : "Errore nel download del verbale di consegna."
    );
  }
}

async function toggleHistory(bookingId: string): Promise<void> {
  const isOpen = Boolean(expandedHistory.value[bookingId]);
  expandedHistory.value = {
    ...expandedHistory.value,
    [bookingId]: !isOpen
  };

  if (!isOpen) {
    loadingHistory.value = {
      ...loadingHistory.value,
      [bookingId]: true
    };
    try {
      await bookingsStore.fetchBookingTransactions(bookingId);
    } finally {
      loadingHistory.value = {
        ...loadingHistory.value,
        [bookingId]: false
      };
    }
  }
}
</script>

<template>
  <div data-testid="creator-bookings-page">
    <header class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
      <div>
        <div class="tv-eyebrow mb-1">Area Creatore</div>
        <h1 class="h2 fw-bold mb-1">Le Mie Prenotazioni Flash</h1>
        <p class="text-secondary mb-0">
          Monitora contratti simulati, pagamenti, storico transazioni, ricevute scaricabili, pop-up store e recensioni.
        </p>
      </div>
      <RouterLink to="/explore" class="btn btn-primary">
        <i class="bi bi-search me-1" aria-hidden="true" />
        Esplora Locali
      </RouterLink>
    </header>

    <div v-if="bookingsStore.loading" class="tv-card p-5 text-center text-secondary">
      <div class="spinner-border text-primary mb-2" role="status" />
      <div>Caricamento prenotazioni in corso...</div>
    </div>

    <div v-else-if="bookingsStore.creatorBookings.length === 0" class="tv-card p-5 text-center">
      <h2 class="h5 fw-bold">Nessuna prenotazione flash registrata</h2>
      <p class="text-secondary">
        Scegli un locale commerciale approvato a Trento e avvia una prenotazione temporanea da 1 a 30 giorni.
      </p>
      <RouterLink to="/explore" class="btn btn-primary">Scegli un locale</RouterLink>
    </div>

    <div v-else class="d-flex flex-column gap-3">
      <article
        v-for="booking in bookingsStore.creatorBookings"
        :key="booking.id"
        class="tv-card p-4"
        data-testid="creator-booking-card"
      >
        <div class="d-flex flex-wrap justify-content-between align-items-start gap-3">
          <div>
            <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
              <span class="tv-meta-tag" :class="getBookingStatusMeta(booking.status).tagClass">
                <i class="bi" :class="getBookingStatusMeta(booking.status).icon" aria-hidden="true" />
                {{ getBookingStatusMeta(booking.status).label }}
              </span>
              <span class="tv-meta-tag" :class="getPaymentStatusMeta(booking.payment.status).tagClass">
                <i class="bi" :class="getPaymentStatusMeta(booking.payment.status).icon" aria-hidden="true" />
                Pagamento: {{ getPaymentStatusMeta(booking.payment.status).label }}
              </span>
              <span class="small text-secondary">
                <i class="bi bi-calendar3 me-1" aria-hidden="true" />
                {{ formatDateRange(booking.startDate, booking.endDate) }} ({{ booking.durationDays }} gg)
              </span>
            </div>
            <h2 class="h5 fw-bold mb-1">
              {{ booking.space?.title || `Locale #${booking.spaceId.slice(-6)}` }}
            </h2>
            <p class="small text-secondary mb-0 d-flex flex-wrap align-items-center gap-2">
              <span v-if="booking.space?.address">{{ booking.space.address }} •</span>
              <span>
                Totale Creatore (+10%):
                <strong class="text-dark">{{ formatCurrencyEur(booking.fees.totalChargedToCreatorEur) }}</strong>
              </span>
              <span v-if="booking.payment.receiptId" class="d-inline-flex align-items-center gap-1">
                • Ricevuta: <code class="receipt-inline">{{ booking.payment.receiptId }}</code>
              </span>
            </p>
            <div
              v-if="booking.annualThresholdWarning"
              class="alert alert-warning py-2 px-3 small mb-0 mt-2"
              role="alert"
              data-testid="annual-threshold-warning"
            >
              <i class="bi bi-exclamation-triangle-fill me-1" aria-hidden="true" />
              {{ booking.annualThresholdWarning.message }}
            </div>
          </div>

          <div class="d-flex flex-wrap gap-2">
            <RouterLink
              v-if="booking.status === 'PENDING_SIGNATURE' || booking.status === 'PENDING_PAYMENT'"
              :to="`/spaces/${booking.spaceId}/book?bookingId=${booking.id}`"
              class="btn btn-sm btn-primary fw-semibold"
            >
              Completa Contratto / Pagamento
            </RouterLink>

            <RouterLink
              v-if="booking.status === 'CONFIRMED' || booking.status === 'ACTIVE'"
              :to="`/creator/bookings/${booking.id}/popup`"
              class="btn btn-sm btn-warning fw-semibold"
              data-testid="manage-popup-btn"
            >
              Gestisci Pop-Up Store
            </RouterLink>

            <button
              type="button"
              class="btn btn-sm btn-outline-secondary"
              @click="toggleHistory(booking.id)"
            >
              <i class="bi bi-clock-history me-1" aria-hidden="true" />
              {{ expandedHistory[booking.id] ? "Nascondi pagamenti" : "Storico pagamenti" }}
            </button>

            <button
              type="button"
              class="btn btn-sm btn-outline-secondary"
              @click="bookingsStore.triggerDocumentDownload(booking.id, 'contract', 'pdf')"
            >
              <i class="bi bi-file-earmark-pdf me-1" aria-hidden="true" />
              Contratto PDF
            </button>

            <button
              type="button"
              class="btn btn-sm btn-outline-primary"
              data-testid="download-handover-report-btn"
              @click="handleDownloadHandoverReport(booking.id)"
            >
              <i class="bi bi-clipboard-check me-1" aria-hidden="true" />
              Verbale Check-in/out
            </button>

            <button
              v-if="booking.payment.status === 'PAID'"
              type="button"
              class="btn btn-sm btn-outline-success"
              @click="bookingsStore.triggerDocumentDownload(booking.id, 'receipt', 'pdf')"
            >
              <i class="bi bi-receipt me-1" aria-hidden="true" />
              Ricevuta PDF
            </button>

            <button
              v-if="
                booking.status === 'PENDING_SIGNATURE' ||
                booking.status === 'PENDING_PAYMENT' ||
                booking.status === 'CONFIRMED'
              "
              type="button"
              class="btn btn-sm btn-outline-danger"
              data-testid="cancel-booking-btn"
              @click="handleCancel(booking.id)"
            >
              Annulla
            </button>
          </div>
        </div>

        <div v-if="expandedHistory[booking.id]" class="mt-3 pt-3 border-top">
          <div class="small fw-semibold text-secondary mb-2">
            Storico tentativi di pagamento
          </div>
          <PaymentHistoryTimeline
            :transactions="bookingsStore.transactionsByBooking[booking.id] || []"
            :loading="Boolean(loadingHistory[booking.id])"
            compact
          />
        </div>

        <BookingReviewPanel :booking="booking" counterparty-label="il Locale / Proprietario" />
      </article>
    </div>
  </div>
</template>

<style scoped lang="scss">
.receipt-inline {
  padding: 1px 6px;
  border-radius: 5px;
  background-color: #eef2f2;
  color: #2C4E4E;
  font-size: 0.78rem;
}
</style>
