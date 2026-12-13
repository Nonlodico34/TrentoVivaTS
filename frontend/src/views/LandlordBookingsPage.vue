<script setup lang="ts">
import { computed, onMounted } from "vue";
import { useBookingsStore } from "@/stores/bookings.store";

const bookingsStore = useBookingsStore();

onMounted(() => {
  void bookingsStore.fetchLandlordBookings();
});

const confirmedNetTotalEur = computed(() =>
  bookingsStore.landlordBookings
    .filter((b) => b.status === "CONFIRMED" || b.status === "ACTIVE" || b.status === "COMPLETED")
    .reduce((acc, b) => acc + b.fees.netPayoutToLandlordEur, 0)
);
</script>

<template>
  <div data-testid="landlord-bookings-page">
    <header class="d-flex flex-wrap justify-content-between align-items-center gap-3 mb-4">
      <div>
        <h1 class="h2 fw-bold mb-1">Prenotazioni & Incassi Netti Locali</h1>
        <p class="text-secondary mb-0">
          Dettaglio affitti flash ricevuti, trattenuta piattaforma (-5%) e contratti accettati.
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
              <span class="badge bg-primary-subtle text-primary">{{ booking.status }}</span>
              <span class="small text-secondary">
                {{ booking.startDate }} → {{ booking.endDate }} ({{ booking.durationDays }} gg)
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
          </div>

          <div class="d-flex gap-2">
            <button
              type="button"
              class="btn btn-sm btn-outline-secondary"
              @click="bookingsStore.triggerDocumentDownload(booking.id, 'contract', 'pdf')"
            >
              Scarica Contratto PDF
            </button>
          </div>
        </div>
      </article>
    </div>
  </div>
</template>
