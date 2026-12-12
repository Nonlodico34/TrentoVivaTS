<script setup lang="ts">
import { ref } from "vue";
import { RouterLink } from "vue-router";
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
  <div class="auth-page" data-testid="forgot-password-page">
    <section class="auth-card">
      <h1>Recupero Password</h1>
      <p class="auth-subtitle">
        Inserisci la tua email per ricevere il token monouso di ripristino (valido 30 minuti).
      </p>

      <div v-if="authStore.errorMessage" class="alert-error" role="alert">
        {{ authStore.errorMessage }}
      </div>

      <div v-if="infoMessage" class="alert-success" role="status">
        {{ infoMessage }}
      </div>

      <form v-if="step === 'REQUEST'" class="auth-form" @submit.prevent="handleRequestReset">
        <div class="form-field">
          <label for="forgot-email">Indirizzo Email</label>
          <input
            id="forgot-email"
            v-model="email"
            type="email"
            required
            placeholder="nome@esempio.it"
          />
        </div>
        <button type="submit" class="btn-primary" :disabled="authStore.loading">
          Invia istruzioni di recupero
        </button>
      </form>

      <form v-else class="auth-form" @submit.prevent="handleConfirmReset">
        <div class="form-field">
          <label for="reset-token">Token monouso di ripristino</label>
          <input
            id="reset-token"
            v-model="resetToken"
            type="text"
            required
            placeholder="Incolla il token ricevuto via email"
          />
        </div>

        <div class="form-field">
          <label for="reset-new-password">Nuova Password</label>
          <input
            id="reset-new-password"
            v-model="newPassword"
            type="password"
            required
            minlength="8"
            placeholder="NuovaPassword2026!"
          />
        </div>

        <button type="submit" class="btn-primary" :disabled="authStore.loading">
          Imposta nuova password
        </button>
      </form>

      <p class="auth-footer-text">
        <RouterLink to="/login">← Torna al Login</RouterLink>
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

.btn-primary {
  padding: 10px 16px;
  border-radius: 8px;
  font-weight: 700;
  font-size: 0.95rem;
  cursor: pointer;
  background: #0f766e;
  color: #ffffff;
  border: none;
  width: 100%;
}

.auth-footer-text {
  margin: 18px 0 0;
  text-align: center;
  font-size: 0.9rem;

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

.alert-success {
  background: #ecfdf5;
  border: 1px solid #a7f3d0;
  color: #065f46;
  padding: 10px 12px;
  border-radius: 8px;
  margin-bottom: 14px;
  font-size: 0.88rem;
}
</style>