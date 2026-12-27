<script setup lang="ts">
import { formatDateRange } from "@/utils/dateFormatter";
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { httpClient } from "@/services/httpClient";
import { useAuthStore } from "@/stores/auth.store";
import { useExploreStore } from "@/stores/explore.store";
import type { EventSummary, FavoriteEventsResponse, UserRole } from "@/types/api.types";

const authStore = useAuthStore();
const exploreStore = useExploreStore();
const router = useRouter();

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
const selectedCategories = ref<string[]>([]);
const favoriteEvents = ref<EventSummary[]>([]);
const addCreator = ref<boolean>(false);
const addLandlord = ref<boolean>(false);

const phoneInputRef = ref<HTMLInputElement | null>(null);
const orgInputRef = ref<HTMLInputElement | null>(null);
const vatInputRef = ref<HTMLInputElement | null>(null);

const successMessage = ref<string | null>(null);
const validationError = ref<string | null>(null);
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

async function loadFavorites(): Promise<void> {
  try {
    const resp = await httpClient.get<FavoriteEventsResponse>("/api/v1/users/me/favorites");
    favoriteEvents.value = resp.data;
  } catch {
    favoriteEvents.value = [];
  }
}

async function handleRemoveFavorite(eventId: string): Promise<void> {
  await authStore.toggleFavoriteEvent(eventId);
  await loadFavorites();
}

onMounted(async () => {
  await authStore.fetchMe();
  syncFormFromUser();
  await loadFavorites();
});

async function handleSaveProfile(): Promise<void> {
  successMessage.value = null;
  validationError.value = null;

  if (firstMissingField.value) {
    validationError.value = "Completa i campi evidenziati per attivare i ruoli selezionati.";
    focusField(firstMissingField.value);
    return;
  }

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
    preferredCategories: selectedCategories.value,
    ...(rolesToAdd.length > 0 ? { addRoles: rolesToAdd } : {})
  });

  syncFormFromUser();
  await exploreStore.fetchExploreData();
  successMessage.value = "Profilo, interessi e ruoli aggiornati con successo.";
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
  <div class="mx-auto" style="max-width: 820px" data-testid="account-settings-page">
    <section v-if="authStore.user" class="tv-card p-4 p-md-5">
      <div class="pb-3 mb-4 border-bottom">
        <h1 class="h3 fw-bold mb-1">Impostazioni Account & Profilo</h1>
        <p class="text-secondary small mb-0">
          Email registrata: <strong class="text-dark">{{ authStore.user.email }}</strong> •
          Ruoli attivi: <strong class="text-primary">{{ authStore.activeRoles.join(", ") }}</strong>
        </p>
      </div>

      <div v-if="authStore.errorMessage" class="alert alert-danger py-2 px-3 small" role="alert">
        {{ authStore.errorMessage }}
      </div>
      <div v-if="validationError" class="alert alert-warning py-2 px-3 small" role="alert" data-testid="role-validation-alert">
        <i class="bi bi-exclamation-triangle-fill me-1" aria-hidden="true" />
        {{ validationError }}
      </div>
      <div v-if="successMessage" class="alert alert-success py-2 px-3 small" role="status">
        {{ successMessage }}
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
              Codice Fiscale / Partita IVA
            </label>
            <input
              id="acc-vat"
              ref="vatInputRef"
              v-model="vatOrTaxCode"
              type="text"
              class="form-control"
              :class="{ 'is-invalid': isVatMissingForLandlord || isCreatorInfoMissing }"
              placeholder="Es. IT01234567890"
            />
            <div v-if="isVatMissingForLandlord" class="invalid-feedback">
              Richiesto per attivare il ruolo Proprietario.
            </div>
            <div v-else-if="isCreatorInfoMissing" class="invalid-feedback">
              Richiesto per Creatore (in alternativa a Organizzazione / Brand).
            </div>
          </div>
        </div>

        <div>
          <label for="acc-avatar" class="form-label small fw-semibold mb-1">URL Avatar</label>
          <input
            id="acc-avatar"
            v-model="avatarUrl"
            type="url"
            class="form-control"
            placeholder="https://..."
          />
        </div>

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
              class="btn btn-sm rounded-pill"
              :class="selectedCategories.includes(cat) ? 'btn-primary' : 'btn-outline-secondary'"
              @click="toggleCategory(cat)"
            >
              {{ selectedCategories.includes(cat) ? "✓ " : "+ " }}{{ cat }}
            </button>
          </div>
        </div>

        <div
          v-if="!authStore.hasRole('CREATOR') || !authStore.hasRole('LANDLORD')"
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

      <section class="mb-4" data-testid="saved-favorites-section">
        <h2 class="h6 fw-bold mb-2">
          <i class="bi bi-heart-fill text-danger me-1" aria-hidden="true" />
          I Miei Pop-Up Store Preferiti ({{ favoriteEvents.length }})
        </h2>
        <p v-if="favoriteEvents.length === 0" class="small text-secondary mb-0">
          Non hai ancora salvato alcun evento. Esplora la mappa o il catalogo per aggiungerli!
        </p>
        <div v-else class="d-flex flex-column gap-2">
          <div
            v-for="fav in favoriteEvents"
            :key="fav.id"
            class="bg-light border rounded-3 p-3 d-flex flex-wrap justify-content-between align-items-center gap-2"
          >
            <div>
              <div class="fw-bold">{{ fav.title }}</div>
              <div class="small text-secondary">{{ fav.category }} • {{ fav.address }} ({{ formatDateRange(fav.startDate, fav.endDate) }})</div>
            </div>
            <div class="d-flex gap-2">
              <RouterLink :to="`/events/${fav.id}`" class="btn btn-sm btn-outline-primary">Apri</RouterLink>
              <button type="button" class="btn btn-sm btn-outline-danger" @click="handleRemoveFavorite(fav.id)">Rimuovi</button>
            </div>
          </div>
        </div>
      </section>

      <hr class="my-4" />

      <section
        class="bg-danger-subtle border border-danger-subtle rounded-4 p-3 p-md-4"
        aria-label="Diritto all'oblio GDPR"
      >
        <h2 class="h6 fw-bold text-danger mb-1">
          <i class="bi bi-shield-exclamation me-1" aria-hidden="true" />
          Diritto all'Oblio & Cancellazione Account (GDPR)
        </h2>
        <p class="small text-danger-emphasis mb-3">
          L'eliminazione rimuove irreversibilmente tutti i tuoi dati personali identificativi
          (email, nome, telefono, codice fiscale), mantenendo anonimizzati gli eventuali
          contratti storici già conclusi.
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
      </section>
    </section>
  </div>
</template>