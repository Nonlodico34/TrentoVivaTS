<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { useAuthStore } from "@/stores/auth.store";
import { useExploreStore } from "@/stores/explore.store";
import type { UserRole } from "@/types/api.types";

const authStore = useAuthStore();
const exploreStore = useExploreStore();
const router = useRouter();

const fullName = ref<string>("");
const email = ref<string>("");
const password = ref<string>("");
const wantCreator = ref<boolean>(false);
const wantLandlord = ref<boolean>(false);
const phone = ref<string>("");
const organizationName = ref<string>("");
const vatOrTaxCode = ref<string>("");

const selectedRoles = computed<UserRole[]>(() => {
  const roles: UserRole[] = ["CITIZEN"];
  if (wantCreator.value) roles.push("CREATOR");
  if (wantLandlord.value) roles.push("LANDLORD");
  return roles;
});

async function handleRegister(): Promise<void> {
  await authStore.register({
    fullName: fullName.value,
    email: email.value,
    password: password.value,
    roles: selectedRoles.value,
    ...(phone.value.trim() ? { phone: phone.value.trim() } : {}),
    ...(organizationName.value.trim()
      ? { organizationName: organizationName.value.trim() }
      : {}),
    ...(vatOrTaxCode.value.trim() ? { vatOrTaxCode: vatOrTaxCode.value.trim() } : {})
  });
  await exploreStore.fetchExploreData();
  await router.push("/");
}
</script>

<template>
  <div class="auth-page" data-testid="register-page">
    <section class="auth-card">
      <h1>Crea il tuo account Trento Viva</h1>
      <p class="auth-subtitle">
        Ogni account include le funzionalità base di <strong>Cittadino</strong>. Puoi
        attivare subito o in seguito anche i ruoli operativi <strong>Creatore</strong> e
        <strong>Proprietario</strong>.
      </p>

      <div v-if="authStore.errorMessage" class="alert-error" role="alert">
        {{ authStore.errorMessage }}
      </div>

      <form class="auth-form" @submit.prevent="handleRegister">
        <div class="form-field">
          <label for="reg-fullname">Nome e Cognome</label>
          <input
            id="reg-fullname"
            v-model="fullName"
            type="text"
            required
            minlength="2"
            placeholder="Chiara Zanella"
          />
        </div>

        <div class="form-field">
          <label for="reg-email">Email</label>
          <input
            id="reg-email"
            v-model="email"
            type="email"
            required
            placeholder="chiara@esempio.it"
          />
        </div>

        <div class="form-field">
          <label for="reg-password">Password (min 8 caratteri, maiuscola, minuscola e numero)</label>
          <input
            id="reg-password"
            v-model="password"
            type="password"
            required
            minlength="8"
            placeholder="PasswordSicura2026!"
          />
        </div>

        <fieldset class="roles-box">
          <legend>Ruoli attivi (cumulabili)</legend>
          <label class="role-check role-check--base">
            <input type="checkbox" checked disabled />
            <span><strong>Cittadino (Base)</strong> — Esplora eventi, salva preferiti</span>
          </label>
          <label class="role-check">
            <input v-model="wantCreator" type="checkbox" data-testid="role-creator-checkbox" />
            <span><strong>Creatore / Startup / Artigiano</strong> — Cerca e prenota locali sfitti</span>
          </label>
          <label class="role-check">
            <input v-model="wantLandlord" type="checkbox" data-testid="role-landlord-checkbox" />
            <span><strong>Proprietario di Locali</strong> — Pubblica e affitta spazi commerciali</span>
          </label>
        </fieldset>

        <div v-if="wantCreator || wantLandlord" class="extra-fields">
          <div class="form-field">
            <label for="reg-phone">Telefono {{ wantLandlord ? "(obbligatorio per Proprietario)" : "" }}</label>
            <input
              id="reg-phone"
              v-model="phone"
              type="tel"
              :required="wantLandlord"
              placeholder="+39 0461 123456"
            />
          </div>

          <div class="form-field">
            <label for="reg-org">Nome Attività / Brand / Studio</label>
            <input
              id="reg-org"
              v-model="organizationName"
              type="text"
              placeholder="Atelier Dolomiti Design"
            />
          </div>

          <div class="form-field">
            <label for="reg-vat">Codice Fiscale / Partita IVA {{ wantLandlord ? "(obbligatorio)" : "" }}</label>
            <input
              id="reg-vat"
              v-model="vatOrTaxCode"
              type="text"
              :required="wantLandlord"
              placeholder="02548910224"
            />
          </div>
        </div>

        <button type="submit" class="btn-primary btn-full" :disabled="authStore.loading">
          {{ authStore.loading ? "Registrazione in corso..." : "Completa registrazione" }}
        </button>
      </form>

      <p class="auth-footer-text">
        Hai già un account?
        <RouterLink to="/login">Accedi</RouterLink>
      </p>
    </section>
  </div>
</template>

<style scoped lang="scss">
.auth-page {
  display: flex;
  justify-content: center;
  padding: 20px 12px;
}

.auth-card {
  width: 100%;
  max-width: 520px;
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

.roles-box {
  border: 1px solid #cbd5e1;
  border-radius: 10px;
  padding: 12px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;

  legend {
    font-size: 0.85rem;
    font-weight: 700;
    color: #0f172a;
    padding: 0 6px;
  }
}

.role-check {
  display: flex;
  align-items: flex-start;
  gap: 8px;
  font-size: 0.88rem;
  color: #1e293b;
  cursor: pointer;

  &--base {
    color: #475569;
  }
}

.extra-fields {
  background: #f8fafc;
  border: 1px solid #e2e8f0;
  border-radius: 10px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.btn-primary {
  padding: 11px 16px;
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