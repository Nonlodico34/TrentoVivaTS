import { defineStore } from "pinia";
import { ref, watch } from "vue";
import { useToastStore } from "@/stores/toast.store";
import { HttpClientError, httpClient } from "@/services/httpClient";
import type { NotificationItem, UserNotificationsResponse } from "@/types/api.types";

export const useNotificationsStore = defineStore("notifications", () => {
  const items = ref<NotificationItem[]>([]);
  const unreadCount = ref<number>(0);
  const loading = ref<boolean>(false);
  const errorMessage = ref<string | null>(null);
  const toastStore = useToastStore();
  watch(errorMessage, (msg) => {
    if (msg) toastStore.error(msg);
  });

  function reset(): void {
    items.value = [];
    unreadCount.value = 0;
    loading.value = false;
    errorMessage.value = null;
  }

  async function fetchNotifications(silent = false): Promise<UserNotificationsResponse> {
    if (!silent) {
      loading.value = true;
    }
    errorMessage.value = null;
    try {
      const response = await httpClient.get<UserNotificationsResponse>("/api/v1/notifications");
      items.value = response.data;
      unreadCount.value = response.unreadCount;
      return response;
    } catch (err) {
      if (!silent) {
        errorMessage.value =
          err instanceof HttpClientError
            ? err.message
            : "Impossibile recuperare le notifiche.";
      }
      throw err;
    } finally {
      if (!silent) {
        loading.value = false;
      }
    }
  }

  async function markAsRead(notificationId: string): Promise<void> {
    const existing = items.value.find((n) => n.id === notificationId);
    if (!existing || existing.isRead) {
      return;
    }

    try {
      const updated = await httpClient.patch<NotificationItem>(
        `/api/v1/notifications/${notificationId}/read`
      );
      items.value = items.value.map((n) => (n.id === notificationId ? updated : n));
      unreadCount.value = Math.max(0, unreadCount.value - 1);
    } catch (err) {
      errorMessage.value =
        err instanceof HttpClientError
          ? err.message
          : "Impossibile aggiornare lo stato della notifica.";
    }
  }

  async function markAllAsRead(): Promise<void> {
    if (unreadCount.value === 0) {
      return;
    }

    try {
      await httpClient.patch<{ updatedCount: number; unreadCount: number }>(
        "/api/v1/notifications/read-all"
      );
      const nowIso = new Date().toISOString();
      items.value = items.value.map((n) =>
        n.isRead ? n : { ...n, isRead: true, readAt: nowIso }
      );
      unreadCount.value = 0;
    } catch (err) {
      errorMessage.value =
        err instanceof HttpClientError
          ? err.message
          : "Impossibile segnare tutte le notifiche come lette.";
    }
  }

  return {
    items,
    unreadCount,
    loading,
    errorMessage,
    reset,
    fetchNotifications,
    markAsRead,
    markAllAsRead
  };
});
