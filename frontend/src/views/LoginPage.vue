<script setup lang="ts">
import { ref } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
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

  // Fallback interattivo in ambiente dev/demo se non è collegato uno script GSI esterno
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
  <div class="auth-page" data-testid="login-page">
    <section class="auth-card">
      <h1>Accedi a Trento Viva</h1>
      <p class="auth-subtitle">
        Entra con le tue credenziali oppure usa il tuo account Google.
      </p>

      <div v-if="authStore.errorMessage" class="alert-error" role="alert">
        {{ authStore.errorMessage }}
      </div>

      <form class="auth-form" @submit.prevent="handleLogin">
        <div class="form-field">
          <label for="login-email">Email</label>
          <input
            id="login-email"
            v-model="email"
            type="email"
            required
            autocomplete="email"
            placeholder="nome@esempio.it"
          />
        </div>

        <div class="form-field">
          <label for="login-password">Password</label>
          <input
            id="login-password"
            v-model="password"
            type="password"
            required
            autocomplete="current-password"
            placeholder="••••••••"
          />
        </div>

        <div class="form-links-row">
          <RouterLink to="/forgot-password">Password dimenticata?</RouterLink>
        </div>

        <button type="submit" class="btn-primary btn-full" :disabled="authStore.loading">
          {{ authStore.loading ? "Accesso in corso..." : "Accedi" }}
        </button>
      </form>

      <div class="divider"><span>oppure</span></div>

      <button
        type="button"
        class="btn-google btn-full"
        data-testid="google-login-btn"
        :disabled="authStore.loading"
        @click="handleGoogleSignIn"
      >
        Continua con Google
      </button>

      <div class="google-advanced">
        <button
          type="button"
          class="link-btn"
          @click="showGoogleMockPanel = !showGoogleMockPanel"
        >
          {{ showGoogleMockPanel ? "Nascondi token Google" : "Inserisci ID Token Google" }}
        </button>
        <div v-if="showGoogleMockPanel" class="form-field">
          <input
            v-model="googleTokenInput"
            type="text"
            placeholder="Incolla Google ID Token (opzionale)"
          />
        </div>
      </div>

      <p class="auth-footer-text">
        Non hai ancora un account?
        <RouterLink to="/register">Registrati ora</RouterLink>
      </p>
    </section>
  </div>
</template>

<style scoped lang="scss">
.auth-page {
  display: flex;
  justify-content: center;
  padding: 24px 12px;
}

.auth-card {
  width: 100%;
  max-width: 440px;
  background: #ffffff;
  border: 1px solid #d8dee9;
  border-radius: 14px;
  padding: 28px;
  box-shadow: 0 4px 18px rgba(15, 23, 42, 0.06);

  h1 {
    margin: 0 0 6px;
    font-size: 1.55rem;
    color: #0f172a;
  }
}

.auth-subtitle {
  margin: 0 0 18px;
  color: #475569;
  font-size: 0.92rem;
}

.auth-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.form-field {
  display: flex;
  flex-direction: column;
  gap: 5px;

  label {
    font-size: 0.85rem;
    font-weight: 600;
    color: #334155;
  }

  input {
    padding: 10px 12px;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    font-size: 0.95rem;
  }
}

.form-links-row {
  display: flex;
  justify-content: flex-end;
  font-size: 0.85rem;

  a {
    color: #0f766e;
    text-decoration: none;
    font-weight: 600;
  }
}

.btn-primary,
.btn-google {
  padding: 10px 16px;
  border-radius: 8px;
  font-weight: 700;
  font-size: 0.95rem;
  cursor: pointer;
}

.btn-primary {
  background: #0f766e;
  color: #ffffff;
  border: none;
}

.btn-google {
  background: #ffffff;
  color: #1e293b;
  border: 1px solid #cbd5e1;
}

.btn-full {
  width: 100%;
}

.divider {
  text-align: center;
  margin: 16px 0;
  position: relative;
  color: #64748b;
  font-size: 0.82rem;
}

.google-advanced {
  margin-top: 8px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.link-btn {
  background: none;
  border: none;
  color: #64748b;
  font-size: 0.8rem;
  cursor: pointer;
  text-decoration: underline;
}

.auth-footer-text {
  margin: 18px 0 0;
  text-align: center;
  font-size: 0.9rem;
  color: #475569;

  a {
    color: #0f766e;
    font-weight: 700;
    text-decoration: none;
  }
}

.alert-error {
  background: #fef2f2;
  border: 1px solid #fca5a5;
  color: #991b1b;
  padding: 10px 12px;
  border-radius: 8px;
  margin-bottom: 14px;
  font-size: 0.88rem;
}
</style>