<script setup lang="ts">
import { computed, onMounted } from "vue";
import { RouterLink } from "vue-router";
import { useAuthStore } from "@/stores/auth.store";
import { useLandlordSpacesStore } from "@/stores/landlordSpaces.store";
import type { SpaceStatus } from "@/types/api.types";

const authStore = useAuthStore();
const landlordStore = useLandlordSpacesStore();

const statusLabels: Record<SpaceStatus, string> = {
  PENDING_VALIDATION: "In validazione",
  FREE: "Pubblicato",
  OCCUPIED: "Occupato",
  SUSPENDED: "Sospeso",
  REJECTED: "Rifiutato"
};

const recentSpaces = computed(() => landlordStore.spaces.slice(0, 4));
const rejectedSpaces = computed(() =>
  landlordStore.spaces.filter((s) => s.status === "REJECTED")
);

onMounted(async () => {
  await landlordStore.fetchMySpaces();
});
</script>

<template>
  <section class="landlord-dashboard" data-testid="landlord-dashboard-page">
    <header class="dashboard-hero card">
      <div>
        <span class="eyebrow">Area Proprietario</span>
        <h1>Bentornato, {{ authStore.user?.fullName }}</h1>
        <p class="subtitle">
          Monitora lo stato di validazione dei tuoi locali commerciali nel centro di Trento,
          gestisci foto e documentazione tecnica o inserisci un nuovo spazio.
        </p>
      </div>
      <div class="hero-actions">
        <RouterLink
          to="/landlord/spaces/new"
          class="btn-primary"
          data-testid="dashboard-add-space-btn"
        >
          + Inserisci Nuovo Locale
        </RouterLink>
        <RouterLink
          to="/landlord/spaces"
          class="btn-secondary"
          data-testid="dashboard-manage-spaces-btn"
        >
          Gestisci Tutti i Locali
        </RouterLink>
      </div>
    </header>

    <div v-if="landlordStore.errorMessage" class="alert-error" role="alert">
      {{ landlordStore.errorMessage }}
    </div>

    <div class="kpi-grid">
      <article class="kpi-card card">
        <span class="kpi-label">Locali Totali</span>
        <strong class="kpi-value">{{ landlordStore.stats.total }}</strong>
      </article>
      <article class="kpi-card card kpi-card--success">
        <span class="kpi-label">Pubblicati (Attivi)</span>
        <strong class="kpi-value">{{ landlordStore.stats.free }}</strong>
      </article>
      <article class="kpi-card card kpi-card--warn">
        <span class="kpi-label">In Validazione Admin</span>
        <strong class="kpi-value">{{ landlordStore.stats.pending }}</strong>
      </article>
      <article class="kpi-card card kpi-card--muted">
        <span class="kpi-label">Sospesi / Rifiutati</span>
        <strong class="kpi-value">
          {{ landlordStore.stats.suspended + landlordStore.stats.rejected }}
        </strong>
      </article>
    </div>

    <div v-if="rejectedSpaces.length > 0" class="rejection-banner card" role="status">
      <h2>Locali che richiedono integrazioni ({{ rejectedSpaces.length }})</h2>
      <ul>
        <li v-for="space in rejectedSpaces" :key="space.id">
          <strong>{{ space.title }}:</strong>
          <span>{{ space.rejectionReason || "Verifica i documenti tecnici e ripresenta l'annuncio." }}</span>
          <RouterLink :to="`/landlord/spaces/${space.id}/edit`">Modifica e reinvia →</RouterLink>
        </li>
      </ul>
    </div>

    <section class="recent-section card">
      <div class="section-header">
        <h2>I tuoi locali recenti</h2>
        <RouterLink to="/landlord/spaces">Vedi elenco completo →</RouterLink>
      </div>

      <div v-if="landlordStore.loading" class="empty-state">
        Caricamento locali in corso...
      </div>

      <div v-else-if="recentSpaces.length === 0" class="empty-state">
        <p>Non hai ancora inserito alcun locale commerciale.</p>
        <RouterLink to="/landlord/spaces/new" class="btn-primary">
          Inserisci il tuo primo locale
        </RouterLink>
      </div>

      <div v-else class="spaces-summary-grid">
        <article v-for="space in recentSpaces" :key="space.id" class="space-mini-card">
          <div class="mini-header">
            <span class="category-tag">{{ space.category }}</span>
            <span class="status-tag" :class="`status-tag--${space.status.toLowerCase()}`">
              {{ statusLabels[space.status] }}
            </span>
          </div>
          <h3>{{ space.title }}</h3>
          <p class="meta">{{ space.address }} · {{ space.areaSqm }} mq</p>
          <p class="price">€ {{ space.dailyRateEur }} / giorno</p>
          <div class="mini-footer">
            <span>{{ space.media.length }} allegati</span>
            <RouterLink :to="`/landlord/spaces/${space.id}/edit`">Gestisci</RouterLink>
          </div>
        </article>
      </div>
    </section>
  </section>
</template>

<style scoped lang="scss">
.landlord-dashboard {
  max-width: 1120px;
  margin: 0 auto;
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
}

.dashboard-hero {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1.5rem;
  flex-wrap: wrap;
}

.eyebrow {
  display: inline-block;
  font-size: 0.78rem;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #0f766e;
  margin-bottom: 0.25rem;
}

h1 {
  margin: 0 0 0.4rem;
  font-size: 1.65rem;
  color: #1b4965;
}

.subtitle {
  margin: 0;
  color: #5c6773;
  max-width: 620px;
}

.hero-actions {
  display: flex;
  gap: 0.75rem;
  flex-wrap: wrap;
}

.btn-primary {
  background: #1b4965;
  color: #ffffff;
  text-decoration: none;
  padding: 0.65rem 1.1rem;
  border-radius: 10px;
  font-weight: 600;
}

.btn-secondary {
  background: #f1f5f9;
  color: #1e293b;
  border: 1px solid #cbd5e1;
  text-decoration: none;
  padding: 0.65rem 1.1rem;
  border-radius: 10px;
  font-weight: 600;
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 1rem;
}

.kpi-card {
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  border-left: 4px solid #1b4965;

  &--success {
    border-left-color: #2a9d8f;
  }

  &--warn {
    border-left-color: #d97706;
  }

  &--muted {
    border-left-color: #64748b;
  }
}

.kpi-label {
  font-size: 0.85rem;
  color: #5c6773;
  font-weight: 600;
}

.kpi-value {
  font-size: 1.85rem;
  color: #1d242b;
}

.rejection-banner {
  border-left: 4px solid #d62828;
  background: #fef2f2;

  h2 {
    margin: 0 0 0.5rem;
    font-size: 1.05rem;
    color: #991b1b;
  }

  ul {
    margin: 0;
    padding-left: 1.2rem;
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
  }

  a {
    margin-left: 0.5rem;
    font-weight: 600;
    color: #1b4965;
  }
}

.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 1rem;

  h2 {
    margin: 0;
    font-size: 1.2rem;
    color: #1b4965;
  }

  a {
    color: #1b4965;
    font-weight: 600;
    text-decoration: none;
  }
}

.spaces-summary-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: 1rem;
}

.space-mini-card {
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 1rem;
  display: flex;
  flex-direction: column;
  gap: 0.45rem;

  h3 {
    margin: 0.25rem 0 0;
    font-size: 1.05rem;
    color: #1d242b;
  }
}

.mini-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
}

.category-tag {
  font-size: 0.72rem;
  font-weight: 700;
  color: #475569;
  background: #f1f5f9;
  padding: 2px 8px;
  border-radius: 6px;
}

.status-tag {
  font-size: 0.74rem;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;

  &--free {
    background: #dcfce7;
    color: #166534;
  }

  &--pending_validation {
    background: #fef3c7;
    color: #92400e;
  }

  &--suspended {
    background: #e2e8f0;
    color: #334155;
  }

  &--rejected {
    background: #fee2e2;
    color: #991b1b;
  }

  &--occupied {
    background: #dbeafe;
    color: #1e40af;
  }
}

.meta {
  margin: 0;
  font-size: 0.86rem;
  color: #5c6773;
}

.price {
  margin: 0;
  font-weight: 700;
  color: #1b4965;
}

.mini-footer {
  margin-top: auto;
  padding-top: 0.5rem;
  border-top: 1px solid #f1f5f9;
  display: flex;
  justify-content: space-between;
  font-size: 0.84rem;
  color: #64748b;

  a {
    font-weight: 600;
    color: #0f766e;
    text-decoration: none;
  }
}

.alert-error {
  background: #fef2f2;
  color: #991b1b;
  border: 1px solid #fecaca;
  padding: 0.75rem 1rem;
  border-radius: 8px;
}

.empty-state {
  text-align: center;
  padding: 2rem 1rem;
  color: #5c6773;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.75rem;
}
</style>
