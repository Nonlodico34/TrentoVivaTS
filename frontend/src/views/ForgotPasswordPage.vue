<script setup lang="ts">
import { ref } from "vue";
import { RouterLink } from "vue-router";
import LogoTrentoViva from "@/components/common/LogoTrentoViva.vue";
import { useAuthStore } from "@/stores/auth.store";

const authStore = useAuthStore();

const email = ref<string>("");
const resetToken = ref<string>("");
const simulatedTokenPreview = ref<string | null>(null);
const newPassword = ref<string>("");
const confirmPassword = ref<string>("");
const localError = ref<string | null>(null);
const step = ref<"REQUEST" | "CONFIRM" | "DONE">("REQUEST");

async function handleRequestReset(): Promise<void> {
  localError.value = null;
  simulatedTokenPreview.value = null;
  try {
    const res = await authStore.requestPasswordReset(email.value.trim());
    if (res.resetTokenPreview) {
      simulatedTokenPreview.value = res.resetTokenPreview;
      resetToken.value = res.resetTokenPreview;
    } else {
      resetToken.value = "";
    }
    step.value = "CONFIRM";
  } catch (err) {
    localError.value =
      err instanceof Error ? err.message : "Impossibile inviare la richiesta di recupero.";
  }
}

async function handleConfirmReset(): Promise<void> {
  localError.value = null;
  if (newPassword.value !== confirmPassword.value) {
    localError.value = "Le due password non coincidono.";
    return;
  }
  try {
    await authStore.confirmPasswordReset(resetToken.value.trim(), newPassword.value);
    step.value = "DONE";
  } catch (err) {
    localError.value =
      err instanceof Error ? err.message : "Codice non valido o scaduto. Richiedine uno nuovo.";
  }
}

function resetFlow(): void {
  localError.value = null;
  simulatedTokenPreview.value = null;
  resetToken.value = "";
  newPassword.value = "";
  confirmPassword.value = "";
  step.value = "REQUEST";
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

    <section class="tv-card p-4 p-md-5 w-100" style="max-width: 460px">
      <h1 class="h3 fw-bold mb-1">Recupero Password</h1>

      <div v-if="localError" class="alert alert-danger py-2 px-3 small mt-3 mb-3" role="alert">
        {{ localError }}
      </div>

      <!-- STEP 1: Richiesta email -->
      <template v-if="step === 'REQUEST'">
        <p class="text-secondary small mb-4">
          Inserisci l'indirizzo email del tuo account: ti invieremo un codice monouso valido 30 minuti
          per impostare una nuova password.
        </p>

        <form class="d-flex flex-column gap-3" @submit.prevent="handleRequestReset">
          <div>
            <label for="forgot-email" class="form-label small fw-semibold mb-1">Indirizzo Email</label>
            <input
              id="forgot-email"
              v-model="email"
              type="email"
              class="form-control"
              required
              autocomplete="email"
              placeholder="nome@esempio.it"
            />
          </div>
          <button type="submit" class="btn btn-primary w-100 fw-semibold py-2" :disabled="authStore.loading">
            {{ authStore.loading ? "Invio in corso..." : "Invia codice di recupero" }}
          </button>
        </form>
      </template>

      <!-- STEP 2: Conferma invio + inserimento codice e nuova password -->
      <template v-else-if="step === 'CONFIRM'">
        <div class="alert alert-info py-2 px-3 small mt-2 mb-3" role="status">
          <i class="bi bi-envelope-check me-1" aria-hidden="true" />
          Se <strong>{{ email }}</strong> è registrato, abbiamo inviato un codice di ripristino valido 30 minuti.
        </div>

        <div
          v-if="simulatedTokenPreview"
          class="border rounded-3 p-2 px-3 bg-light small mb-3"
          data-testid="simulated-reset-token-box"
        >
          <div class="fw-semibold text-dark mb-1">
            <i class="bi bi-info-circle me-1 text-primary" aria-hidden="true" />
            Modalità dimostrativa (senza invio email reale)
          </div>
          <div class="text-secondary">
            Il codice monouso è stato precompilato automaticamente:
            <code class="ms-1 user-select-all">{{ simulatedTokenPreview }}</code>
          </div>
        </div>

        <form class="d-flex flex-column gap-3" @submit.prevent="handleConfirmReset">
          <div>
            <label for="reset-token" class="form-label small fw-semibold mb-1">Codice di ripristino</label>
            <input
              id="reset-token"
              v-model="resetToken"
              type="text"
              class="form-control"
              required
              placeholder="Incolla il codice ricevuto via email"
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
              autocomplete="new-password"
              placeholder="Almeno 8 caratteri"
            />
          </div>

          <div>
            <label for="reset-confirm-password" class="form-label small fw-semibold mb-1">Conferma Nuova Password</label>
            <input
              id="reset-confirm-password"
              v-model="confirmPassword"
              type="password"
              class="form-control"
              required
              minlength="8"
              autocomplete="new-password"
              placeholder="Ripeti la nuova password"
            />
          </div>

          <button type="submit" class="btn btn-primary w-100 fw-semibold py-2" :disabled="authStore.loading">
            {{ authStore.loading ? "Aggiornamento..." : "Imposta nuova password" }}
          </button>

          <button
            type="button"
            class="btn btn-link btn-sm text-secondary text-decoration-none p-0"
            @click="resetFlow"
          >
            Usa un altro indirizzo email
          </button>
        </form>
      </template>

      <!-- STEP 3: Completato -->
      <template v-else>
        <div class="alert alert-success py-3 px-3 small mt-3 mb-4" role="status">
          <div class="fw-semibold mb-1">
            <i class="bi bi-check-circle-fill me-1" aria-hidden="true" />
            Password aggiornata con successo
          </div>
          Ora puoi accedere con la tua nuova password.
        </div>

        <RouterLink to="/login" class="btn btn-primary w-100 fw-semibold py-2">
          Vai al Login
        </RouterLink>
      </template>

      <p v-if="step !== 'DONE'" class="text-center small mt-4 mb-0">
        <RouterLink to="/login" class="text-primary fw-bold text-decoration-none">
          <i class="bi bi-arrow-left me-1" aria-hidden="true" /> Torna al Login
        </RouterLink>
      </p>
    </section>
  </div>
</template>