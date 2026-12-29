<script setup lang="ts">
import { getBookingStatusMeta } from "@/utils/statusLabels";
import { formatDateRange } from "@/utils/dateFormatter";
import { computed, onMounted, ref, watch } from "vue";
import BookingReviewPanel from "@/components/reviews/BookingReviewPanel.vue";
import { HttpClientError, httpClient } from "@/services/httpClient";
import { useBookingsStore } from "@/stores/bookings.store";
import { useToastStore } from "@/stores/toast.store";

const bookingsStore = useBookingsStore();
const toastStore = useToastStore();
const downloadError = ref<string | null>(null);

watch(downloadError, (msg) => {
  if (!msg) return;
  toastStore.error(msg);
  downloadError.value = null;
});

onMounted(() => {
  void bookingsStore.fetchLandlordBookings();
});

const confirmedNetTotalEur = computed(() =>
  bookingsStore.landlordBookings
    .filter((b) => b.status === "CONFIRMED" || b.status === "ACTIVE" || b.status === "COMPLETED")
    .reduce((acc, b) => acc + b.fees.netPayoutToLandlordEur, 0)
);

async function handleDownloadTaxReceipt730(bookingId: string): Promise<void> {
  downloadError.value = null;
  try {
    const blob = await httpClient.downloadBlob(`/api/v1/bookings/${bookingId}/tax-receipt.pdf`);
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `Ricevuta-Fiscale-730-${bookingId.slice(-6).toUpperCase()}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  } catch (err) {
    downloadError.value =
      err instanceof HttpClientError ? err.message : "Errore nel download della ricevuta fiscale 730.";
  }
}

async function handleDownloadHandoverReport(bookingId: string): Promise<void> {
  downloadError.value = null;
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
    downloadError.value =
      err instanceof HttpClientError ? err.message : "Errore nel download del verbale di consegna.";
  }
}
</script>

<template>
  <div data-testid="landlord-bookings-page">
    <header class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
      <div>
        <h1 class="h2 fw-bold mb-1">Prenotazioni & Incassi Netti Locali</h1>
        <p class="text-secondary mb-0">
          Dettaglio affitti flash ricevuti, trattenuta piattaforma (-5%), ricevute fiscali 730 e recensioni.
        </p>
      </div>
      <div class="bg-success-subtle border border-success-subtle rounded-3 px-4 py-2 text-end">
        <div class="small text-success-emphasis">Incasso netto confermato</div>
        <div class="fs-4 fw-bold text-success">€{{ confirmedNetTotalEur.toFixed(2) }}</div>
      </div>
    </header>

    <div v-if="bookingsStore.loading" class="tv-card p-5 text-center text-secondary">
      <div class="spinner-border text-primary mb-2" role="status" />
      <div>Caricamento prenotazioni ricevute...</div>
    </div>

    <div v-else-if="bookingsStore.landlordBookings.length === 0" class="tv-card p-5 text-center">
      <h2 class="h5 fw-bold">Nessuna prenotazione ricevuta sui tuoi locali</h2>
      <p class="text-secondary mb-0">
        Quando un Creatore avvierà un affitto flash su uno dei tuoi locali validati, lo troverai qui con il relativo contratto.
      </p>
    </div>

    <div v-else class="d-flex flex-column gap-3">
      <article
        v-for="booking in bookingsStore.landlordBookings"
        :key="booking.id"
        class="tv-card p-4"
        data-testid="landlord-booking-card"
      >
        <div class="d-flex flex-wrap justify-content-between align-items-start gap-3">
          <div>
            <div class="d-flex flex-wrap align-items-center gap-2 mb-1">
              <span class="tv-meta-tag" :class="getBookingStatusMeta(booking.status).tagClass"><span class="rounded-circle d-inline-block" style="width: 6px; height: 6px; background-color: currentColor" aria-hidden="true" />{{ getBookingStatusMeta(booking.status).label }}</span>
              <span class="small text-secondary">
                {{ formatDateRange(booking.startDate, booking.endDate) }} ({{ booking.durationDays }} gg)
              </span>
            </div>
            <h2 class="h5 fw-bold mb-1">
              {{ booking.space?.title || `Locale #${booking.spaceId.slice(-6)}` }}
            </h2>
            <p class="small text-secondary mb-0">
              Canone lordo: €{{ booking.fees.baseRentEur.toFixed(2) }} • Commissione piattaforma (-5%):
              -€{{ booking.fees.landlordFeeEur.toFixed(2) }} •
              <strong class="text-success">
                Netto Proprietario: €{{ booking.fees.netPayoutToLandlordEur.toFixed(2) }}
              </strong>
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
            <button
              type="button"
              class="btn btn-sm btn-outline-secondary"
              @click="bookingsStore.triggerDocumentDownload(booking.id, 'contract', 'pdf')"
            >
              Scarica Contratto PDF
            </button>

            <button
              type="button"
              class="btn btn-sm btn-outline-primary"
              data-testid="download-handover-report-btn"
              @click="handleDownloadHandoverReport(booking.id)"
            >
              <i class="bi bi-clipboard-check me-1" /> Verbale Check-in/out (PDF)
            </button>

            <button
              v-if="booking.payment.status === 'PAID'"
              type="button"
              class="btn btn-sm btn-outline-success fw-semibold"
              data-testid="download-tax-receipt-730-btn"
              @click="handleDownloadTaxReceipt730(booking.id)"
            >
              <i class="bi bi-file-earmark-pdf me-1" /> Ricevuta Fiscale 730 (PDF)
            </button>
          </div>
        </div>

        <BookingReviewPanel :booking="booking" counterparty-label="il Creatore" />
      </article>
    </div>
  </div>
</template>
