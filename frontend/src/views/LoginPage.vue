<script setup lang="ts">
import { ref } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import LogoTrentoViva from "@/components/common/LogoTrentoViva.vue";
import { useAuthStore } from "@/stores/auth.store";
import { useExploreStore } from "@/stores/explore.store";

const authStore = useAuthStore();
const exploreStore = useExploreStore();
const router = useRouter();
const route = useRoute();

const email = ref<string>("");
const password = ref<string>("");
const googleTokenInput = ref<string>("");
const showGoogleMockPanel = ref<boolean>(false);

function getRedirectTarget(): string {
  const redirect = route.query.redirect;
  return typeof redirect === "string" && redirect.startsWith("/") ? redirect : "/";
}

async function handleLogin(): Promise<void> {
  await authStore.login(email.value, password.value);
  await exploreStore.fetchExploreData();
  await router.push(getRedirectTarget());
}

async function handleGoogleSignIn(): Promise<void> {
  if (googleTokenInput.value.trim()) {
    await authStore.loginWithGoogle(googleTokenInput.value.trim());
    await exploreStore.fetchExploreData();
    await router.push(getRedirectTarget());
    return;
  }

  const demoEmail = email.value.trim() || "utente.google@trentoviva.it";
  const payload = {
    sub: `google-${demoEmail}`,
    email: demoEmail,
    email_verified: true,
    name: demoEmail.split("@")[0]
  };
  const encoded = btoa(JSON.stringify(payload))
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
  await authStore.loginWithGoogle(`google-mock:${encoded}`);
  await exploreStore.fetchExploreData();
  await router.push(getRedirectTarget());
}
</script>

<template>
  <div
    class="min-vh-100 d-flex flex-column justify-content-center align-items-center p-3 p-md-4"
    data-testid="login-page"
  >
    <div class="mb-3">
      <RouterLink to="/" class="text-decoration-none">
        <LogoTrentoViva :size="44" />
      </RouterLink>
    </div>

    <section class="tv-card p-4 p-md-5 w-100" style="max-width: 450px">
      <h1 class="h3 fw-bold mb-1">Accedi a Trento Viva</h1>
      <p class="text-secondary small mb-4">
        Entra con le tue credenziali oppure usa il tuo account Google.
      </p>

      <div v-if="authStore.errorMessage" class="alert alert-danger py-2 px-3 small" role="alert">
        {{ authStore.errorMessage }}
      </div>

      <form class="d-flex flex-column gap-3" @submit.prevent="handleLogin">
        <div>
          <label for="login-email" class="form-label small fw-semibold mb-1">Email</label>
          <input
            id="login-email"
            v-model="email"
            type="email"
            class="form-control"
            required
            autocomplete="email"
            placeholder="nome@esempio.it"
          />
        </div>

        <div>
          <div class="d-flex justify-content-between align-items-center mb-1">
            <label for="login-password" class="form-label small fw-semibold mb-0">Password</label>
            <RouterLink to="/forgot-password" class="small text-primary text-decoration-none fw-semibold">
              Password dimenticata?
            </RouterLink>
          </div>
          <input
            id="login-password"
            v-model="password"
            type="password"
            class="form-control"
            required
            autocomplete="current-password"
            placeholder="••••••••"
          />
        </div>

        <button type="submit" class="btn btn-primary w-100 fw-semibold py-2" :disabled="authStore.loading">
          {{ authStore.loading ? "Accesso in corso..." : "Accedi" }}
        </button>
      </form>

      <div class="text-center text-secondary small my-3">oppure</div>

      <button
        type="button"
        class="btn btn-outline-secondary w-100 fw-semibold d-flex align-items-center justify-content-center gap-2 py-2"
        data-testid="google-login-btn"
        :disabled="authStore.loading"
        @click="handleGoogleSignIn"
      >
        <i class="bi bi-google" aria-hidden="true" />
        <span>Continua con Google</span>
      </button>

      <div class="mt-2 text-center">
        <button
          type="button"
          class="btn btn-link btn-sm text-secondary text-decoration-none"
          @click="showGoogleMockPanel = !showGoogleMockPanel"
        >
          {{ showGoogleMockPanel ? "Nascondi token Google" : "Inserisci ID Token Google" }}
        </button>
        <div v-if="showGoogleMockPanel" class="mt-2">
          <input
            v-model="googleTokenInput"
            type="text"
            class="form-control form-control-sm"
            placeholder="Incolla Google ID Token (opzionale)"
          />
        </div>
      </div>

      <p class="text-center small text-secondary mt-4 mb-0">
        Non hai ancora un account?
        <RouterLink to="/register" class="text-primary fw-bold text-decoration-none">
          Registrati ora
        </RouterLink>
      </p>
    </section>

    <div class="mt-3">
      <RouterLink to="/" class="small text-secondary text-decoration-none">
        <i class="bi bi-arrow-left me-1" aria-hidden="true" /> Torna alla mappa di Trento
      </RouterLink>
    </div>
  </div>
</template>
