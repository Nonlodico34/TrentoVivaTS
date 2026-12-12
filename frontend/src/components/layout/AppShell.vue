<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";
import LogoTrentoViva from "@/components/common/LogoTrentoViva.vue";
import NotificationCenter from "@/components/layout/NotificationCenter.vue";
import {
  getNavigationSections,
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

const mobileDrawerOpen = ref<boolean>(false);
const userMenuOpen = ref<boolean>(false);
const userMenuRef = ref<HTMLElement | null>(null);

const roleLabels: Record<UserRole, string> = {
  CITIZEN: "Cittadino",
  CREATOR: "Creatore",
  LANDLORD: "Proprietario",
  ADMIN: "Admin",
  PUBLIC_ENTITY: "Comune"
};

const sections = computed(() =>
  getNavigationSections(authStore.isAuthenticated, (role) => authStore.hasRole(role))
);

const activeSection = computed(() => resolveActiveSection(sections.value, route.path));

const sidebarItems = computed(() =>
  activeSection.value && activeSection.value.items.length > 1 ? activeSection.value.items : []
);

const hasSidebar = computed(() => sidebarItems.value.length > 0);
const isMapRoute = computed(() => route.path === "/");

const activeRoles = computed<UserRole[]>(() => {
  if (authStore.activeRoles.length > 0) return authStore.activeRoles;
  return authStore.user ? [authStore.user.role] : [];
});

watch(
  () => route.path,
  () => {
    mobileDrawerOpen.value = false;
    userMenuOpen.value = false;
  }
);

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
  mobileDrawerOpen.value = false;
  userMenuOpen.value = false;
  authStore.logout();
  await exploreStore.fetchExploreData().catch(() => undefined);
  await router.push("/login");
}
</script>

<template>
  <div class="min-vh-100 d-flex flex-column tv-has-bottom-nav">
    <!-- Persistent Top Header (58px) -->
    <header class="navbar bg-white shadow-sm sticky-top px-3 tv-topbar">
      <div class="container-fluid">
        <div class="d-flex align-items-center gap-2">
          <button
            type="button"
            class="btn btn-outline-primary btn-sm d-lg-none"
            aria-label="Apri menu di navigazione"
            @click="mobileDrawerOpen = true"
          >
            <i class="bi bi-list fs-5" aria-hidden="true" />
          </button>
          <RouterLink class="navbar-brand mb-0 d-inline-flex align-items-center" to="/">
            <LogoTrentoViva :size="34" />
          </RouterLink>
        </div>

        <!-- Primary Top-Level Macro-Sections (Desktop) -->
        <nav
          class="d-none d-lg-flex align-items-center gap-2 mx-auto"
          aria-label="Sezioni principali"
        >
          <RouterLink
            v-for="sec in sections"
            :key="sec.id"
            :to="sec.to"
            class="btn btn-sm d-inline-flex align-items-center gap-1 px-3"
            :class="activeSection?.id === sec.id ? 'btn-primary fw-semibold' : 'btn-outline-primary'"
            :data-testid="`nav-section-${sec.id}`"
          >
            <i class="bi" :class="sec.icon" aria-hidden="true" />
            <span>{{ sec.label }}</span>
          </RouterLink>
        </nav>

        <!-- Right Controls: NotificationCenter + User Dropdown -->
        <div class="d-flex align-items-center gap-2">
          <template v-if="authStore.isAuthenticated && authStore.user">
            <NotificationCenter />

            <div ref="userMenuRef" class="position-relative">
              <button
                type="button"
                class="btn btn-light border btn-sm dropdown-toggle d-flex align-items-center gap-2"
                :aria-expanded="userMenuOpen"
                data-testid="user-menu-toggle"
                @click.stop="userMenuOpen = !userMenuOpen"
              >
                <i class="bi bi-person-circle text-primary" aria-hidden="true" />
                <span class="d-none d-sm-inline fw-medium">{{ authStore.user.fullName }}</span>
              </button>

              <div
                v-if="userMenuOpen"
                class="tv-card shadow-lg border position-absolute end-0 mt-2 py-2"
                style="min-width: 230px; z-index: 1060"
                data-testid="user-menu-dropdown"
              >
                <div class="px-3 py-1">
                  <div class="small text-secondary mb-1">Ruoli attivi</div>
                  <div class="d-flex flex-wrap gap-1" data-testid="active-role-badges">
                    <span
                      v-for="r in activeRoles"
                      :key="r"
                      class="badge bg-primary-subtle text-primary"
                    >
                      {{ roleLabels[r] ?? r }}
                    </span>
                  </div>
                </div>

                <hr class="my-2 opacity-25" />

                <RouterLink
                  class="dropdown-item px-3 py-2 d-flex align-items-center gap-2"
                  to="/profile"
                  data-testid="nav-account-link"
                >
                  <i class="bi bi-person-gear text-primary" aria-hidden="true" />
                  <span>Profilo & Ruoli</span>
                </RouterLink>

                <RouterLink
                  v-if="authStore.hasRole('CREATOR') || authStore.hasRole('LANDLORD')"
                  class="dropdown-item px-3 py-2 d-flex align-items-center gap-2"
                  :to="`/users/${authStore.user.id}/public`"
                >
                  <i class="bi bi-person-badge text-primary" aria-hidden="true" />
                  <span>Profilo Pubblico</span>
                </RouterLink>

                <button
                  type="button"
                  class="dropdown-item px-3 py-2 d-flex align-items-center gap-2 text-danger"
                  data-testid="logout-btn"
                  @click="handleLogout"
                >
                  <i class="bi bi-box-arrow-right" aria-hidden="true" />
                  <span>Esci</span>
                </button>
              </div>
            </div>
          </template>

          <template v-else>
            <div class="d-flex gap-2 d-lg-none">
              <RouterLink to="/login" class="btn btn-outline-primary btn-sm" data-testid="nav-login-mobile">
                Accedi
              </RouterLink>
            </div>
          </template>
        </div>
      </div>
    </header>

    <!-- Main Body: Contextual Desktop Green Sidebar (items > 1) + Content -->
    <div class="d-flex flex-grow-1">
      <aside
        v-if="hasSidebar && activeSection"
        class="tv-sidebar d-none d-lg-flex flex-column p-4"
        aria-label="Navigazione contestuale sezione"
      >
        <div class="small text-uppercase fw-semibold opacity-75 px-2">
          {{ activeSection.label }}
        </div>
        <ul class="nav flex-column gap-1 mt-3">
          <li v-for="item in sidebarItems" :key="item.to" class="nav-item">
            <RouterLink
              :to="item.to"
              class="nav-link"
              :class="{ active: isSubItemActive(item, route.path) }"
            >
              <i class="bi" :class="item.icon" aria-hidden="true" />
              <span>{{ item.label }}</span>
            </RouterLink>
          </li>
        </ul>
      </aside>

      <main class="flex-grow-1 min-w-0">
        <slot v-if="isMapRoute" />
        <div v-else class="container py-4">
          <slot />
        </div>
      </main>
    </div>

    <!-- Mobile Burger Drawer (< 992px) -->
    <template v-if="mobileDrawerOpen">
      <div
        class="tv-drawer-backdrop d-lg-none"
        @click="mobileDrawerOpen = false"
      />
      <aside class="tv-mobile-drawer d-lg-none d-flex flex-column p-4">
        <div class="d-flex align-items-center justify-content-between mb-4">
          <LogoTrentoViva variant="light" :size="34" />
          <button
            type="button"
            class="btn-close btn-close-white"
            aria-label="Chiudi menu"
            @click="mobileDrawerOpen = false"
          />
        </div>

        <div class="flex-grow-1 overflow-auto d-flex flex-column gap-4">
          <div v-for="sec in sections" :key="sec.id">
            <RouterLink
              :to="sec.to"
              class="nav-link fw-semibold"
              :class="{ active: activeSection?.id === sec.id }"
            >
              <i class="bi" :class="sec.icon" aria-hidden="true" />
              <span>{{ sec.label }}</span>
            </RouterLink>

            <ul
              v-if="sec.items.length > 1"
              class="nav flex-column gap-1 ps-3 mt-1 border-start border-white border-opacity-25 ms-2"
            >
              <li v-for="sub in sec.items" :key="sub.to">
                <RouterLink
                  :to="sub.to"
                  class="nav-link py-1 small"
                  :class="{ active: isSubItemActive(sub, route.path) }"
                >
                  <i class="bi" :class="sub.icon" aria-hidden="true" />
                  <span>{{ sub.label }}</span>
                </RouterLink>
              </li>
            </ul>
          </div>
        </div>

        <div
          v-if="authStore.isAuthenticated"
          class="pt-3 border-top border-white border-opacity-25 d-flex flex-column gap-2"
        >
          <RouterLink
            to="/profile"
            class="nav-link"
            :class="{ active: route.path === '/profile' || route.path === '/account' }"
          >
            <i class="bi bi-person-gear" aria-hidden="true" />
            <span>Profilo & Ruoli</span>
          </RouterLink>
          <button
            type="button"
            class="btn btn-outline-light btn-sm w-100"
            @click="handleLogout"
          >
            <i class="bi bi-box-arrow-right me-2" aria-hidden="true" />
            <span>Esci dall'account</span>
          </button>
        </div>
      </aside>
    </template>

    <!-- Mobile Bottom Tab Bar (< 992px) -->
    <nav class="tv-mobile-bottom-nav d-lg-none" aria-label="Navigazione mobile">
      <div class="container d-flex justify-content-around">
        <RouterLink
          v-for="sec in sections"
          :key="sec.id"
          :to="sec.to"
          class="nav-link"
          :class="{ active: activeSection?.id === sec.id }"
        >
          <i class="bi fs-5" :class="sec.icon" aria-hidden="true" />
          <span>{{ sec.label }}</span>
        </RouterLink>
      </div>
    </nav>
  </div>
</template>
