<script setup lang="ts">
import { ref } from "vue";
import { RouterLink } from "vue-router";
import LogoTrentoViva from "@/components/common/LogoTrentoViva.vue";
import { useAuthStore } from "@/stores/auth.store";

const authStore = useAuthStore();

const email = ref<string>("");
const resetToken = ref<string>("");
const newPassword = ref<string>("");
const infoMessage = ref<string | null>(null);
const step = ref<"REQUEST" | "CONFIRM">("REQUEST");

async function handleRequestReset(): Promise<void> {
  infoMessage.value = null;
  const res = await authStore.requestPasswordReset(email.value);
  infoMessage.value = res.message;
  if (res.resetTokenPreview) {
    resetToken.value = res.resetTokenPreview;
  }
  step.value = "CONFIRM";
}

async function handleConfirmReset(): Promise<void> {
  infoMessage.value = null;
  const res = await authStore.confirmPasswordReset(resetToken.value, newPassword.value);
  infoMessage.value = res.message;
}
</script>

<template>
  <div
    class="min-vh-100 d-flex flex-column justify-content-center align-items-center p-3 p-md-4"
    data-testid="forgot-password-page"
  >
    <div class="mb-3">
      <RouterLink to="/" class="text-decoration-none">
        <LogoTrentoViva :size="44" />
      </RouterLink>
    </div>

    <section class="tv-card p-4 p-md-5 w-100" style="max-width: 450px">
      <h1 class="h3 fw-bold mb-1">Recupero Password</h1>
      <p class="text-secondary small mb-4">
        Inserisci la tua email per ricevere il token monouso di ripristino (valido 30 minuti).
      </p>

      <div v-if="authStore.errorMessage" class="alert alert-danger py-2 px-3 small" role="alert">
        {{ authStore.errorMessage }}
      </div>

      <div v-if="infoMessage" class="alert alert-success py-2 px-3 small" role="status">
        {{ infoMessage }}
      </div>

      <form v-if="step === 'REQUEST'" class="d-flex flex-column gap-3" @submit.prevent="handleRequestReset">
        <div>
          <label for="forgot-email" class="form-label small fw-semibold mb-1">Indirizzo Email</label>
          <input
            id="forgot-email"
            v-model="email"
            type="email"
            class="form-control"
            required
            placeholder="nome@esempio.it"
          />
        </div>
        <button type="submit" class="btn btn-primary w-100 fw-semibold py-2" :disabled="authStore.loading">
          Invia istruzioni di recupero
        </button>
      </form>

      <form v-else class="d-flex flex-column gap-3" @submit.prevent="handleConfirmReset">
        <div>
          <label for="reset-token" class="form-label small fw-semibold mb-1">Token monouso di ripristino</label>
          <input
            id="reset-token"
            v-model="resetToken"
            type="text"
            class="form-control"
            required
            placeholder="Incolla il token ricevuto via email"
          />
        </div>

        <div>
          <label for="reset-new-password" class="form-label small fw-semibold mb-1">Nuova Password</label>
          <input
            id="reset-new-password"
            v-model="newPassword"
            type="password"
            class="form-control"
            required
            minlength="8"
            placeholder="NuovaPassword2026!"
          />
        </div>

        <button type="submit" class="btn btn-primary w-100 fw-semibold py-2" :disabled="authStore.loading">
          Imposta nuova password
        </button>
      </form>

      <p class="text-center small mt-4 mb-0">
        <RouterLink to="/login" class="text-primary fw-bold text-decoration-none">
          <i class="bi bi-arrow-left me-1" aria-hidden="true" /> Torna al Login
        </RouterLink>
      </p>
    </section>
  </div>
</template>
