<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { RouterLink, useRouter } from "vue-router";
import AvatarUrlField from "@/components/common/AvatarUrlField.vue";
import LogoTrentoViva from "@/components/common/LogoTrentoViva.vue";
import { isValidAvatarUrl } from "@/utils/avatar";
import { useAuthStore } from "@/stores/auth.store";
import { useExploreStore } from "@/stores/explore.store";
import { useToastStore } from "@/stores/toast.store";
import type { UserRole } from "@/types/api.types";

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
const toastStore = useToastStore();
const router = useRouter();

const isGoogleCompletionStep = ref<boolean>(false);

const fullName = ref<string>("");
const email = ref<string>("");
const avatarUrl = ref<string>("");
const avatarError = ref<string | null>(null);
const password = ref<string>("");
const wantCreator = ref<boolean>(false);
const wantLandlord = ref<boolean>(false);
const phone = ref<string>("");
const organizationName = ref<string>("");
const vatOrTaxCode = ref<string>("");

const googleButtonContainer = ref<HTMLElement | null>(null);
const googleLoadError = ref<string | null>(null);

watch(avatarError, (msg) => {
  if (!msg) return;
  toastStore.warning(msg);
  avatarError.value = null;
});

watch(googleLoadError, (msg) => {
  if (!msg) return;
  toastStore.error(msg);
  googleLoadError.value = null;
});
const googleClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim() ?? "";
let gsiPollTimer: number | null = null;

const selectedRoles = computed<UserRole[]>(() => {
  const roles: UserRole[] = ["CITIZEN"];
  if (wantCreator.value) roles.push("CREATOR");
  if (wantLandlord.value) roles.push("LANDLORD");
  return roles;
});

function prefillFromGoogleUser(): void {
  const current = authStore.user;
  if (!current) return;

  if (!fullName.value.trim() && current.fullName) {
    fullName.value = current.fullName;
  }
  email.value = current.email ?? email.value;
  avatarUrl.value = current.avatarUrl ?? "";
  avatarError.value = null;

  const userRoles = Array.isArray(current.roles) ? current.roles : [current.role];
  if (!wantCreator.value && userRoles.includes("CREATOR")) {
    wantCreator.value = true;
  }
  if (!wantLandlord.value && userRoles.includes("LANDLORD")) {
    wantLandlord.value = true;
  }

  if (!phone.value.trim() && current.phone) {
    phone.value = current.phone;
  }
  if (!organizationName.value.trim() && current.organizationName) {
    organizationName.value = current.organizationName;
  }
  if (!vatOrTaxCode.value.trim() && current.vatOrTaxCode) {
    vatOrTaxCode.value = current.vatOrTaxCode;
  }
}

async function handleSubmit(): Promise<void> {
  if (isGoogleCompletionStep.value) {
    avatarError.value = null;
    const trimmedAvatar = avatarUrl.value.trim();
    if (trimmedAvatar && !isValidAvatarUrl(trimmedAvatar)) {
      avatarError.value = "L'URL Avatar deve essere un indirizzo http:// o https:// valido.";
      return;
    }
    await authStore.updateProfile({
      fullName: fullName.value.trim(),
      addRoles: selectedRoles.value,
      ...(trimmedAvatar
        ? { avatarUrl: trimmedAvatar }
        : authStore.user?.avatarUrl
          ? { avatarUrl: "" }
          : {}),
      ...(phone.value.trim() ? { phone: phone.value.trim() } : {}),
      ...(organizationName.value.trim()
        ? { organizationName: organizationName.value.trim() }
        : {}),
      ...(vatOrTaxCode.value.trim() ? { vatOrTaxCode: vatOrTaxCode.value.trim() } : {})
    });
    await exploreStore.fetchExploreData();
    await router.push("/");
    return;
  }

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

async function handleGoogleCredential(idToken: string): Promise<void> {
  const session = await authStore.loginWithGoogle(idToken, selectedRoles.value);
  if (session.isNewUser === false) {
    await exploreStore.fetchExploreData();
    await router.push("/");
    return;
  }
  prefillFromGoogleUser();
  isGoogleCompletionStep.value = true;
}

function initGoogleSignUp(): boolean {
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

  const containerWidth = googleButtonContainer.value.clientWidth || 320;
  googleId.renderButton(googleButtonContainer.value, {
    theme: "outline",
    size: "large",
    width: Math.min(350, Math.max(220, Math.floor(containerWidth))),
    text: "signup_with",
    locale: "it"
  });
  return true;
}

onMounted(() => {
  if (!googleClientId) {
    return;
  }
  if (initGoogleSignUp()) {
    return;
  }
  let attempts = 0;
  gsiPollTimer = window.setInterval(() => {
    attempts += 1;
    if (initGoogleSignUp()) {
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
    class="min-vh-100 d-flex flex-column align-items-center p-3 p-md-4"
    data-testid="register-page"
  >
    <div class="mt-auto mb-3">
      <RouterLink to="/" class="text-decoration-none">
        <LogoTrentoViva :size="44" />
      </RouterLink>
    </div>

    <section class="tv-card p-4 p-md-5 w-100" style="max-width: 450px">
      <template v-if="!isGoogleCompletionStep">
        <h1 class="h3 fw-bold mb-1">Crea un account</h1>
        <p class="text-secondary small mb-4">
          Registrati con Google oppure compila i campi qui sotto.
        </p>
      </template>
      <template v-else>
        <h1 class="h3 fw-bold mb-1">Completa il profilo</h1>
        <p class="text-secondary small mb-4">
          Account Google collegato. Controlla o completa i tuoi dati prima di continuare.
        </p>
      </template>


      <template v-if="!isGoogleCompletionStep">
        <div
          v-if="googleClientId"
          class="d-flex flex-column align-items-center mb-3"
          data-testid="google-register-btn"
        >
          <div ref="googleButtonContainer" class="d-flex justify-content-center w-100" />

        </div>

        <div v-if="googleClientId" class="text-center text-secondary small mb-3">
          oppure con email
        </div>
      </template>

      <form class="d-flex flex-column gap-3" @submit.prevent="handleSubmit">
        <AvatarUrlField
          v-if="isGoogleCompletionStep"
          v-model="avatarUrl"
          input-id="reg-avatar"
          :name="fullName"
          label="Foto profilo (URL Avatar)"
          hint="Importata da Google: puoi modificarla o rimuoverla."
          test-id="reg-avatar"
        />

        <div>
          <label for="reg-fullname" class="form-label small fw-semibold mb-1">Nome e Cognome</label>
          <input
            id="reg-fullname"
            v-model="fullName"
            type="text"
            class="form-control"
            required
            minlength="2"
            autocomplete="name"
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
            :disabled="isGoogleCompletionStep"
            autocomplete="email"
            placeholder="chiara@esempio.it"
          />
        </div>

        <div v-if="!isGoogleCompletionStep">
          <label for="reg-password" class="form-label small fw-semibold mb-1">Password</label>
          <input
            id="reg-password"
            v-model="password"
            type="password"
            class="form-control"
            required
            minlength="8"
            autocomplete="new-password"
            placeholder="Min. 8 caratteri, maiuscola, minuscola e numero"
          />
        </div>

        <div class="pt-1">
          <div class="small fw-semibold text-secondary mb-2">Vuoi anche (opzionale):</div>
          <div class="d-flex gap-3 flex-wrap small">
            <label class="form-check-label d-flex align-items-center gap-2" style="cursor: pointer">
              <input
                v-model="wantCreator"
                type="checkbox"
                class="form-check-input mt-0"
                data-testid="role-creator-checkbox"
              />
              <span>Prenotare locali</span>
            </label>
            <label class="form-check-label d-flex align-items-center gap-2" style="cursor: pointer">
              <input
                v-model="wantLandlord"
                type="checkbox"
                class="form-check-input mt-0"
                data-testid="role-landlord-checkbox"
              />
              <span>Affittare un locale</span>
            </label>
          </div>
        </div>

        <div
          v-if="wantCreator || wantLandlord"
          class="bg-light border rounded-3 p-3 d-flex flex-column gap-2"
        >
          <div>
            <label for="reg-phone" class="form-label small fw-semibold mb-1">
              Telefono {{ wantLandlord ? "*" : "" }}
            </label>
            <input
              id="reg-phone"
              v-model="phone"
              type="tel"
              class="form-control form-control-sm"
              :required="wantLandlord"
              placeholder="+39 0461 123456"
            />
          </div>

          <div>
            <label for="reg-org" class="form-label small fw-semibold mb-1">Attività / Brand</label>
            <input
              id="reg-org"
              v-model="organizationName"
              type="text"
              class="form-control form-control-sm"
              placeholder="Atelier Dolomiti Design"
            />
          </div>

          <div>
            <label for="reg-vat" class="form-label small fw-semibold mb-1">
              CF / Partita IVA {{ wantLandlord ? "*" : "" }}
            </label>
            <input
              id="reg-vat"
              v-model="vatOrTaxCode"
              type="text"
              class="form-control form-control-sm"
              :required="wantLandlord"
              placeholder="02548910224"
            />
          </div>
        </div>

        <p class="small text-secondary text-center mb-0 mt-1">
          Continuando confermi di aver preso visione dei
          <RouterLink to="/termini" class="text-primary fw-semibold text-decoration-none">Termini e Condizioni</RouterLink>
          e dell'
          <RouterLink to="/privacy" class="text-primary fw-semibold text-decoration-none">Informativa Privacy & DAC7</RouterLink>.
        </p>

        <button
          type="submit"
          class="btn btn-primary w-100 fw-semibold py-2 mt-1"
          :disabled="authStore.loading"
        >
          <template v-if="isGoogleCompletionStep">
            {{ authStore.loading ? "Salvataggio in corso..." : "Conferma e continua" }}
          </template>
          <template v-else>
            {{ authStore.loading ? "Registrazione in corso..." : "Crea account" }}
          </template>
        </button>
      </form>

      <p v-if="!isGoogleCompletionStep" class="text-center small text-secondary mt-4 mb-0">
        Hai già un account?
        <RouterLink to="/login" class="text-primary fw-bold text-decoration-none">Accedi</RouterLink>
      </p>
    </section>

    <div class="mt-3 mb-auto">
      <RouterLink to="/" class="small text-secondary text-decoration-none">
        <i class="bi bi-arrow-left me-1" aria-hidden="true" /> Torna alla mappa di Trento
      </RouterLink>
    </div>
  </div>
</template>


