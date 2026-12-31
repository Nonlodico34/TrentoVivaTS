<script setup lang="ts">
import { getUserRoleLabel } from "@/utils/statusLabels";
import { computed, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import AvatarUrlField from "@/components/common/AvatarUrlField.vue";
import UserAvatar from "@/components/common/UserAvatar.vue";
import { useAuthStore } from "@/stores/auth.store";
import { isValidAvatarUrl } from "@/utils/avatar";
import { useExploreStore } from "@/stores/explore.store";
import { useToastStore } from "@/stores/toast.store";
import type { UserRole } from "@/types/api.types";

const authStore = useAuthStore();
const exploreStore = useExploreStore();
const router = useRouter();

const isInstitutionalAccount = computed<boolean>(() => authStore.hasRole("ADMIN") || authStore.hasRole("PUBLIC_ENTITY"));

const availableCategories = [
  "Design & Artigianato",
  "Moda & Accessori",
  "Enogastronomia Locale",
  "Arte & Fotografia",
  "Tecnologia & Innovazione",
  "Cultura & Editoria"
];

const fullName = ref<string>("");
const phone = ref<string>("");
const avatarUrl = ref<string>("");
const bio = ref<string>("");
const organizationName = ref<string>("");
const vatOrTaxCode = ref<string>("");
const vatNumber = ref<string>("");
const fiscalAddress = ref<string>("");
const fiscalCountry = ref<string>("IT");
const iban = ref<string>("");
const selectedCategories = ref<string[]>([]);
const addCreator = ref<boolean>(false);
const addLandlord = ref<boolean>(false);

const phoneInputRef = ref<HTMLInputElement | null>(null);
const orgInputRef = ref<HTMLInputElement | null>(null);
const vatInputRef = ref<HTMLInputElement | null>(null);

const toastStore = useToastStore();
const successMessage = ref<string | null>(null);
const validationError = ref<string | null>(null);

watch(successMessage, (msg) => {
  if (!msg) return;
  toastStore.success(msg);
  successMessage.value = null;
});

watch(validationError, (msg) => {
  if (!msg) return;
  toastStore.warning(msg);
  validationError.value = null;
});
const confirmGdprText = ref<string>("");

const hasPhone = computed<boolean>(() => phone.value.trim().length > 0);
const hasOrg = computed<boolean>(() => organizationName.value.trim().length > 0);
const hasVat = computed<boolean>(() => vatOrTaxCode.value.trim().length > 0);

const creatorReady = computed<boolean>(() => hasOrg.value || hasVat.value);
const landlordReady = computed<boolean>(() => hasPhone.value && hasVat.value);

const isPhoneMissing = computed<boolean>(
  () => addLandlord.value && !authStore.hasRole("LANDLORD") && !hasPhone.value
);

const isVatMissingForLandlord = computed<boolean>(
  () => addLandlord.value && !authStore.hasRole("LANDLORD") && !hasVat.value
);

const isCreatorInfoMissing = computed<boolean>(
  () => addCreator.value && !authStore.hasRole("CREATOR") && !creatorReady.value
);

const firstMissingField = computed<"phone" | "org" | "vat" | null>(() => {
  if (isPhoneMissing.value) return "phone";
  if (isVatMissingForLandlord.value) return "vat";
  if (isCreatorInfoMissing.value) return "org";
  return null;
});

watch(firstMissingField, (missing) => {
  if (!missing) {
    validationError.value = null;
  }
});

function focusField(field: "phone" | "org" | "vat"): void {
  const target =
    field === "phone"
      ? phoneInputRef.value
      : field === "org"
        ? orgInputRef.value
        : vatInputRef.value;
  if (!target) return;
  target.scrollIntoView({ behavior: "smooth", block: "center" });
  target.focus({ preventScroll: true });
}

function syncFormFromUser(): void {
  if (!authStore.user) return;
  fullName.value = authStore.user.fullName;
  phone.value = authStore.user.phone ?? "";
  avatarUrl.value = authStore.user.avatarUrl ?? "";
  bio.value = authStore.user.bio ?? "";
  organizationName.value = authStore.user.organizationName ?? "";
  vatOrTaxCode.value = authStore.user.vatOrTaxCode ?? "";
  vatNumber.value = authStore.user.vatNumber ?? "";
  fiscalAddress.value = authStore.user.fiscalAddress ?? "";
  fiscalCountry.value = authStore.user.fiscalCountry ?? "IT";
  iban.value = authStore.user.iban ?? "";
  selectedCategories.value = [...(authStore.user.preferredCategories ?? [])];
  addCreator.value = false;
  addLandlord.value = false;
}

function toggleCategory(category: string): void {
  if (selectedCategories.value.includes(category)) {
    selectedCategories.value = selectedCategories.value.filter((c) => c !== category);
  } else {
    selectedCategories.value = [...selectedCategories.value, category];
  }
}



onMounted(async () => {
  await authStore.fetchMe();
  syncFormFromUser();
});

async function handleSaveProfile(): Promise<void> {
  successMessage.value = null;
  validationError.value = null;

  if (firstMissingField.value) {
    validationError.value = "Completa i campi evidenziati per attivare i ruoli selezionati.";
    focusField(firstMissingField.value);
    return;
  }

  const trimmedAvatar = avatarUrl.value.trim();
  if (trimmedAvatar && !isValidAvatarUrl(trimmedAvatar)) {
    validationError.value = "L'URL Avatar deve essere un indirizzo http:// o https:// valido.";
    return;
  }

  const rolesToAdd: UserRole[] = [];
  if (!isInstitutionalAccount.value) {
    if (addCreator.value && !authStore.hasRole("CREATOR")) {
      rolesToAdd.push("CREATOR");
    }
    if (addLandlord.value && !authStore.hasRole("LANDLORD")) {
      rolesToAdd.push("LANDLORD");
    }
  }

  await authStore.updateProfile({
    fullName: fullName.value,
    ...(phone.value.trim() ? { phone: phone.value.trim() } : {}),
    ...(trimmedAvatar ? { avatarUrl: trimmedAvatar } : authStore.user?.avatarUrl ? { avatarUrl: "" } : {}),
    ...(bio.value.trim() ? { bio: bio.value.trim() } : {}),
    ...(organizationName.value.trim()
      ? { organizationName: organizationName.value.trim() }
      : {}),
    ...(vatOrTaxCode.value.trim() ? { vatOrTaxCode: vatOrTaxCode.value.trim() } : {}),
    ...(vatNumber.value.trim()
      ? { vatNumber: vatNumber.value.trim() }
      : authStore.user?.vatNumber
        ? { vatNumber: "" }
        : {}),
    ...(fiscalAddress.value.trim()
      ? { fiscalAddress: fiscalAddress.value.trim() }
      : authStore.user?.fiscalAddress
        ? { fiscalAddress: "" }
        : {}),
    ...(fiscalCountry.value.trim()
      ? { fiscalCountry: fiscalCountry.value.trim().toUpperCase() }
      : authStore.user?.fiscalCountry
        ? { fiscalCountry: "" }
        : {}),
    ...(iban.value.trim()
      ? { iban: iban.value.trim() }
      : authStore.user?.iban
        ? { iban: "" }
        : {}),
    preferredCategories: selectedCategories.value,
    ...(rolesToAdd.length > 0 ? { addRoles: rolesToAdd } : {})
  });

  syncFormFromUser();
  await exploreStore.fetchExploreData();
  successMessage.value = "Profilo, interessi e ruoli aggiornati con successo.";
}

const gdprErrorMessage = ref<string | null>(null);
const showOptionalDac7 = ref<boolean>(false);
const isDac7Relevant = computed<boolean>(() => {
  const userRoles = authStore.user?.roles ?? [];
  const isLandlord = userRoles.includes("LANDLORD") || addLandlord.value;
  const hasExistingDac7 = Boolean(
    authStore.user?.vatNumber || authStore.user?.fiscalAddress || authStore.user?.iban
  );
  return isLandlord || hasExistingDac7 || showOptionalDac7.value;
});

async function handleDeleteGdpr(): Promise<void> {
  if (confirmGdprText.value.trim().toUpperCase() !== "ELIMINA") {
    return;
  }
  gdprErrorMessage.value = null;
  try {
    await authStore.deleteAccountGdpr();
    await exploreStore.fetchExploreData();
    await router.push("/");
  } catch (err) {
    gdprErrorMessage.value =
      err instanceof Error
        ? err.message
        : authStore.errorMessage || "Impossibile completare l'eliminazione dell'account.";
  }
}
</script>

<template>
  <div class="mx-auto" style="max-width: 820px" data-testid="account-settings-page">
    <section v-if="authStore.user" class="tv-card p-4 p-md-5">
      <div class="pb-3 mb-4 border-bottom d-flex align-items-center gap-3">
        <UserAvatar
          :src="avatarUrl"
          :name="fullName || authStore.user.fullName"
          :size="60"
          data-testid="account-header-avatar"
        />
        <div class="min-w-0">
          <h1 class="h3 fw-bold mb-1">Impostazioni Account & Profilo</h1>
          <p class="text-secondary small mb-0">
            Email registrata: <strong class="text-dark">{{ authStore.user.email }}</strong> •
            Ruoli attivi: <strong class="text-primary">{{ authStore.activeRoles.map(getUserRoleLabel).join(", ") }}</strong>
          </p>
        </div>
      </div>

      <form class="d-flex flex-column gap-3" @submit.prevent="handleSaveProfile">
        <div class="row g-3">
          <div class="col-12 col-md-6">
            <label for="acc-fullname" class="form-label small fw-semibold mb-1">Nome Completo</label>
            <input
              id="acc-fullname"
              v-model="fullName"
              type="text"
              class="form-control"
              required
              minlength="2"
            />
          </div>

          <div class="col-12 col-md-6">
            <label for="acc-phone" class="form-label small fw-semibold mb-1">Telefono</label>
            <input
              id="acc-phone"
              ref="phoneInputRef"
              v-model="phone"
              type="tel"
              class="form-control"
              :class="{ 'is-invalid': isPhoneMissing }"
              placeholder="+39 0461 000000"
            />
            <div v-if="isPhoneMissing" class="invalid-feedback">
              Richiesto per attivare il ruolo Proprietario.
            </div>
          </div>

          <div class="col-12 col-md-6">
            <label for="acc-org" class="form-label small fw-semibold mb-1">Organizzazione / Brand</label>
            <input
              id="acc-org"
              ref="orgInputRef"
              v-model="organizationName"
              type="text"
              class="form-control"
              :class="{ 'is-invalid': isCreatorInfoMissing }"
              placeholder="Es. Bottega Ceramica Trento"
            />
            <div v-if="isCreatorInfoMissing" class="invalid-feedback">
              Richiesto per Creatore (in alternativa a CF / P.IVA).
            </div>
          </div>

          <div class="col-12 col-md-6">
            <label for="acc-vat" class="form-label small fw-semibold mb-1">
              Codice Fiscale <span class="text-secondary fw-normal">(o P.IVA se società)</span>
            </label>
            <input
              id="acc-vat"
              ref="vatInputRef"
              v-model="vatOrTaxCode"
              type="text"
              class="form-control text-uppercase"
              :class="{ 'is-invalid': isVatMissingForLandlord || isCreatorInfoMissing }"
              placeholder="Es. RSSMRA85M01L378Z"
            />
            <div v-if="isVatMissingForLandlord" class="invalid-feedback">
              Richiesto per attivare il ruolo Proprietario.
            </div>
            <div v-else-if="isCreatorInfoMissing" class="invalid-feedback">
              Richiesto per Creatore (in alternativa a Organizzazione / Brand).
            </div>
          </div>
        </div>

        <div v-if="!isDac7Relevant" class="d-flex justify-content-between align-items-center border rounded-3 px-3 py-2 bg-light-subtle">
          <span class="small text-secondary">
            Dati fiscali e IBAN (DAC7) necessari solo per i Proprietari che affittano locali.
          </span>
          <button
            type="button"
            class="btn btn-sm btn-outline-secondary"
            @click="showOptionalDac7 = true"
          >
            Compila comunque
          </button>
        </div>

        <div v-else class="border rounded-3 p-3 bg-light-subtle" data-testid="dac7-section">
          <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
            <div>
              <h3 class="h6 fw-bold mb-0">Dati fiscali e pagamento (Direttiva DAC7)</h3>
              <p class="small text-secondary mb-0">
                Dati privati mai esposti nel profilo pubblico, necessari per la rendicontazione dei locatori.
              </p>
            </div>
            <span
              v-if="authStore.user?.dac7Compliance"
              class="badge"
              :class="authStore.user.dac7Compliance.isComplete ? 'text-bg-success' : 'text-bg-warning'"
              data-testid="dac7-status-badge"
            >
              {{ authStore.user.dac7Compliance.isComplete ? "Completo" : "Incompleto" }}
            </span>
          </div>

          <div
            v-if="authStore.user?.dac7Compliance && authStore.user.dac7Compliance.warnings.length > 0"
            class="alert alert-warning py-2 px-3 small mb-3"
            role="alert"
          >
            <div v-for="(warning, idx) in authStore.user.dac7Compliance.warnings" :key="idx">
              {{ warning }}
            </div>
          </div>

          <div class="row g-3">
            <div class="col-12 col-md-4">
              <label for="acc-vat-number" class="form-label small fw-semibold mb-1">
                Partita IVA (opzionale)
              </label>
              <input
                id="acc-vat-number"
                v-model="vatNumber"
                type="text"
                maxlength="20"
                class="form-control"
                placeholder="Es. IT01234567897"
                data-testid="acc-vat-number"
              />
            </div>

            <div class="col-12 col-md-2">
              <label for="acc-fiscal-country" class="form-label small fw-semibold mb-1">
                Paese
              </label>
              <input
                id="acc-fiscal-country"
                v-model="fiscalCountry"
                type="text"
                maxlength="2"
                class="form-control text-uppercase"
                placeholder="IT"
                data-testid="acc-fiscal-country"
              />
            </div>

            <div class="col-12 col-md-6">
              <label for="acc-iban" class="form-label small fw-semibold mb-1">
                IBAN conto accredito
              </label>
              <input
                id="acc-iban"
                v-model="iban"
                type="text"
                maxlength="42"
                class="form-control text-uppercase"
                placeholder="Es. IT60 X054 2811 1010 0000 0123 456"
                data-testid="acc-iban"
              />
            </div>

            <div class="col-12">
              <label for="acc-fiscal-address" class="form-label small fw-semibold mb-1">
                Indirizzo di residenza / sede legale
              </label>
              <input
                id="acc-fiscal-address"
                v-model="fiscalAddress"
                type="text"
                maxlength="250"
                class="form-control"
                placeholder="Es. Via Belenzani 20, 38122 Trento (TN)"
                data-testid="acc-fiscal-address"
              />
            </div>
          </div>
        </div>

        <AvatarUrlField
          v-model="avatarUrl"
          input-id="acc-avatar"
          :name="fullName || authStore.user.fullName"
          label="URL Avatar"
          test-id="acc-avatar"
        />

        <div>
          <label for="acc-bio" class="form-label small fw-semibold mb-1">Bio professionale</label>
          <textarea
            id="acc-bio"
            v-model="bio"
            rows="3"
            maxlength="500"
            class="form-control"
          ></textarea>
        </div>

        <div class="bg-light border rounded-4 p-3 p-md-4" data-testid="preferred-categories-box">
          <h2 class="h6 fw-bold mb-1">Categorie Pop-Up Preferite (Consigli Personalizzati)</h2>
          <p class="small text-secondary mb-2">
            Seleziona i temi che ti interessano per ricevere consigli prioritari in catalogo.
          </p>
          <div class="d-flex flex-wrap gap-2">
            <button
              v-for="cat in availableCategories"
              :key="cat"
              type="button"
              class="tv-check-chip"
              :class="{ 'tv-check-chip--checked': selectedCategories.includes(cat) }"
              :aria-pressed="selectedCategories.includes(cat)"
              @click="toggleCategory(cat)"
            >
              <i
                class="bi"
                :class="selectedCategories.includes(cat) ? 'bi-check-square-fill text-primary' : 'bi-square text-secondary'"
                aria-hidden="true"
              />
              <span>{{ cat }}</span>
            </button>
          </div>
        </div>

        <div
          v-if="isInstitutionalAccount"
          id="roles"
          class="bg-light border rounded-4 p-3 p-md-4 d-flex align-items-start gap-2"
          data-testid="institutional-roles-notice"
        >
          <i class="bi bi-shield-lock text-primary mt-1 flex-shrink-0" aria-hidden="true" />
          <div class="small text-secondary">
            <strong class="text-dark d-block mb-1">Account istituzionale</strong>
            I profili <strong>Admin</strong> ed <strong>Ente Pubblico</strong> sono assegnati internamente da database e non possono attivare i ruoli Creatore o Proprietario.
          </div>
        </div>

        <div
          v-if="!isInstitutionalAccount && (!authStore.hasRole('CREATOR') || !authStore.hasRole('LANDLORD'))"
          id="roles"
          class="bg-light border rounded-4 p-3 p-md-4 d-flex flex-column gap-3"
        >
          <h2 class="h6 fw-bold text-primary mb-0">Attiva ruoli operativi aggiuntivi</h2>

          <!-- Card Creatore -->
          <div
            v-if="!authStore.hasRole('CREATOR')"
            class="bg-white rounded-3 border p-3"
            :class="addCreator && !creatorReady ? 'border-warning' : addCreator && creatorReady ? 'border-success' : ''"
          >
            <label class="d-flex align-items-start gap-2 mb-0" style="cursor: pointer">
              <input
                v-model="addCreator"
                type="checkbox"
                class="form-check-input mt-1 flex-shrink-0"
                data-testid="upgrade-creator-checkbox"
              />
              <div class="flex-grow-1">
                <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
                  <span class="fw-semibold text-dark">Creatore</span>
                  <span v-if="creatorReady" class="small text-success fw-semibold">
                    <i class="bi bi-check-circle-fill me-1" aria-hidden="true" />Pronto
                  </span>
                </div>
                <div class="small text-secondary">
                  Esplora i locali sfitti e prenota spazi per i tuoi pop-up store.
                </div>
              </div>
            </label>

            <div
              v-if="!creatorReady"
              class="ps-4 pt-2 mt-2 border-top small d-flex flex-wrap align-items-center justify-content-between gap-2"
            >
              <span class="text-secondary">
                <i class="bi bi-exclamation-circle text-warning-emphasis me-1" aria-hidden="true" />
                Manca <strong>Organizzazione / Brand</strong> oppure <strong>CF / P.IVA</strong>
              </span>
              <div class="d-flex gap-2">
                <button
                  type="button"
                  class="btn btn-link btn-sm p-0 text-decoration-none fw-semibold"
                  @click="focusField('org')"
                >
                  Brand →
                </button>
                <span class="text-secondary">·</span>
                <button
                  type="button"
                  class="btn btn-link btn-sm p-0 text-decoration-none fw-semibold"
                  @click="focusField('vat')"
                >
                  CF/P.IVA →
                </button>
              </div>
            </div>
          </div>

          <!-- Card Proprietario -->
          <div
            v-if="!authStore.hasRole('LANDLORD')"
            class="bg-white rounded-3 border p-3"
            :class="addLandlord && !landlordReady ? 'border-danger' : addLandlord && landlordReady ? 'border-success' : ''"
          >
            <label class="d-flex align-items-start gap-2 mb-0" style="cursor: pointer">
              <input
                v-model="addLandlord"
                type="checkbox"
                class="form-check-input mt-1 flex-shrink-0"
                data-testid="upgrade-landlord-checkbox"
              />
              <div class="flex-grow-1">
                <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
                  <span class="fw-semibold text-dark">Proprietario</span>
                  <span v-if="landlordReady" class="small text-success fw-semibold">
                    <i class="bi bi-check-circle-fill me-1" aria-hidden="true" />Pronto
                  </span>
                </div>
                <div class="small text-secondary">
                  Pubblica i tuoi locali sfitti e gestisci prenotazioni e contratti.
                </div>
              </div>
            </label>

            <div
              v-if="!landlordReady"
              class="ps-4 pt-2 mt-2 border-top small d-flex flex-column gap-1"
            >
              <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
                <span :class="hasPhone ? 'text-success' : 'text-secondary'">
                  <i
                    class="bi me-1"
                    :class="hasPhone ? 'bi-check-lg text-success' : 'bi-x-circle text-danger'"
                    aria-hidden="true"
                  />
                  <strong>Telefono</strong>
                </span>
                <button
                  v-if="!hasPhone"
                  type="button"
                  class="btn btn-link btn-sm p-0 text-decoration-none fw-semibold"
                  @click="focusField('phone')"
                >
                  Compila →
                </button>
              </div>

              <div class="d-flex flex-wrap align-items-center justify-content-between gap-2">
                <span :class="hasVat ? 'text-success' : 'text-secondary'">
                  <i
                    class="bi me-1"
                    :class="hasVat ? 'bi-check-lg text-success' : 'bi-x-circle text-danger'"
                    aria-hidden="true"
                  />
                  <strong>Codice Fiscale / Partita IVA</strong>
                </span>
                <button
                  v-if="!hasVat"
                  type="button"
                  class="btn btn-link btn-sm p-0 text-decoration-none fw-semibold"
                  @click="focusField('vat')"
                >
                  Compila →
                </button>
              </div>
            </div>
          </div>
        </div>

        <div>
          <button type="submit" class="btn btn-primary fw-semibold px-4" :disabled="authStore.loading">
            <i class="bi bi-check2-circle me-1" aria-hidden="true" /> Salva modifiche profilo
          </button>
        </div>
      </form>

      <hr class="my-4" />

      <section
        class="bg-light border rounded-4 p-3 p-md-4 mb-3"
        aria-label="Documenti legali"
      >
        <h2 class="h6 fw-bold mb-1">
          <i class="bi bi-file-earmark-text me-1 text-secondary" aria-hidden="true" />
          Documenti legali e trasparenza
        </h2>
        <p class="small text-secondary mb-2">
          Consulta in qualsiasi momento le condizioni d'uso della piattaforma e l'informativa sul
          trattamento dei dati personali e fiscali (GDPR e DAC7).
        </p>
        <div class="d-flex flex-wrap gap-2">
          <RouterLink
            to="/termini"
            class="btn btn-sm btn-outline-secondary"
            data-testid="profile-terms-link"
          >
            Termini e Condizioni
          </RouterLink>
          <RouterLink
            to="/privacy"
            class="btn btn-sm btn-outline-secondary"
            data-testid="profile-privacy-link"
          >
            Informativa Privacy & DAC7
          </RouterLink>
        </div>
      </section>

      <section
        class="bg-danger-subtle border border-danger-subtle rounded-4 p-3 p-md-4"
        aria-label="Diritto all'oblio GDPR"
      >
        <h2 class="h6 fw-bold text-danger mb-1">
          <i class="bi bi-shield-exclamation me-1" aria-hidden="true" />
          Diritto all'Oblio & Cancellazione Account (GDPR)
        </h2>
        <p class="small text-danger-emphasis mb-3">
          L'eliminazione anonimizza irreversibilmente il tuo profilo e rimuove i dati identificativi
          (email, nome, telefono, avatar). Gli eventuali dati fiscali e l'IBAN necessari per obblighi
          di legge (DAC7 / conservazione 10 anni) vengono archiviati separatamente in modo protetto,
          scollegati dal profilo pubblico.
        </p>
        <div class="d-flex flex-wrap gap-2">
          <input
            v-model="confirmGdprText"
            type="text"
            class="form-control border-danger-subtle"
            style="max-width: 260px"
            placeholder="Scrivi ELIMINA per confermare"
            data-testid="gdpr-confirm-input"
          />
          <button
            type="button"
            class="btn btn-danger fw-semibold"
            data-testid="gdpr-delete-btn"
            :disabled="confirmGdprText.trim().toUpperCase() !== 'ELIMINA' || authStore.loading"
            @click="handleDeleteGdpr"
          >
            Elimina e anonimizza account
          </button>
        </div>
        <div
          v-if="gdprErrorMessage"
          class="alert alert-danger border-danger-subtle small mt-3 mb-0"
          role="alert"
          data-testid="gdpr-error-alert"
        >
          <i class="bi bi-exclamation-triangle-fill me-1" aria-hidden="true" />
          {{ gdprErrorMessage }}
        </div>
      </section>
    </section>
  </div>
</template>