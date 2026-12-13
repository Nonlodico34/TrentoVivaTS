<script setup lang="ts">
import { onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import { useBookingsStore } from "@/stores/bookings.store";

const bookingsStore = useBookingsStore();
const actionMessage = ref<string | null>(null);

onMounted(() => {
  void bookingsStore.fetchCreatorBookings();
});

async function handleCancel(bookingId: string): Promise<void> {
  actionMessage.value = null;
  await bookingsStore.cancelBooking(bookingId, "Annullamento richiesto dal Creatore");
  actionMessage.value = "Prenotazione annullata e calendario aggiornato.";
}
</script>

<template>
  <div data-testid="creator-bookings-page">
    <header class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
      <div>
        <h1 class="h2 fw-bold mb-1">Le Mie Prenotazioni Flash</h1>
        <p class="text-secondary mb-0">
          Monitora contratti simulati, pagamenti, ricevute scaricabili e annullamenti.
        </p>
      </div>
      <RouterLink to="/explore" class="btn btn-primary">
        <i class="bi bi-search me-1" aria-hidden="true" />
        Esplora Locali
      </RouterLink>
    </header>

    <div v-if="actionMessage" class="alert alert-success" role="status">
      {{ actionMessage }}
    </div>

    <div v-if="bookingsStore.errorMessage" class="alert alert-danger" role="alert">
      {{ bookingsStore.errorMessage }}
    </div>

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
            <div class="d-flex flex-wrap align-items-center gap-2 mb-1">
              <span class="badge bg-primary-subtle text-primary">{{ booking.status }}</span>
              <span class="badge bg-light text-dark border">
                Pagamento: {{ booking.payment.status }}
              </span>
              <span class="small text-secondary">
                {{ booking.startDate }} → {{ booking.endDate }} ({{ booking.durationDays }} gg)
              </span>
            </div>
            <h2 class="h5 fw-bold mb-1">
              {{ booking.space?.title || `Locale #${booking.spaceId.slice(-6)}` }}
            </h2>
            <p class="small text-secondary mb-0">
              {{ booking.space?.address }} • Totale Creatore (+10%):
              <strong>€{{ booking.fees.totalChargedToCreatorEur.toFixed(2) }}</strong>
              <span v-if="booking.payment.receiptId">
                • Ricevuta: <code>{{ booking.payment.receiptId }}</code>
              </span>
            </p>
          </div>

          <div class="d-flex flex-wrap gap-2">
            <RouterLink
              v-if="booking.status === 'PENDING_SIGNATURE' || booking.status === 'PENDING_PAYMENT'"
              :to="`/spaces/${booking.spaceId}/book?bookingId=${booking.id}`"
              class="btn btn-sm btn-primary"
            >
              Completa Contratto / Pagamento
            </RouterLink>

            <RouterLink v-if="booking.status === 'CONFIRMED' || booking.status === 'ACTIVE'" :to="`/creator/bookings/${booking.id}/popup`" class="btn btn-sm btn-warning fw-semibold" data-testid="manage-popup-btn">Gestisci Pop-Up Store</RouterLink>
            <button
              type="button"
              class="btn btn-sm btn-outline-secondary"
              @click="bookingsStore.triggerDocumentDownload(booking.id, 'contract', 'pdf')"
            >
              Contratto PDF
            </button>

            <RouterLink v-if="booking.status === 'CONFIRMED' || booking.status === 'ACTIVE'" :to="`/creator/bookings/${booking.id}/popup`" class="btn btn-sm btn-warning fw-semibold" data-testid="manage-popup-btn">Gestisci Pop-Up Store</RouterLink>
            <button
              v-if="booking.payment.status === 'PAID'"
              type="button"
              class="btn btn-sm btn-outline-success"
              @click="bookingsStore.triggerDocumentDownload(booking.id, 'receipt', 'pdf')"
            >
              Ricevuta PDF
            </button>

            <RouterLink v-if="booking.status === 'CONFIRMED' || booking.status === 'ACTIVE'" :to="`/creator/bookings/${booking.id}/popup`" class="btn btn-sm btn-warning fw-semibold" data-testid="manage-popup-btn">Gestisci Pop-Up Store</RouterLink>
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
      </article>
    </div>
  </div>
</template>
