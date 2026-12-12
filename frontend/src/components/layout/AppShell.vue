<script setup lang="ts">
import { computed } from "vue";
import { RouterLink, useRouter } from "vue-router";
import NotificationCenter from "@/components/layout/NotificationCenter.vue";
import { useAuthStore } from "@/stores/auth.store";
import { useExploreStore } from "@/stores/explore.store";
import type { UserRole } from "@/types/api.types";

const authStore = useAuthStore();
const exploreStore = useExploreStore();
const router = useRouter();

const roleLabels: Record<UserRole, string> = {
  CITIZEN: "Cittadino",
  CREATOR: "Creatore",
  LANDLORD: "Proprietario",
  ADMIN: "Admin",
  PUBLIC_ENTITY: "Comune di Trento"
};

const formattedRoles = computed<string[]>(() =>
  authStore.activeRoles.map((r) => roleLabels[r] ?? r)
);

async function handleLogout(): Promise<void> {
  authStore.logout();
  await exploreStore.fetchExploreData();
  await router.push("/");
}
</script>

<template>
  <div class="app-shell">
    <header class="app-header">
      <RouterLink to="/" class="brand-mark">
        <span>Trento Viva</span>
      </RouterLink>

      <nav class="nav-links" aria-label="Navigazione principale">
        <RouterLink to="/">Mappa Trento</RouterLink>
        <RouterLink to="/explore/list">
          {{ authStore.canExploreSpaces ? "Eventi & Locali" : "Elenco Eventi" }}
        </RouterLink>

        <template v-if="authStore.isAuthenticated && authStore.user">
          <RouterLink
            v-if="authStore.hasRole('LANDLORD')"
            to="/landlord"
            data-testid="nav-landlord-link"
          >
            Area Proprietario
          </RouterLink>
          <RouterLink
            v-if="authStore.hasRole('ADMIN')"
            to="/admin/spaces"
            data-testid="nav-admin-spaces-link"
          >
            Validazione Locali
          </RouterLink>
          <RouterLink
            v-if="authStore.hasRole('CREATOR') || authStore.hasRole('LANDLORD')"
            :to="`/users/${authStore.user.id}/public`"
          >
            Profilo Pubblico
          </RouterLink>
          <RouterLink to="/account" data-testid="nav-account-link">
            Account ({{ authStore.user.fullName }})
          </RouterLink>
          <NotificationCenter />
          <span class="role-badges" data-testid="active-role-badges">
            <span v-for="label in formattedRoles" :key="label" class="role-chip">
              {{ label }}
            </span>
          </span>
          <button type="button" class="btn-logout" data-testid="logout-btn" @click="handleLogout">
            Esci
          </button>
        </template>

        <template v-else>
          <RouterLink to="/login" data-testid="nav-login-link">Accedi</RouterLink>
          <RouterLink to="/register" class="btn-register-nav" data-testid="nav-register-link">
            Registrati
          </RouterLink>
        </template>
      </nav>
    </header>

    <main class="app-main">
      <slot />
    </main>

    <footer class="app-footer">
      Trento Viva — Piattaforma per la rigenerazione urbana e gli affitti flash nel centro storico
    </footer>
  </div>
</template>

<style scoped lang="scss">
.role-badges {
  display: inline-flex;
  flex-wrap: wrap;
  gap: 4px;
}

.role-chip {
  background: #ccfbf1;
  color: #115e59;
  font-size: 0.74rem;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: 999px;
}

.btn-register-nav {
  background: #0f766e;
  color: #ffffff !important;
  padding: 6px 12px;
  border-radius: 8px;
}

.btn-logout {
  background: #f1f5f9;
  border: 1px solid #cbd5e1;
  color: #334155;
  padding: 5px 10px;
  border-radius: 8px;
  font-weight: 600;
  font-size: 0.84rem;
  cursor: pointer;
}
</style>
