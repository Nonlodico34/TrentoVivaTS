<script setup lang="ts">
import { formatDate } from "@/utils/dateFormatter";
import { onMounted, ref, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";
import StarRating from "@/components/common/StarRating.vue";
import UserAvatar from "@/components/common/UserAvatar.vue";
import { HttpClientError, httpClient } from "@/services/httpClient";
import type { PublicUserProfile, ReviewItem } from "@/types/api.types";

const route = useRoute();
const profile = ref<PublicUserProfile | null>(null);
const reviews = ref<ReviewItem[]>([]);
const loading = ref<boolean>(true);
const errorMessage = ref<string | null>(null);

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
  <div class="mx-auto" style="max-width: 740px" data-testid="public-profile-page">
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
                {{ r }}
              </span>
            </div>
            <h1 class="h3 fw-bold mb-1 text-break">{{ profile.displayName }}</h1>
            <p class="small text-secondary mb-0">
              Membro Trento Viva dal {{ formatDate(profile.memberSince) }}
            </p>
          </div>
        </div>

        <div class="bg-light border rounded-3 px-3 py-2 text-end">
          <div class="fw-bold text-primary fs-5">
            {{ profile.reviewsCount > 0 ? `${profile.averageRating.toFixed(1)} / 5` : "N.D." }}
          </div>
          <StarRating :rating="profile.averageRating" :count="profile.reviewsCount" />
        </div>
      </header>

      <div class="my-4">
        <p v-if="profile.bio" class="text-secondary lh-lg mb-0">{{ profile.bio }}</p>
        <p v-else class="text-secondary small mb-0">Nessuna descrizione pubblica inserita.</p>
      </div>

      <section class="my-4 pt-3 border-top" data-testid="public-profile-reviews">
        <h2 class="h6 fw-bold mb-3">Recensioni ricevute ({{ reviews.length }})</h2>
        <p v-if="reviews.length === 0" class="small text-secondary mb-0">
          Nessuna recensione ancora pubblicata per questo profilo.
        </p>
        <div v-else class="d-flex flex-column gap-2">
          <div v-for="rev in reviews" :key="rev.id" class="bg-light rounded-3 p-3 border">
            <div class="d-flex justify-content-between align-items-center small mb-1">
              <strong class="text-dark">{{ rev.authorName || "Utente Trento Viva" }}</strong>
              <span class="text-warning fw-bold">{{ "★".repeat(rev.rating) }} ({{ rev.rating }}/5)</span>
            </div>
            <p class="small text-secondary mb-1">{{ rev.comment }}</p>
            <div class="small text-muted" style="font-size: 0.75rem">
              {{ rev.spaceTitle ? `${rev.spaceTitle} • ` : "" }}{{ formatDate(rev.createdAt) }}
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
