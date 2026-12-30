<script setup lang="ts">
import { getUserRoleLabel } from "@/utils/statusLabels";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import LogoTrentoViva from "@/components/common/LogoTrentoViva.vue";
import UserAvatar from "@/components/common/UserAvatar.vue";
import NotificationCenter from "@/components/layout/NotificationCenter.vue";
import {
  getMobileTabItems,
  getNavigationSections,
  isMobileTabActive,
  isSubItemActive,
  resolveActiveSection
} from "@/config/navigation";
import { useAuthStore } from "@/stores/auth.store";
import { useExploreStore } from "@/stores/explore.store";
import type { UserRole } from "@/types/api.types";

const authStore = useAuthStore();
const exploreStore = useExploreStore();
const route = useRoute();
const router = useRouter();

const userMenuOpen = ref<boolean>(false);
const userMenuRef = ref<HTMLElement | null>(null);
const mainViewportRef = ref<HTMLElement | null>(null);



const sections = computed(() =>
  getNavigationSections(authStore.isAuthenticated, (role) => authStore.hasRole(role))
);

const mobileTabs = computed(() =>
  getMobileTabItems(authStore.isAuthenticated, (role) => authStore.hasRole(role))
);

const activeSection = computed(() => resolveActiveSection(sections.value, route.path));

const workspaceSubItems = computed(() =>
  activeSection.value && activeSection.value.items.length > 1 ? activeSection.value.items : []
);

const isFullWidthExploreRoute = computed(
  () => route.path === "/" || route.path === "/explore" || route.path === "/explore/list"
);
const isLandlordArea = computed(() => route.path.startsWith("/landlord"));
const isCreatorArea = computed(() => route.path.startsWith("/creator"));
const isAdminArea = computed(() => route.path.startsWith("/admin"));
const isMunicipalityArea = computed(() => route.path.startsWith("/municipality"));

const activeRoles = computed<UserRole[]>(() => {
  if (authStore.activeRoles.length > 0) return authStore.activeRoles;
  return authStore.user ? [authStore.user.role] : [];
});


const modeSwitchAction = computed<{ to: string; label: string; icon: string } | null>(() => {
  if (!authStore.isAuthenticated) {
    return { to: "/register", label: "Proponi un locale", icon: "bi-shop" };
  }
  if (isLandlordArea.value || isCreatorArea.value || isAdminArea.value || isMunicipalityArea.value) {
    return { to: "/", label: "Torna a Esplora", icon: "bi-compass" };
  }
  if (authStore.hasRole("ADMIN")) {
    return { to: "/admin/validation", label: "Area Admin", icon: "bi-shield-check" };
  }
  if (authStore.hasRole("PUBLIC_ENTITY")) {
    return { to: "/municipality/dashboard", label: "Osservatorio Comune", icon: "bi-bar-chart-line" };
  }
  if (authStore.hasRole("LANDLORD")) {
    return { to: "/landlord", label: "Area Proprietario", icon: "bi-shop" };
  }
  if (authStore.hasRole("CREATOR")) {
    return { to: "/creator/bookings", label: "Le mie prenotazioni", icon: "bi-bag-check" };
  }
  return { to: "/profile", label: "Diventa Creatore o Host", icon: "bi-plus-circle" };
});

watch(
  () => route.path,
  () => {
    userMenuOpen.value = false;
    if (mainViewportRef.value) {
      mainViewportRef.value.scrollTop = 0;
    }
  }
);

function handleSearchSubmit(): void {
  if (route.path !== "/" && route.path !== "/explore" && route.path !== "/explore/list") {
    void router.push("/");
  }
}

function handleDocumentClick(event: MouseEvent): void {
  if (!userMenuOpen.value || !userMenuRef.value) return;
  const target = event.target as Node | null;
  if (target && !userMenuRef.value.contains(target)) {
    userMenuOpen.value = false;
  }
}

onMounted(() => {
  document.addEventListener("click", handleDocumentClick);
});

onBeforeUnmount(() => {
  document.removeEventListener("click", handleDocumentClick);
});

async function handleLogout(): Promise<void> {
  userMenuOpen.value = false;
  authStore.logout();
  await exploreStore.fetchExploreData().catch(() => undefined);
  await router.push("/login");
}
</script>

<template>
  <div class="tv-app-viewport">
    <!-- Full-Width Fixed Header (outside scroll container) -->
    <header class="tv-topbar bg-white border-bottom">
      <div class="container-fluid px-2 px-sm-3 px-lg-4 h-100 d-flex align-items-center justify-content-between gap-2 gap-lg-3">
        <!-- Left: Brand -->
        <RouterLink
          class="navbar-brand mb-0 d-inline-flex align-items-center flex-shrink-0"
          to="/"
          @click="exploreStore.selectPin(null)"
        >
          <LogoTrentoViva :size="32" hide-text-on-mobile />
        </RouterLink>

        <!-- Center: Global Search Pill -->
        <form
          class="tv-search-pill flex-grow-1 mx-lg-auto"
          role="search"
          @submit.prevent="handleSearchSubmit"
        >
          <i class="bi bi-search text-secondary ms-2 ms-sm-3 flex-shrink-0 d-none d-sm-inline" aria-hidden="true" />
          <input
            v-model="exploreStore.searchQuery"
            type="search"
            class="tv-search-pill-input"
            :placeholder="
              exploreStore.canViewSpaces
                ? 'Cerca eventi, pop-up, locali...'
                : 'Cerca eventi, pop-up, vie...'
            "
            aria-label="Cerca sulla mappa di Trento"
          />
          <button
            v-if="exploreStore.searchQuery"
            type="button"
            class="btn btn-link btn-sm text-secondary text-decoration-none px-1 px-sm-2"
            aria-label="Cancella ricerca"
            @click="exploreStore.searchQuery = ''"
          >
            <i class="bi bi-x-lg" aria-hidden="true" />
          </button>
          <button
            type="submit"
            class="tv-search-pill-btn me-1 flex-shrink-0"
            aria-label="Avvia ricerca"
          >
            <i class="bi bi-search" aria-hidden="true" />
          </button>
        </form>

        <!-- Right: Contextual Mode Switch + Notifications + User Pill -->
        <div class="d-flex align-items-center gap-1 gap-sm-2 flex-shrink-0">
          <RouterLink
            v-if="modeSwitchAction"
            :to="modeSwitchAction.to"
            class="btn btn-sm rounded-3 d-none d-xl-inline-flex align-items-center gap-2 tv-mode-switch-btn"
          >
            <i class="bi" :class="modeSwitchAction.icon" aria-hidden="true" />
            <span>{{ modeSwitchAction.label }}</span>
          </RouterLink>

          <RouterLink
            v-if="authStore.isAuthenticated && authStore.user"
            to="/favorites"
            class="btn btn-sm position-relative d-none d-lg-inline-flex align-items-center justify-content-center"
            :class="route.path === '/favorites' ? 'btn-primary' : 'btn-light border'"
            aria-label="I miei preferiti"
            title="I miei preferiti"
            data-testid="nav-favorites-btn"
          >
            <i
              class="bi fs-6"
              :class="route.path === '/favorites' ? 'bi-heart-fill text-white' : 'bi-heart text-primary'"
              aria-hidden="true"
            />
            <span
              v-if="authStore.favoriteEventIds.length > 0"
              class="position-absolute top-0 start-100 translate-middle badge rounded-pill"
              :class="route.path === '/favorites' ? 'bg-dark text-white' : 'bg-primary text-white'"
              style="font-size: 0.65rem"
            >
              {{ authStore.favoriteEventIds.length }}
            </span>
          </RouterLink>

          <NotificationCenter v-if="authStore.isAuthenticated && authStore.user" />

          <!-- User Pill Menu -->
          <div ref="userMenuRef" class="position-relative">
            <button
              type="button"
              class="tv-user-pill"
              :aria-expanded="userMenuOpen"
              aria-label="Apri menu account e navigazione"
              data-testid="user-menu-toggle"
              @click.stop="userMenuOpen = !userMenuOpen"
            >
              <i class="bi bi-list fs-6 text-dark d-none d-sm-inline" aria-hidden="true" />
              <UserAvatar
                v-if="authStore.isAuthenticated && authStore.user"
                :src="authStore.user.avatarUrl"
                :name="authStore.user.fullName"
                :size="30"
                data-testid="header-user-avatar"
              />
              <i
                v-else
                class="bi bi-person-circle fs-5 text-secondary"
                aria-hidden="true"
              />
            </button>

            <div
              v-if="userMenuOpen"
              class="tv-card shadow-lg border position-absolute end-0 mt-2 py-2"
              style="min-width: 260px; max-width: calc(100vw - 1rem); z-index: 1060"
              data-testid="user-menu-dropdown"
            >
              <template v-if="authStore.isAuthenticated && authStore.user">
                <div class="px-3 py-2">
                  <div class="d-flex align-items-center gap-2 mb-2 min-w-0">
                    <UserAvatar
                      :src="authStore.user.avatarUrl"
                      :name="authStore.user.fullName"
                      :size="38"
                      data-testid="dropdown-user-avatar"
                    />
                    <div class="min-w-0">
                      <div class="fw-semibold text-truncate">{{ authStore.user.fullName }}</div>
                      <div class="small text-secondary text-truncate">{{ authStore.user.email }}</div>
                    </div>
                  </div>
                  <div class="d-flex flex-wrap gap-1" data-testid="active-role-badges">
                    <span
                      v-for="r in activeRoles"
                      :key="r"
                      class="tv-meta-tag tv-meta-tag--primary"
                    >
                      {{ getUserRoleLabel(r) }}
                    </span>
                  </div>
                </div>

                <hr class="my-1 opacity-25" />

                <RouterLink
                  class="dropdown-item px-3 py-2 d-flex align-items-center gap-2"
                  to="/"
                  data-testid="nav-section-explore"
                >
                  <i class="bi bi-map text-primary" aria-hidden="true" />
                  <span>Mappa di Trento</span>
                </RouterLink>

                <RouterLink
                  class="dropdown-item px-3 py-2 d-flex align-items-center gap-2"
                  to="/explore"
                >
                  <i class="bi bi-grid text-primary" aria-hidden="true" />
                  <span>Vista Griglia{{ exploreStore.canViewSpaces ? " & Locali" : "" }}</span>
                </RouterLink>

                <RouterLink
                  class="dropdown-item px-3 py-2 d-flex align-items-center justify-content-between gap-2"
                  to="/favorites"
                  data-testid="nav-favorites-link"
                >
                  <span class="d-inline-flex align-items-center gap-2">
                    <i class="bi bi-heart text-primary" aria-hidden="true" />
                    <span>Preferiti</span>
                  </span>
                  <span
                    v-if="authStore.favoriteEventIds.length > 0"
                    class="small fw-semibold text-secondary"
                  >
                    {{ authStore.favoriteEventIds.length }}
                  </span>
                </RouterLink>

                <RouterLink
                  v-if="authStore.hasRole('CREATOR')"
                  class="dropdown-item px-3 py-2 d-flex align-items-center gap-2"
                  to="/creator/bookings"
                  data-testid="nav-section-creator"
                >
                  <i class="bi bi-bag-check text-primary" aria-hidden="true" />
                  <span>Le Mie Prenotazioni</span>
                </RouterLink>


                <template
                  v-if="
                    authStore.hasRole('LANDLORD') ||
                    authStore.hasRole('ADMIN') ||
                    authStore.hasRole('PUBLIC_ENTITY')
                  "
                >
                  <hr class="my-1 opacity-25" />
                  <div class="px-3 pt-1 pb-1 small text-uppercase text-secondary fw-semibold" style="font-size: 0.7rem">
                    Aree operative
                  </div>

                  <RouterLink
                    v-if="authStore.hasRole('LANDLORD')"
                    class="dropdown-item px-3 py-2 d-flex align-items-center gap-2"
                    to="/landlord"
                    data-testid="nav-section-landlord"
                  >
                    <i class="bi bi-shop text-primary" aria-hidden="true" />
                    <span>Area Proprietario</span>
                  </RouterLink>

                  <RouterLink
                    v-if="authStore.hasRole('ADMIN')"
                    class="dropdown-item px-3 py-2 d-flex align-items-center gap-2"
                    to="/admin/validation"
                    data-testid="nav-section-admin"
                  >
                    <i class="bi bi-shield-check text-primary" aria-hidden="true" />
                    <span>Validazione Locali</span>
                  </RouterLink>

                  <RouterLink
                    v-if="authStore.hasRole('ADMIN')"
                    class="dropdown-item px-3 py-2 d-flex align-items-center gap-2"
                    to="/admin/events"
                    data-testid="nav-section-admin-events"
                  >
                    <i class="bi bi-calendar-event text-primary" aria-hidden="true" />
                    <span>Eventi Cittadini</span>
                  </RouterLink>

                  <RouterLink
                    v-if="authStore.hasRole('ADMIN')"
                    class="dropdown-item px-3 py-2 d-flex align-items-center gap-2"
                    to="/admin/moderation"
                    data-testid="nav-section-admin-moderation"
                  >
                    <i class="bi bi-shield-exclamation text-primary" aria-hidden="true" />
                    <span>Moderazione</span>
                  </RouterLink>

                  <RouterLink
                    v-if="authStore.hasRole('PUBLIC_ENTITY')"
                    class="dropdown-item px-3 py-2 d-flex align-items-center gap-2"
                    to="/municipality/dashboard"
                    data-testid="nav-section-municipality"
                  >
                    <i class="bi bi-bar-chart-line text-primary" aria-hidden="true" />
                    <span>Osservatorio Comune</span>
                  </RouterLink>
                </template>

                <hr class="my-1 opacity-25" />

                <RouterLink
                  class="dropdown-item px-3 py-2 d-flex align-items-center gap-2"
                  to="/profile"
                  data-testid="nav-account-link"
                >
                  <i class="bi bi-person-gear text-secondary" aria-hidden="true" />
                  <span>Profilo & Ruoli</span>
                </RouterLink>

                <RouterLink
                  v-if="authStore.hasRole('CREATOR') || authStore.hasRole('LANDLORD')"
                  class="dropdown-item px-3 py-2 d-flex align-items-center gap-2"
                  :to="`/users/${authStore.user.id}/public`"
                >
                  <i class="bi bi-person-badge text-secondary" aria-hidden="true" />
                  <span>Profilo Pubblico</span>
                </RouterLink>

                <hr class="my-1 opacity-25" />

                <button
                  type="button"
                  class="dropdown-item px-3 py-2 d-flex align-items-center gap-2 text-danger"
                  data-testid="logout-btn"
                  @click="handleLogout"
                >
                  <i class="bi bi-box-arrow-right" aria-hidden="true" />
                  <span>Esci</span>
                </button>
              </template>

              <template v-else>
                <RouterLink
                  class="dropdown-item px-3 py-2 fw-semibold d-flex align-items-center gap-2"
                  to="/login"
                  data-testid="nav-login-mobile"
                >
                  <i class="bi bi-box-arrow-in-right text-primary" aria-hidden="true" />
                  <span>Accedi</span>
                </RouterLink>

                <RouterLink
                  class="dropdown-item px-3 py-2 d-flex align-items-center gap-2"
                  to="/register"
                >
                  <i class="bi bi-person-plus text-primary" aria-hidden="true" />
                  <span>Registrati</span>
                </RouterLink>

                <hr class="my-1 opacity-25" />

                <RouterLink
                  class="dropdown-item px-3 py-2 d-flex align-items-center gap-2"
                  to="/"
                >
                  <i class="bi bi-map text-secondary" aria-hidden="true" />
                  <span>Mappa di Trento</span>
                </RouterLink>

                <RouterLink
                  class="dropdown-item px-3 py-2 d-flex align-items-center gap-2"
                  to="/explore"
                >
                  <i class="bi bi-grid text-secondary" aria-hidden="true" />
                  <span>Vista Griglia</span>
                </RouterLink>
              </template>
            </div>
          </div>
        </div>
      </div>
    </header>

    <!-- Full-Width Contextual Workspace Sub-Nav (outside scroll container) -->
    <nav
      v-if="workspaceSubItems.length > 0 && activeSection"
      class="tv-workspace-subnav bg-white border-bottom"
      aria-label="Navigazione area operativa"
    >
      <div class="container d-flex align-items-center gap-1 gap-sm-2 overflow-auto tv-no-scrollbar">
        <RouterLink
          v-for="item in workspaceSubItems"
          :key="item.to"
          :to="item.to"
          :class="
            item.accent
              ? 'btn btn-sm btn-primary fw-semibold ms-auto my-1 d-inline-flex align-items-center gap-2 flex-shrink-0'
              : [
                  'tv-subnav-tab',
                  { 'tv-subnav-tab--active': isSubItemActive(item, route.path) }
                ]
          "
        >
          <i class="bi" :class="item.icon" aria-hidden="true" />
          <span>{{ item.label }}</span>
        </RouterLink>
      </div>
    </nav>

    <!-- Main Viewport: scrollbar starts strictly BELOW header & sub-nav -->
    <main
      ref="mainViewportRef"
      class="tv-main-viewport"
      :class="isFullWidthExploreRoute ? 'overflow-hidden d-flex flex-column' : 'tv-scroll-stable'"
    >
      <slot v-if="isFullWidthExploreRoute" />
      <div v-else class="container py-4">
        <slot />
      </div>
    </main>

    <!-- Mobile Bottom Navigation Bar (< 992px) -->
    <nav class="tv-mobile-bottom-nav d-lg-none" aria-label="Navigazione mobile">
      <div class="container d-flex justify-content-around">
        <RouterLink
          v-for="tab in mobileTabs"
          :key="tab.id"
          :to="tab.to"
          class="nav-link"
          :class="{ active: isMobileTabActive(tab, route.path) }"
        >
          <i class="bi fs-5" :class="tab.icon" aria-hidden="true" />
          <span>{{ tab.label }}</span>
        </RouterLink>
      </div>
    </nav>
  </div>
</template>