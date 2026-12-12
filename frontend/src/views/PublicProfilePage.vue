<script setup lang="ts">
import { onMounted, ref, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { HttpClientError, httpClient } from "@/services/httpClient";
import type { PublicUserProfile } from "@/types/api.types";

const route = useRoute();
const profile = ref<PublicUserProfile | null>(null);
const loading = ref<boolean>(true);
const errorMessage = ref<string | null>(null);

async function loadPublicProfile(): Promise<void> {
  const userId = String(route.params.id ?? "");
  loading.value = true;
  errorMessage.value = null;
  try {
    profile.value = await httpClient.get<PublicUserProfile>(`/api/v1/users/${userId}/public`, {
      token: null
    });
  } catch (err) {
    profile.value = null;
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
  <div class="public-profile-page" data-testid="public-profile-page">
    <nav class="breadcrumb">
      <RouterLink to="/">← Torna alla mappa di Trento</RouterLink>
    </nav>

    <div v-if="loading" class="state-box">Caricamento profilo pubblico...</div>

    <div v-else-if="errorMessage" class="error-box" role="alert">{{ errorMessage }}</div>

    <article v-else-if="profile" class="profile-card">
      <header class="profile-header">
        <div>
          <div class="roles-row">
            <span v-for="r in profile.roles" :key="r" class="role-badge">{{ r }}</span>
          </div>
          <h1>{{ profile.displayName }}</h1>
          <p class="member-since">
            Membro Trento Viva dal {{ new Date(profile.memberSince).toLocaleDateString("it-IT") }}
          </p>
        </div>

        <div class="rating-box">
          <span class="rating-score">
            {{ profile.reviewsCount > 0 ? `${profile.averageRating.toFixed(1)} / 5` : "N.D." }}
          </span>
          <span class="rating-count">
            {{ profile.reviewsCount }} {{ profile.reviewsCount === 1 ? "recensione" : "recensioni" }}
          </span>
        </div>
      </header>

      <p v-if="profile.bio" class="bio-text">{{ profile.bio }}</p>
      <p v-else class="muted-text">Nessuna descrizione pubblica inserita.</p>

      <p class="privacy-note">
        Scheda pubblica minimale (Privacy by Design): email, telefono e dati fiscali non
        sono mai esposti pubblicamente.
      </p>
    </article>
  </div>
</template>

<style scoped lang="scss">
.public-profile-page {
  max-width: 720px;
  margin: 0 auto;
  padding: 16px 0;
}

.breadcrumb {
  margin-bottom: 14px;

  a {
    color: #0f766e;
    text-decoration: none;
    font-weight: 600;
  }
}

.profile-card {
  background: #ffffff;
  border: 1px solid #d8dee9;
  border-radius: 14px;
  padding: 24px;
  box-shadow: 0 4px 16px rgba(15, 23, 42, 0.05);
}

.profile-header {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 16px;
  padding-bottom: 16px;
  border-bottom: 1px solid #e2e8f0;

  h1 {
    margin: 8px 0 4px;
    font-size: 1.6rem;
    color: #0f172a;
  }
}

.roles-row {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.role-badge {
  background: #ccfbf1;
  color: #115e59;
  font-size: 0.76rem;
  font-weight: 700;
  padding: 3px 9px;
  border-radius: 999px;
}

.member-since {
  margin: 0;
  font-size: 0.86rem;
  color: #64748b;
}

.rating-box {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 10px 14px;
  text-align: right;
}

.rating-score {
  display: block;
  font-size: 1.25rem;
  font-weight: 800;
  color: #0f766e;
}

.rating-count {
  font-size: 0.8rem;
  color: #475569;
}

.bio-text {
  line-height: 1.6;
  color: #334155;
}

.muted-text {
  color: #64748b;
  font-size: 0.9rem;
}

.privacy-note {
  margin-top: 18px;
  padding-top: 12px;
  border-top: 1px dashed #cbd5e1;
  font-size: 0.82rem;
  color: #64748b;
}

.state-box,
.error-box {
  background: #ffffff;
  border: 1px solid #d8dee9;
  border-radius: 12px;
  padding: 24px;
  text-align: center;
}
</style>