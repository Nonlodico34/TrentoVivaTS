import { defineStore } from "pinia";
import { computed, ref, watch } from "vue";
import { useToastStore } from "@/stores/toast.store";
import {
  AUTH_TOKEN_STORAGE_KEY,
  AUTH_USER_STORAGE_KEY,
  clearStoredSession,
  HttpClientError,
  httpClient,
  REFRESH_TOKEN_STORAGE_KEY
} from "@/services/httpClient";
import type {
  AuthenticatedUserSummary,
  AuthSessionResponse,
  ForgotPasswordResponse,
  RegisterPayload,
  UpdateUserProfilePayload,
  UserRole
} from "@/types/api.types";

function loadInitialUser(): AuthenticatedUserSummary | null {
  try {
    const raw = window.localStorage.getItem(AUTH_USER_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AuthenticatedUserSummary;
  } catch {
    return null;
  }
}

function loadInitialToken(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export const useAuthStore = defineStore("auth", () => {
  const user = ref<AuthenticatedUserSummary | null>(loadInitialUser());
  const accessToken = ref<string | null>(loadInitialToken(AUTH_TOKEN_STORAGE_KEY));
  const refreshToken = ref<string | null>(loadInitialToken(REFRESH_TOKEN_STORAGE_KEY));
  const loading = ref<boolean>(false);
  const errorMessage = ref<string | null>(null);
  const toastStore = useToastStore();
  watch(errorMessage, (msg) => {
    if (msg) toastStore.error(msg);
  });

  const isAuthenticated = computed<boolean>(() => Boolean(accessToken.value && user.value));

  const activeRoles = computed<UserRole[]>(() => {
    if (!user.value) return [];
    const list = Array.isArray(user.value.roles) ? user.value.roles : [user.value.role];
    return Array.from(new Set<UserRole>([user.value.role, ...list]));
  });

  const canExploreSpaces = computed<boolean>(() => activeRoles.value.includes("CREATOR") || activeRoles.value.includes("ADMIN"));

  const favoriteEventIds = computed<string[]>(() => {
    if (!user.value || !Array.isArray(user.value.favoriteEventIds)) return [];
    return user.value.favoriteEventIds;
  });

  function isFavoriteEvent(eventId: string): boolean {
    return favoriteEventIds.value.includes(eventId);
  }

  async function toggleFavoriteEvent(eventId: string): Promise<boolean> {
    if (!user.value || !accessToken.value) return false;
    const alreadyFav = isFavoriteEvent(eventId);
    const endpoint = "/api/v1/users/me/favorites/" + eventId;
    const response = alreadyFav
      ? await httpClient.delete<{ favoriteEventIds: string[] }>(endpoint)
      : await httpClient.post<{ favoriteEventIds: string[] }>(endpoint, {});
    persistUser({
      ...user.value,
      favoriteEventIds: response.favoriteEventIds
    });
    return !alreadyFav;
  }

  function hasRole(role: UserRole): boolean {
    return activeRoles.value.includes(role);
  }

  function hasAnyRole(roles: UserRole[]): boolean {
    return roles.some((r) => activeRoles.value.includes(r));
  }

  function persistSession(session: AuthSessionResponse): void {
    user.value = session.user;
    accessToken.value = session.accessToken;
    refreshToken.value = session.refreshToken;
    try {
      window.localStorage.setItem(AUTH_TOKEN_STORAGE_KEY, session.accessToken);
      window.localStorage.setItem(REFRESH_TOKEN_STORAGE_KEY, session.refreshToken);
      window.localStorage.setItem(AUTH_USER_STORAGE_KEY, JSON.stringify(session.user));
    } catch {
      // Ignore storage errors
    }
  }

  function persistUser(updated: AuthenticatedUserSummary): void {
    user.value = updated;
    try {
      window.localStorage.setItem(AUTH_USER_STORAGE_KEY, JSON.stringify(updated));
    } catch {
      // Ignore storage errors
    }
  }

  function logout(): void {
    user.value = null;
    accessToken.value = null;
    refreshToken.value = null;
    errorMessage.value = null;
    clearStoredSession();
  }

  async function login(email: string, password: string): Promise<void> {
    loading.value = true;
    errorMessage.value = null;
    try {
      const session = await httpClient.post<AuthSessionResponse>(
        "/api/v1/auth/login",
        { email, password },
        { token: null, skipAuthRefresh: true }
      );
      persistSession(session);
    } catch (err) {
      errorMessage.value =
        err instanceof HttpClientError ? err.message : "Errore durante l'accesso.";
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function loginWithGoogle(
    idToken: string,
    roles?: UserRole[]
  ): Promise<AuthSessionResponse> {
    loading.value = true;
    errorMessage.value = null;
    try {
      const session = await httpClient.post<AuthSessionResponse>(
        "/api/v1/auth/google",
        { idToken, ...(roles && roles.length > 0 ? { roles } : {}) },
        { token: null, skipAuthRefresh: true }
      );
      persistSession(session);
      return session;
    } catch (err) {
      errorMessage.value =
        err instanceof HttpClientError ? err.message : "Errore durante l'accesso Google.";
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function register(payload: RegisterPayload): Promise<void> {
    loading.value = true;
    errorMessage.value = null;
    try {
      const session = await httpClient.post<AuthSessionResponse>(
        "/api/v1/auth/register",
        payload,
        { token: null, skipAuthRefresh: true }
      );
      persistSession(session);
    } catch (err) {
      errorMessage.value =
        err instanceof HttpClientError ? err.message : "Errore durante la registrazione.";
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function refreshSession(): Promise<boolean> {
    if (!refreshToken.value) {
      return false;
    }
    try {
      const session = await httpClient.post<AuthSessionResponse>(
        "/api/v1/auth/refresh",
        { refreshToken: refreshToken.value },
        { token: null, skipAuthRefresh: true }
      );
      persistSession(session);
      return true;
    } catch {
      logout();
      return false;
    }
  }

  async function fetchMe(): Promise<AuthenticatedUserSummary | null> {
    if (!accessToken.value) {
      return null;
    }
    try {
      const profile = await httpClient.get<AuthenticatedUserSummary>("/api/v1/users/me");
      persistUser(profile);
      return profile;
    } catch (err) {
      if (err instanceof HttpClientError && err.statusCode === 401) {
        logout();
      }
      return null;
    }
  }

  async function updateProfile(
    payload: UpdateUserProfilePayload
  ): Promise<AuthenticatedUserSummary> {
    loading.value = true;
    errorMessage.value = null;
    try {
      const updated = await httpClient.patch<AuthenticatedUserSummary>(
        "/api/v1/users/me",
        payload
      );
      persistUser(updated);
      return updated;
    } catch (err) {
      errorMessage.value =
        err instanceof HttpClientError
          ? err.message
          : "Errore durante l'aggiornamento del profilo.";
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function deleteAccountGdpr(): Promise<{ message: string }> {
    loading.value = true;
    errorMessage.value = null;
    try {
      const result = await httpClient.delete<{ message: string }>("/api/v1/users/me");
      logout();
      return result;
    } catch (err) {
      errorMessage.value =
        err instanceof HttpClientError
          ? err.message
          : "Impossibile completare l'eliminazione dell'account.";
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function requestPasswordReset(email: string): Promise<ForgotPasswordResponse> {
    loading.value = true;
    errorMessage.value = null;
    try {
      return await httpClient.post<ForgotPasswordResponse>(
        "/api/v1/auth/forgot-password",
        { email },
        { token: null, skipAuthRefresh: true }
      );
    } catch (err) {
      errorMessage.value =
        err instanceof HttpClientError
          ? err.message
          : "Errore nella richiesta di recupero password.";
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function confirmPasswordReset(
    token: string,
    newPassword: string
  ): Promise<{ message: string }> {
    loading.value = true;
    errorMessage.value = null;
    try {
      return await httpClient.post<{ message: string }>(
        "/api/v1/auth/reset-password",
        { token, newPassword },
        { token: null, skipAuthRefresh: true }
      );
    } catch (err) {
      errorMessage.value =
        err instanceof HttpClientError ? err.message : "Token non valido o scaduto.";
      throw err;
    } finally {
      loading.value = false;
    }
  }

  return {
    user,
    accessToken,
    refreshToken,
    loading,
    errorMessage,
    isAuthenticated,
    activeRoles,
    canExploreSpaces,
    favoriteEventIds,
    isFavoriteEvent,
    toggleFavoriteEvent,
    hasRole,
    hasAnyRole,
    login,
    loginWithGoogle,
    register,
    refreshSession,
    fetchMe,
    updateProfile,
    deleteAccountGdpr,
    requestPasswordReset,
    confirmPasswordReset,
    logout
  };
});
