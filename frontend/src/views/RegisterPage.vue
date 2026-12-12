<script setup lang="ts">
import { computed, ref } from "vue";
import { RouterLink, useRouter } from "vue-router";
import LogoTrentoViva from "@/components/common/LogoTrentoViva.vue";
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
  <div
    class="min-vh-100 d-flex flex-column justify-content-center align-items-center p-3 p-md-4"
    data-testid="register-page"
  >
    <div class="mb-3">
      <RouterLink to="/" class="text-decoration-none">
        <LogoTrentoViva :size="44" />
      </RouterLink>
    </div>

    <section class="tv-card p-4 p-md-5 w-100" style="max-width: 540px">
      <h1 class="h3 fw-bold mb-1">Crea il tuo account Trento Viva</h1>
      <p class="text-secondary small mb-4">
        Ogni account include le funzionalità base di <strong>Cittadino</strong>. Puoi
        attivare subito o in seguito anche i ruoli operativi <strong>Creatore</strong> e
        <strong>Proprietario</strong>.
      </p>

      <div v-if="authStore.errorMessage" class="alert alert-danger py-2 px-3 small" role="alert">
        {{ authStore.errorMessage }}
      </div>

      <form class="d-flex flex-column gap-3" @submit.prevent="handleRegister">
        <div>
          <label for="reg-fullname" class="form-label small fw-semibold mb-1">Nome e Cognome</label>
          <input
            id="reg-fullname"
            v-model="fullName"
            type="text"
            class="form-control"
            required
            minlength="2"
            placeholder="Chiara Zanella"
          />
        </div>

        <div>
          <label for="reg-email" class="form-label small fw-semibold mb-1">Email</label>
          <input
            id="reg-email"
            v-model="email"
            type="email"
            class="form-control"
            required
            placeholder="chiara@esempio.it"
          />
        </div>

        <div>
          <label for="reg-password" class="form-label small fw-semibold mb-1">
            Password (min 8 caratteri, maiuscola, minuscola e numero)
          </label>
          <input
            id="reg-password"
            v-model="password"
            type="password"
            class="form-control"
            required
            minlength="8"
            placeholder="PasswordSicura2026!"
          />
        </div>

        <fieldset class="border rounded-3 p-3 bg-light">
          <legend class="float-none w-auto px-2 small fw-bold text-dark mb-1">
            Ruoli attivi (cumulabili)
          </legend>
          <div class="d-flex flex-column gap-2 small">
            <label class="form-check-label d-flex align-items-start gap-2 text-secondary">
              <input type="checkbox" class="form-check-input mt-1" checked disabled />
              <span><strong>Cittadino (Base)</strong> — Esplora eventi, salva preferiti</span>
            </label>
            <label class="form-check-label d-flex align-items-start gap-2" style="cursor: pointer">
              <input
                v-model="wantCreator"
                type="checkbox"
                class="form-check-input mt-1"
                data-testid="role-creator-checkbox"
              />
              <span><strong>Creatore / Startup / Artigiano</strong> — Cerca e prenota locali sfitti</span>
            </label>
            <label class="form-check-label d-flex align-items-start gap-2" style="cursor: pointer">
              <input
                v-model="wantLandlord"
                type="checkbox"
                class="form-check-input mt-1"
                data-testid="role-landlord-checkbox"
              />
              <span><strong>Proprietario di Locali</strong> — Pubblica e affitta spazi commerciali</span>
            </label>
          </div>
        </fieldset>

        <div v-if="wantCreator || wantLandlord" class="bg-light border rounded-3 p-3 d-flex flex-column gap-3">
          <div>
            <label for="reg-phone" class="form-label small fw-semibold mb-1">
              Telefono {{ wantLandlord ? "(obbligatorio per Proprietario)" : "" }}
            </label>
            <input
              id="reg-phone"
              v-model="phone"
              type="tel"
              class="form-control"
              :required="wantLandlord"
              placeholder="+39 0461 123456"
            />
          </div>

          <div>
            <label for="reg-org" class="form-label small fw-semibold mb-1">Nome Attività / Brand / Studio</label>
            <input
              id="reg-org"
              v-model="organizationName"
              type="text"
              class="form-control"
              placeholder="Atelier Dolomiti Design"
            />
          </div>

          <div>
            <label for="reg-vat" class="form-label small fw-semibold mb-1">
              Codice Fiscale / Partita IVA {{ wantLandlord ? "(obbligatorio)" : "" }}
            </label>
            <input
              id="reg-vat"
              v-model="vatOrTaxCode"
              type="text"
              class="form-control"
              :required="wantLandlord"
              placeholder="02548910224"
            />
          </div>
        </div>

        <button type="submit" class="btn btn-primary w-100 fw-semibold py-2" :disabled="authStore.loading">
          {{ authStore.loading ? "Registrazione in corso..." : "Completa registrazione" }}
        </button>
      </form>

      <p class="text-center small text-secondary mt-4 mb-0">
        Hai già un account?
        <RouterLink to="/login" class="text-primary fw-bold text-decoration-none">Accedi</RouterLink>
      </p>
    </section>

    <div class="mt-3">
      <RouterLink to="/" class="small text-secondary text-decoration-none">
        <i class="bi bi-arrow-left me-1" aria-hidden="true" /> Torna alla mappa di Trento
      </RouterLink>
    </div>
  </div>
</template>
