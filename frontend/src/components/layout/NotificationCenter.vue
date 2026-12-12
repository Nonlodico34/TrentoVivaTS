<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { useAuthStore } from "@/stores/auth.store";
import { useNotificationsStore } from "@/stores/notifications.store";
import type { NotificationItem, NotificationType } from "@/types/api.types";

const authStore = useAuthStore();
const notificationsStore = useNotificationsStore();
const router = useRouter();

const isOpen = ref<boolean>(false);
const containerRef = ref<HTMLElement | null>(null);
let pollingTimer: number | null = null;

const typeLabels: Record<NotificationType, string> = {
  SPACE_SUBMITTED: "Nuova Richiesta Validazione",
  SPACE_APPROVED: "Locale Approvato",
  SPACE_REJECTED: "Locale Rifiutato",
  SYSTEM: "Avviso di Sistema"
};

function stopPolling(): void {
  if (pollingTimer !== null) {
    window.clearInterval(pollingTimer);
    pollingTimer = null;
  }
}

function startPolling(): void {
  stopPolling();
  if (!authStore.isAuthenticated) return;
  void notificationsStore.fetchNotifications(true).catch(() => undefined);
  pollingTimer = window.setInterval(() => {
    if (authStore.isAuthenticated) {
      void notificationsStore.fetchNotifications(true).catch(() => undefined);
    }
  }, 30000);
}

function handleDocumentClick(event: MouseEvent): void {
  if (!isOpen.value || !containerRef.value) return;
  const target = event.target as Node | null;
  if (target && !containerRef.value.contains(target)) {
    isOpen.value = false;
  }
}

onMounted(() => {
  startPolling();
  document.addEventListener("click", handleDocumentClick);
});

onBeforeUnmount(() => {
  stopPolling();
  document.removeEventListener("click", handleDocumentClick);
});

watch(
  () => authStore.isAuthenticated,
  (authenticated) => {
    if (authenticated) {
      startPolling();
    } else {
      stopPolling();
      isOpen.value = false;
      notificationsStore.reset();
    }
  }
);

async function toggleDropdown(): Promise<void> {
  isOpen.value = !isOpen.value;
  if (isOpen.value && authStore.isAuthenticated) {
    await notificationsStore.fetchNotifications(true).catch(() => undefined);
  }
}

function resolveNotificationTarget(item: NotificationItem): string | null {
  if (item.type === "SPACE_SUBMITTED") {
    return "/admin/validation";
  }
  if (item.type === "SPACE_REJECTED" && item.relatedEntityId) {
    return `/landlord/spaces/${item.relatedEntityId}/edit`;
  }
  if (item.type === "SPACE_APPROVED" && item.relatedEntityId) {
    return `/spaces/${item.relatedEntityId}`;
  }
  return null;
}

async function handleItemClick(item: NotificationItem): Promise<void> {
  if (!item.isRead) {
    await notificationsStore.markAsRead(item.id).catch(() => undefined);
  }
  isOpen.value = false;
  const target = resolveNotificationTarget(item);
  if (target) {
    await router.push(target);
  }
}

async function handleMarkAllRead(): Promise<void> {
  await notificationsStore.markAllAsRead().catch(() => undefined);
}

function formatTimestamp(iso: string): string {
  try {
    return new Date(iso).toLocaleString("it-IT", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    });
  } catch {
    return iso;
  }
}
</script>

<template>
  <div ref="containerRef" class="position-relative" data-testid="notification-center">
    <button
      type="button"
      class="btn btn-light border btn-sm position-relative d-inline-flex align-items-center justify-content-center"
      data-testid="notification-bell-btn"
      :aria-expanded="isOpen"
      aria-label="Centro notifiche"
      @click.stop="toggleDropdown"
    >
      <i class="bi bi-bell fs-6 text-primary" aria-hidden="true" />
      <span
        v-if="notificationsStore.unreadCount > 0"
        class="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger"
        style="font-size: 0.65rem"
        data-testid="notification-unread-badge"
      >
        {{ notificationsStore.unreadCount }}
      </span>
    </button>

    <div
      v-if="isOpen"
      class="tv-card shadow-lg border position-absolute end-0 mt-2 overflow-hidden"
      style="width: min(360px, 90vw); z-index: 1060"
      data-testid="notification-dropdown"
    >
      <div class="d-flex align-items-center justify-content-between px-3 py-2 bg-light border-bottom">
        <span class="fw-semibold small text-dark">Notifiche</span>
        <button
          v-if="notificationsStore.unreadCount > 0"
          type="button"
          class="btn btn-link btn-sm p-0 text-decoration-none fw-semibold"
          data-testid="notification-mark-all-btn"
          @click="handleMarkAllRead"
        >
          Segna tutte come lette
        </button>
      </div>

      <div v-if="notificationsStore.loading" class="p-3 text-center text-secondary small">
        Caricamento notifiche...
      </div>

      <div
        v-else-if="notificationsStore.items.length === 0"
        class="p-4 text-center text-secondary small"
        data-testid="notification-empty-state"
      >
        <i class="bi bi-bell-slash d-block fs-4 mb-1 opacity-50" aria-hidden="true" />
        Nessuna notifica presente.
      </div>

      <ul
        v-else
        class="list-group list-group-flush overflow-auto"
        style="max-height: 340px"
        data-testid="notification-list"
      >
        <li
          v-for="item in notificationsStore.items"
          :key="item.id"
          class="list-group-item list-group-item-action px-3 py-2 border-bottom"
          :class="{ 'bg-primary-subtle bg-opacity-25': !item.isRead }"
          style="cursor: pointer"
          :data-testid="`notification-item-${item.id}`"
          @click="handleItemClick(item)"
        >
          <div class="d-flex justify-content-between align-items-center mb-1">
            <span class="badge bg-primary-subtle text-primary" style="font-size: 0.68rem">
              {{ typeLabels[item.type] ?? item.type }}
            </span>
            <span class="text-secondary" style="font-size: 0.72rem">
              {{ formatTimestamp(item.createdAt) }}
            </span>
          </div>
          <div class="fw-semibold small text-dark">{{ item.title }}</div>
          <div class="text-secondary small">{{ item.message }}</div>
        </li>
      </ul>
    </div>
  </div>
</template>
