<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import LogoTrentoViva from "@/components/common/LogoTrentoViva.vue";
import { useAuthStore } from "@/stores/auth.store";
import { useExploreStore } from "@/stores/explore.store";

interface GoogleCredentialResponse {
  credential?: string;
}

interface GoogleAccountsIdApi {
  initialize: (config: {
    client_id: string;
    callback: (response: GoogleCredentialResponse) => void;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: {
      theme?: string;
      size?: string;
      width?: number;
      text?: string;
      locale?: string;
    }
  ) => void;
}

interface WindowWithGoogle extends Window {
  google?: {
    accounts?: {
      id?: GoogleAccountsIdApi;
    };
  };
}

const authStore = useAuthStore();
const exploreStore = useExploreStore();
const router = useRouter();
const route = useRoute();

const email = ref<string>("");
const password = ref<string>("");
const googleButtonContainer = ref<HTMLElement | null>(null);
const googleLoadError = ref<string | null>(null);
const googleClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() ?? "";
let gsiPollTimer: number | null = null;

function getRedirectTarget(): string {
  const redirect = route.query.redirect;
  return typeof redirect === "string" && redirect.startsWith("/") ? redirect : "/";
}

async function handleLogin(): Promise<void> {
  await authStore.login(email.value, password.value);
  await exploreStore.fetchExploreData();
  await router.push(getRedirectTarget());
}

async function handleGoogleCredential(idToken: string): Promise<void> {
  await authStore.loginWithGoogle(idToken);
  await exploreStore.fetchExploreData();
  await router.push(getRedirectTarget());
}

function initGoogleSignIn(): boolean {
  const gWindow = window as WindowWithGoogle;
  const googleId = gWindow.google?.accounts?.id;
  if (!googleId || !googleButtonContainer.value || !googleClientId) {
    return false;
  }

  googleButtonContainer.value.innerHTML = "";
  googleId.initialize({
    client_id: googleClientId,
    callback: (response: GoogleCredentialResponse) => {
      if (response.credential) {
        void handleGoogleCredential(response.credential);
      }
    }
  });

  googleId.renderButton(googleButtonContainer.value, {
    theme: "outline",
    size: "large",
    width: 350,
    text: "continue_with",
    locale: "it"
  });
  return true;
}

onMounted(() => {
  if (!googleClientId) {
    return;
  }
  if (initGoogleSignIn()) {
    return;
  }
  let attempts = 0;
  gsiPollTimer = window.setInterval(() => {
    attempts += 1;
    if (initGoogleSignIn()) {
      if (gsiPollTimer !== null) {
        window.clearInterval(gsiPollTimer);
        gsiPollTimer = null;
      }
      return;
    }
    if (attempts >= 25) {
      if (gsiPollTimer !== null) {
        window.clearInterval(gsiPollTimer);
        gsiPollTimer = null;
      }
      googleLoadError.value = "Impossibile caricare Google Identity Services. Verifica la connessione.";
    }
  }, 200);
});

onBeforeUnmount(() => {
  if (gsiPollTimer !== null) {
    window.clearInterval(gsiPollTimer);
    gsiPollTimer = null;
  }
});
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

      <div v-if="googleClientId" class="d-flex flex-column align-items-center" data-testid="google-login-btn">
        <div ref="googleButtonContainer" class="d-flex justify-content-center w-100" />
        <div v-if="googleLoadError" class="text-danger small mt-2 text-center">
          {{ googleLoadError }}
        </div>
      </div>
      <div v-else class="alert alert-light border small text-secondary text-center py-2 mb-0">
        Accesso con Google non configurato (imposta <code>VITE_GOOGLE_CLIENT_ID</code> in <code>frontend/.env</code>).
      </div>

      <p class="text-center small text-secondary mt-4 mb-0">
        Non hai ancora un account?
        <RouterLink to="/register" class="text-primary fw-bold text-decoration-none">
          Registrati ora
        </RouterLink>
      </p>
    </section>

    <div class="mt-3 d-flex flex-wrap justify-content-center align-items-center gap-3 small text-secondary">
      <RouterLink to="/" class="text-secondary text-decoration-none">
        <i class="bi bi-arrow-left me-1" aria-hidden="true" /> Torna alla mappa di Trento
      </RouterLink>
      <span aria-hidden="true">•</span>
      <RouterLink to="/termini" class="text-secondary text-decoration-none">Termini</RouterLink>
      <span aria-hidden="true">•</span>
      <RouterLink to="/privacy" class="text-secondary text-decoration-none">Privacy & DAC7</RouterLink>
    </div>
  </div>
</template>
