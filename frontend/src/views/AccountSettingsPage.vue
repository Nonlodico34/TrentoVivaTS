<script setup lang="ts">
import { onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { useAuthStore } from "@/stores/auth.store";
import { useExploreStore } from "@/stores/explore.store";
import type { UserRole } from "@/types/api.types";

const authStore = useAuthStore();
const exploreStore = useExploreStore();
const router = useRouter();

const fullName = ref<string>("");
const phone = ref<string>("");
const avatarUrl = ref<string>("");
const bio = ref<string>("");
const organizationName = ref<string>("");
const vatOrTaxCode = ref<string>("");
const addCreator = ref<boolean>(false);
const addLandlord = ref<boolean>(false);

const successMessage = ref<string | null>(null);
const confirmGdprText = ref<string>("");

function syncFormFromUser(): void {
  if (!authStore.user) return;
  fullName.value = authStore.user.fullName;
  phone.value = authStore.user.phone ?? "";
  avatarUrl.value = authStore.user.avatarUrl ?? "";
  bio.value = authStore.user.bio ?? "";
  organizationName.value = authStore.user.organizationName ?? "";
  vatOrTaxCode.value = authStore.user.vatOrTaxCode ?? "";
  addCreator.value = false;
  addLandlord.value = false;
}

onMounted(async () => {
  await authStore.fetchMe();
  syncFormFromUser();
});

async function handleSaveProfile(): Promise<void> {
  successMessage.value = null;
  const rolesToAdd: UserRole[] = [];
  if (addCreator.value && !authStore.hasRole("CREATOR")) {
    rolesToAdd.push("CREATOR");
  }
  if (addLandlord.value && !authStore.hasRole("LANDLORD")) {
    rolesToAdd.push("LANDLORD");
  }

  await authStore.updateProfile({
    fullName: fullName.value,
    ...(phone.value.trim() ? { phone: phone.value.trim() } : {}),
    ...(avatarUrl.value.trim() ? { avatarUrl: avatarUrl.value.trim() } : {}),
    ...(bio.value.trim() ? { bio: bio.value.trim() } : {}),
    ...(organizationName.value.trim()
      ? { organizationName: organizationName.value.trim() }
      : {}),
    ...(vatOrTaxCode.value.trim() ? { vatOrTaxCode: vatOrTaxCode.value.trim() } : {}),
    ...(rolesToAdd.length > 0 ? { addRoles: rolesToAdd } : {})
  });

  syncFormFromUser();
  await exploreStore.fetchExploreData();
  successMessage.value = "Profilo e ruoli aggiornati con successo.";
}

async function handleDeleteGdpr(): Promise<void> {
  if (confirmGdprText.value.trim().toUpperCase() !== "ELIMINA") {
    return;
  }
  await authStore.deleteAccountGdpr();
  await exploreStore.fetchExploreData();
  await router.push("/");
}
</script>

<template>
  <div class="account-page" data-testid="account-settings-page">
    <section v-if="authStore.user" class="account-card">
      <h1>Impostazioni Account & Profilo</h1>
      <p class="subtitle">
        Email registrata: <strong>{{ authStore.user.email }}</strong> · Ruoli attivi:
        <strong>{{ authStore.activeRoles.join(", ") }}</strong>
      </p>

      <div v-if="authStore.errorMessage" class="alert-error" role="alert">
        {{ authStore.errorMessage }}
      </div>
      <div v-if="successMessage" class="alert-success" role="status">
        {{ successMessage }}
      </div>

      <form class="profile-form" @submit.prevent="handleSaveProfile">
        <div class="grid-two">
          <div class="form-field">
            <label for="acc-fullname">Nome Completo</label>
            <input id="acc-fullname" v-model="fullName" type="text" required minlength="2" />
          </div>

          <div class="form-field">
            <label for="acc-phone">Telefono</label>
            <input id="acc-phone" v-model="phone" type="tel" placeholder="+39 0461 000000" />
          </div>

          <div class="form-field">
            <label for="acc-org">Organizzazione / Brand</label>
            <input id="acc-org" v-model="organizationName" type="text" />
          </div>

          <div class="form-field">
            <label for="acc-vat">Codice Fiscale / Partita IVA</label>
            <input id="acc-vat" v-model="vatOrTaxCode" type="text" />
          </div>
        </div>

        <div class="form-field">
          <label for="acc-avatar">URL Avatar</label>
          <input id="acc-avatar" v-model="avatarUrl" type="url" placeholder="https://..." />
        </div>

        <div class="form-field">
          <label for="acc-bio">Bio professionale</label>
          <textarea id="acc-bio" v-model="bio" rows="3" maxlength="500"></textarea>
        </div>

        <div
          v-if="!authStore.hasRole('CREATOR') || !authStore.hasRole('LANDLORD')"
          class="upgrade-box"
        >
          <h2>Attiva ruoli operativi aggiuntivi</h2>
          <label v-if="!authStore.hasRole('CREATOR')" class="check-row">
            <input v-model="addCreator" type="checkbox" data-testid="upgrade-creator-checkbox" />
            <span>Attiva ruolo <strong>Creatore</strong> (richiede Nome Attività o P.IVA/CF)</span>
          </label>
          <label v-if="!authStore.hasRole('LANDLORD')" class="check-row">
            <input v-model="addLandlord" type="checkbox" data-testid="upgrade-landlord-checkbox" />
            <span>Attiva ruolo <strong>Proprietario</strong> (richiede Telefono e P.IVA/CF)</span>
          </label>
        </div>

        <button type="submit" class="btn-primary" :disabled="authStore.loading">
          Salva modifiche profilo
        </button>
      </form>

      <hr class="sep" />

      <section class="gdpr-danger-zone" aria-label="Diritto all'oblio GDPR">
        <h2>Diritto all'Oblio & Cancellazione Account (GDPR)</h2>
        <p>
          L'eliminazione rimuove irreversibilmente tutti i tuoi dati personali identificativi
          (email, nome, telefono, codice fiscale), mantenendo anonimizzati gli eventuali
          contratti storici già conclusi.
        </p>
        <div class="gdpr-controls">
          <input
            v-model="confirmGdprText"
            type="text"
            placeholder="Scrivi ELIMINA per confermare"
            data-testid="gdpr-confirm-input"
          />
          <button
            type="button"
            class="btn-danger"
            data-testid="gdpr-delete-btn"
            :disabled="confirmGdprText.trim().toUpperCase() !== 'ELIMINA' || authStore.loading"
            @click="handleDeleteGdpr"
          >
            Elimina e anonimizza account
          </button>
        </div>
      </section>
    </section>
  </div>
</template>

<style scoped lang="scss">
.account-page {
  max-width: 780px;
  margin: 0 auto;
  padding: 16px 0;
}

.account-card {
  background: #ffffff;
  border: 1px solid #d8dee9;
  border-radius: 14px;
  padding: 26px;
  box-shadow: 0 4px 16px rgba(15, 23, 42, 0.05);

  h1 {
    margin: 0 0 6px;
    font-size: 1.55rem;
    color: #0f172a;
  }
}

.subtitle {
  margin: 0 0 18px;
  color: #475569;
  font-size: 0.92rem;
}

.profile-form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.grid-two {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;

  @media (max-width: 680px) {
    grid-template-columns: 1fr;
  }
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

  input,
  textarea {
    padding: 9px 11px;
    border: 1px solid #cbd5e1;
    border-radius: 8px;
    font-size: 0.94rem;
    font-family: inherit;
  }
}

.upgrade-box {
  background: #f0fdfa;
  border: 1px solid #99f6e4;
  border-radius: 10px;
  padding: 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;

  h2 {
    margin: 0 0 4px;
    font-size: 1rem;
    color: #115e59;
  }
}

.check-row {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 0.9rem;
  color: #0f172a;
}

.btn-primary {
  align-self: flex-start;
  padding: 10px 18px;
  border-radius: 8px;
  font-weight: 700;
  background: #0f766e;
  color: #ffffff;
  border: none;
  cursor: pointer;
}

.sep {
  margin: 24px 0;
  border: none;
  border-top: 1px solid #e2e8f0;
}

.gdpr-danger-zone {
  background: #fef2f2;
  border: 1px solid #fecaca;
  border-radius: 10px;
  padding: 16px;

  h2 {
    margin: 0 0 6px;
    font-size: 1.05rem;
    color: #991b1b;
  }

  p {
    margin: 0 0 12px;
    font-size: 0.88rem;
    color: #7f1d1d;
  }
}

.gdpr-controls {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;

  input {
    padding: 8px 11px;
    border: 1px solid #fca5a5;
    border-radius: 8px;
    font-size: 0.9rem;
  }
}

.btn-danger {
  padding: 9px 14px;
  border-radius: 8px;
  background: #dc2626;
  color: #ffffff;
  font-weight: 700;
  border: none;
  cursor: pointer;

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
}

.alert-error {
  background: #fef2f2;
  border: 1px solid #fca5a5;
  color: #991b1b;
  padding: 10px 12px;
  border-radius: 8px;
  margin-bottom: 14px;
}

.alert-success {
  background: #ecfdf5;
  border: 1px solid #a7f3d0;
  color: #065f46;
  padding: 10px 12px;
  border-radius: 8px;
  margin-bottom: 14px;
}
</style>