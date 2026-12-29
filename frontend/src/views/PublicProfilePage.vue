<script setup lang="ts">
import { getUserRoleLabel } from "@/utils/statusLabels";
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";
import StarRating from "@/components/common/StarRating.vue";
import UserAvatar from "@/components/common/UserAvatar.vue";
import { HttpClientError, httpClient } from "@/services/httpClient";
import type { PublicUserProfile, ReviewItem } from "@/types/api.types";
import { formatDate } from "@/utils/dateFormatter";

const route = useRoute();
const profile = ref<PublicUserProfile | null>(null);
const reviews = ref<ReviewItem[]>([]);
const loading = ref<boolean>(true);
const errorMessage = ref<string | null>(null);
const activeRoleTab = ref<"LANDLORD" | "CREATOR">("LANDLORD");

const landlordReviews = computed<ReviewItem[]>(() =>
  reviews.value.filter((r) => r.direction === "CREATOR_TO_SPACE")
);
const creatorReviews = computed<ReviewItem[]>(() =>
  reviews.value.filter((r) => r.direction === "LANDLORD_TO_CREATOR")
);

const landlordStats = computed(() => {
  const count = landlordReviews.value.length;
  const avg = count > 0 ? landlordReviews.value.reduce((s, r) => s + r.rating, 0) / count : 0;
  return { count, avg: Number(avg.toFixed(2)) };
});

const creatorStats = computed(() => {
  const count = creatorReviews.value.length;
  const avg = count > 0 ? creatorReviews.value.reduce((s, r) => s + r.rating, 0) / count : 0;
  return { count, avg: Number(avg.toFixed(2)) };
});

const showRoleTabs = computed<boolean>(() => {
  const hasLandlord = profile.value?.roles.includes("LANDLORD") || landlordReviews.value.length > 0;
  const hasCreator = profile.value?.roles.includes("CREATOR") || creatorReviews.value.length > 0;
  return Boolean(hasLandlord && hasCreator);
});

const visibleReviews = computed<ReviewItem[]>(() =>
  activeRoleTab.value === "LANDLORD" ? landlordReviews.value : creatorReviews.value
);

const activeStats = computed(() =>
  activeRoleTab.value === "LANDLORD" ? landlordStats.value : creatorStats.value
);

function syncInitialTab(): void {
  if (landlordReviews.value.length > 0) {
    activeRoleTab.value = "LANDLORD";
  } else if (creatorReviews.value.length > 0) {
    activeRoleTab.value = "CREATOR";
  } else if (profile.value?.roles.includes("LANDLORD")) {
    activeRoleTab.value = "LANDLORD";
  } else {
    activeRoleTab.value = "CREATOR";
  }
}

async function loadPublicProfile(): Promise<void> {
  const userId = String(route.params.id ?? "");
  loading.value = true;
  errorMessage.value = null;
  try {
    const [profData, revData] = await Promise.all([
      httpClient.get<PublicUserProfile>(`/api/v1/users/${userId}/public`, { token: null }),
      httpClient.get<{ data: ReviewItem[] }>(`/api/v1/users/${userId}/reviews`, { token: null })
    ]);
    profile.value = profData;
    reviews.value = revData.data;
    syncInitialTab();
  } catch (err) {
    profile.value = null;
    reviews.value = [];
    errorMessage.value =
      err instanceof HttpClientError ? err.message : "Profilo pubblico non disponibile.";
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  void loadPublicProfile();
});

watch(
  () => route.params.id,
  () => {
    void loadPublicProfile();
  }
);
</script>

<template>
  <div class="mx-auto" style="max-width: 780px" data-testid="public-profile-page">
    <nav aria-label="Breadcrumb" class="mb-3">
      <RouterLink to="/" class="small text-primary fw-semibold text-decoration-none">
        <i class="bi bi-arrow-left me-1" aria-hidden="true" /> Torna alla mappa di Trento
      </RouterLink>
    </nav>

    <div v-if="loading" class="tv-card p-5 text-center text-secondary">
      <div class="spinner-border text-primary mb-2" role="status" />
      <div>Caricamento profilo pubblico...</div>
    </div>

    <div v-else-if="errorMessage" class="tv-card p-4 border border-danger-subtle text-center text-danger" role="alert">
      {{ errorMessage }}
    </div>

    <article v-else-if="profile" class="tv-card p-4 p-md-5">
      <header class="d-flex flex-wrap justify-content-between align-items-start gap-3 pb-4 border-bottom">
        <div class="d-flex align-items-center gap-3 min-w-0">
          <UserAvatar
            :src="profile.avatarUrl"
            :name="profile.displayName"
            :size="68"
            data-testid="public-profile-avatar"
          />
          <div class="min-w-0">
            <div class="d-flex flex-wrap gap-2 mb-2">
              <span
                v-for="r in profile.roles"
                :key="r"
                class="tv-meta-tag tv-meta-tag--primary"
              >
                {{ getUserRoleLabel(r) }}
              </span>
            </div>
            <h1 class="h3 fw-bold mb-1 text-break">{{ profile.displayName }}</h1>
            <p class="small text-secondary mb-0">
              Membro Trento Viva dal {{ formatDate(profile.memberSince) }}
            </p>
          </div>
        </div>

        <div class="bg-light border rounded-3 px-3 py-2 text-end">
          <div class="small text-secondary">
            {{ activeRoleTab === "LANDLORD" ? "Come Proprietario" : "Come Creatore" }}
          </div>
          <div class="fw-bold text-primary fs-5">
            {{ activeStats.count > 0 ? `${activeStats.avg.toFixed(1)} / 5` : "Nuovo" }}
          </div>
          <StarRating :rating="activeStats.avg" :count="activeStats.count" />
        </div>
      </header>

      <div class="my-4">
        <p v-if="profile.bio" class="text-secondary lh-lg mb-0">{{ profile.bio }}</p>
        <p v-else class="text-secondary small mb-0">Nessuna descrizione pubblica inserita.</p>
      </div>

      <section class="my-4 pt-3 border-top" data-testid="public-profile-reviews">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <h2 class="h6 fw-bold mb-0">
            Recensioni ricevute ({{ visibleReviews.length }})
          </h2>

          <div v-if="showRoleTabs" class="btn-group btn-group-sm" role="tablist" aria-label="Ruolo recensioni">
            <button
              type="button"
              role="tab"
              class="btn"
              :class="activeRoleTab === 'LANDLORD' ? 'btn-primary' : 'btn-outline-primary'"
              :aria-selected="activeRoleTab === 'LANDLORD'"
              @click="activeRoleTab = 'LANDLORD'"
            >
              Come Proprietario ({{ landlordStats.count }})
            </button>
            <button
              type="button"
              role="tab"
              class="btn"
              :class="activeRoleTab === 'CREATOR' ? 'btn-primary' : 'btn-outline-primary'"
              :aria-selected="activeRoleTab === 'CREATOR'"
              @click="activeRoleTab = 'CREATOR'"
            >
              Come Creatore ({{ creatorStats.count }})
            </button>
          </div>
        </div>

        <p v-if="visibleReviews.length === 0" class="small text-secondary mb-0">
          Nessuna recensione ancora pubblicata per il ruolo
          {{ activeRoleTab === "LANDLORD" ? "di Proprietario" : "di Creatore" }}.
        </p>

        <div v-else class="d-flex flex-column gap-3">
          <div v-for="rev in visibleReviews" :key="rev.id" class="bg-light rounded-3 p-3 border">
            <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
              <div class="d-flex align-items-center gap-2">
                <UserAvatar :name="rev.authorName || 'Utente Trento Viva'" :size="34" />
                <div>
                  <strong class="small text-dark d-block">{{ rev.authorName || "Utente Trento Viva" }}</strong>
                  <span class="text-muted" style="font-size: 0.75rem">{{ formatDate(rev.createdAt) }}</span>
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

            <p v-if="rev.comment" class="small text-dark mb-2">{{ rev.comment }}</p>
            <p v-else class="small text-secondary fst-italic mb-2">Nessun commento aggiuntivo.</p>

            <div v-if="rev.landlordReply" class="p-2 px-3 rounded-3 bg-white border-start border-3 border-primary small mb-2">
              <div class="fw-semibold text-primary mb-1">
                Risposta del Proprietario • {{ formatDate(rev.landlordReply.repliedAt) }}
              </div>
              <p class="mb-0 text-dark">{{ rev.landlordReply.comment }}</p>
            </div>

            <div v-if="rev.spaceTitle && rev.spaceId" class="small">
              <RouterLink :to="`/spaces/${rev.spaceId}`" class="text-decoration-none text-primary fw-medium">
                <i class="bi bi-shop me-1" aria-hidden="true" />
                {{ rev.spaceTitle }}
              </RouterLink>
            </div>
          </div>
        </div>
      </section>

      <p class="pt-3 border-top small text-secondary mb-0">
        <i class="bi bi-shield-lock me-1 text-primary" aria-hidden="true" />
        Scheda pubblica minimale (Privacy by Design): email, telefono e dati fiscali non
        sono mai esposti pubblicamente.
      </p>
    </article>
  </div>
</template>
