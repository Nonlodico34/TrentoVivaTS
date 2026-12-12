import type { NavigationGuardNext, RouteLocationNormalized } from "vue-router";
import { useAuthStore } from "@/stores/auth.store";
import type { UserRole } from "@/types/api.types";

export function roleNavigationGuard(
  to: RouteLocationNormalized,
  _from: RouteLocationNormalized,
  next: NavigationGuardNext
): void {
  const authStore = useAuthStore();
  const requiresAuth = Boolean(to.meta.requiresAuth);
  const guestOnly = Boolean(to.meta.guestOnly);
  const allowedRoles = (to.meta.allowedRoles as UserRole[] | undefined) ?? [];

  if (guestOnly && authStore.isAuthenticated) {
    next({ name: "explore-map" });
    return;
  }

  if (requiresAuth && !authStore.isAuthenticated) {
    next({
      name: "login",
      query: { redirect: to.fullPath }
    });
    return;
  }

  if (allowedRoles.length > 0 && !authStore.hasAnyRole(allowedRoles)) {
    next({ name: "explore-map" });
    return;
  }

  next();
}