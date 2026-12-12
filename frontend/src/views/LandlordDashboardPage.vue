<script setup lang="ts">
import { computed, onMounted } from "vue";
import { RouterLink } from "vue-router";
import StatusBadge from "@/components/common/StatusBadge.vue";
import { useAuthStore } from "@/stores/auth.store";
import { useLandlordSpacesStore } from "@/stores/landlordSpaces.store";

const authStore = useAuthStore();
const landlordStore = useLandlordSpacesStore();

const recentSpaces = computed(() => landlordStore.spaces.slice(0, 4));
const rejectedSpaces = computed(() =>
  landlordStore.spaces.filter((s) => s.status === "REJECTED")
);

onMounted(async () => {
  await landlordStore.fetchMySpaces();
});
</script>

<template>
  <section class="mx-auto d-flex flex-column gap-4" style="max-width: 1140px" data-testid="landlord-dashboard-page">
    <header class="tv-card p-4 p-md-5 d-flex flex-wrap justify-content-between align-items-center gap-3">
      <div>
        <span class="badge bg-primary-subtle text-primary text-uppercase fw-bold mb-2">
          Area Proprietario
        </span>
        <h1 class="h3 fw-bold mb-1">Bentornato, {{ authStore.user?.fullName }}</h1>
        <p class="text-secondary small mb-0" style="max-width: 640px">
          Monitora lo stato di validazione dei tuoi locali commerciali nel centro di Trento,
          gestisci foto e documentazione tecnica o inserisci un nuovo spazio.
        </p>
      </div>
      <div class="d-flex flex-wrap gap-2">
        <RouterLink
          to="/landlord/spaces/new"
          class="btn btn-primary fw-semibold"
          data-testid="dashboard-add-space-btn"
        >
          <i class="bi bi-plus-lg me-1" aria-hidden="true" /> Inserisci Nuovo Locale
        </RouterLink>
        <RouterLink
          to="/landlord/spaces"
          class="btn btn-outline-secondary fw-semibold"
          data-testid="dashboard-manage-spaces-btn"
        >
          Gestisci Tutti i Locali
        </RouterLink>
      </div>
    </header>

    <div v-if="landlordStore.errorMessage" class="alert alert-danger py-2 px-3 small mb-0" role="alert">
      {{ landlordStore.errorMessage }}
    </div>

    <div class="row g-3">
      <div class="col-12 col-sm-6 col-lg-3">
        <article class="tv-card p-3 p-md-4 h-100 border-start border-4 border-primary">
          <span class="small fw-semibold text-secondary d-block mb-1">Locali Totali</span>
          <strong class="fs-2 fw-bold text-dark">{{ landlordStore.stats.total }}</strong>
        </article>
      </div>
      <div class="col-12 col-sm-6 col-lg-3">
        <article class="tv-card p-3 p-md-4 h-100 border-start border-4 border-success">
          <span class="small fw-semibold text-secondary d-block mb-1">Pubblicati (Attivi)</span>
          <strong class="fs-2 fw-bold text-success">{{ landlordStore.stats.free }}</strong>
        </article>
      </div>
      <div class="col-12 col-sm-6 col-lg-3">
        <article class="tv-card p-3 p-md-4 h-100 border-start border-4 border-warning">
          <span class="small fw-semibold text-secondary d-block mb-1">In Validazione Admin</span>
          <strong class="fs-2 fw-bold text-warning-emphasis">{{ landlordStore.stats.pending }}</strong>
        </article>
      </div>
      <div class="col-12 col-sm-6 col-lg-3">
        <article class="tv-card p-3 p-md-4 h-100 border-start border-4 border-secondary">
          <span class="small fw-semibold text-secondary d-block mb-1">Sospesi / Rifiutati</span>
          <strong class="fs-2 fw-bold text-secondary">
            {{ landlordStore.stats.suspended + landlordStore.stats.rejected }}
          </strong>
        </article>
      </div>
    </div>

    <div
      v-if="rejectedSpaces.length > 0"
      class="tv-card p-4 bg-danger-subtle border border-danger-subtle border-start border-4 border-danger"
      role="status"
    >
      <h2 class="h6 fw-bold text-danger mb-2">
        <i class="bi bi-exclamation-triangle-fill me-1" aria-hidden="true" />
        Locali che richiedono integrazioni ({{ rejectedSpaces.length }})
      </h2>
      <ul class="small text-danger-emphasis mb-0 ps-3 d-flex flex-column gap-1">
        <li v-for="space in rejectedSpaces" :key="space.id">
          <strong>{{ space.title }}:</strong>
          <span>{{ space.rejectionReason || "Verifica i documenti tecnici e ripresenta l'annuncio." }}</span>
          <RouterLink :to="`/landlord/spaces/${space.id}/edit`" class="fw-bold text-primary ms-2 text-decoration-none">
            Modifica e reinvia →
          </RouterLink>
        </li>
      </ul>
    </div>

    <section class="tv-card p-4">
      <div class="d-flex justify-content-between align-items-center mb-3 pb-2 border-bottom">
        <h2 class="h5 fw-bold mb-0">I tuoi locali recenti</h2>
        <RouterLink to="/landlord/spaces" class="small fw-semibold text-primary text-decoration-none">
          Vedi elenco completo →
        </RouterLink>
      </div>

      <div v-if="landlordStore.loading" class="text-center py-4 text-secondary">
        <div class="spinner-border spinner-border-sm text-primary me-2" role="status" />
        Caricamento locali in corso...
      </div>

      <div v-else-if="recentSpaces.length === 0" class="text-center py-5 text-secondary">
        <p class="mb-3">Non hai ancora inserito alcun locale commerciale.</p>
        <RouterLink to="/landlord/spaces/new" class="btn btn-primary fw-semibold">
          Inserisci il tuo primo locale
        </RouterLink>
      </div>

      <div v-else class="row g-3">
        <div v-for="space in recentSpaces" :key="space.id" class="col-12 col-md-6 col-lg-3">
          <article class="border rounded-4 p-3 h-100 d-flex flex-column gap-2 bg-light-subtle">
            <div class="d-flex justify-content-between align-items-center gap-2">
              <span class="badge bg-secondary-subtle text-dark text-truncate" style="max-width: 130px">
                {{ space.category }}
              </span>
              <StatusBadge :status="space.status" size="sm" />
            </div>
            <h3 class="h6 fw-bold mb-0 text-dark">{{ space.title }}</h3>
            <p class="small text-secondary mb-0">{{ space.address }} • {{ space.areaSqm }} mq</p>
            <p class="fw-bold text-primary mb-0">€ {{ space.dailyRateEur }} / giorno</p>
            <div class="mt-auto pt-2 border-top d-flex justify-content-between align-items-center small text-secondary">
              <span>{{ space.media.length }} allegati</span>
              <RouterLink
                :to="`/landlord/spaces/${space.id}/edit`"
                class="fw-semibold text-primary text-decoration-none"
              >
                Gestisci
              </RouterLink>
            </div>
          </article>
        </div>
      </div>
    </section>
  </section>
</template>
