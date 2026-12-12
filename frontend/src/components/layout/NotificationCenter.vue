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
    return "/admin/spaces";
  }
  if (item.type === "SPACE_REJECTED" && item.relatedEntityId) {
    return `/landlord/spaces/${item.relatedEntityId}/edit`;
  }
  if (item.type === "SPACE_APPROVED") {
    return "/landlord/spaces";
  }
  return null;
}

async function handleNotificationClick(item: NotificationItem): Promise<void> {
  if (!item.isRead) {
    await notificationsStore.markAsRead(item.id);
  }
  const destination = resolveNotificationTarget(item);
  if (destination) {
    isOpen.value = false;
    await router.push(destination);
  }
}

function formatDateTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat("it-IT", {
      day: "2-digit",
      month: "2-digit",
      hour: "2-digit",
      minute: "2-digit"
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}
</script>

<template>
  <div ref="containerRef" class="notification-center" data-testid="notification-center">
    <button
      type="button"
      class="bell-button"
      :aria-expanded="isOpen"
      aria-label="Centro notifiche"
      data-testid="notification-bell-btn"
      @click.stop="toggleDropdown"
    >
      <span class="bell-icon" aria-hidden="true">🔔</span>
      <span class="bell-text">Notifiche</span>
      <span
        v-if="notificationsStore.unreadCount > 0"
        class="unread-badge"
        data-testid="notification-unread-badge"
      >
        {{ notificationsStore.unreadCount }}
      </span>
    </button>

    <div
      v-if="isOpen"
      class="notification-popover"
      role="region"
      aria-label="Elenco notifiche recenti"
      data-testid="notification-popover"
    >
      <div class="popover-header">
        <strong>Centro Notifiche</strong>
        <button
          v-if="notificationsStore.unreadCount > 0"
          type="button"
          class="btn-mark-all"
          data-testid="notification-mark-all-btn"
          @click="notificationsStore.markAllAsRead()"
        >
          Segna tutte lette
        </button>
      </div>

      <div v-if="notificationsStore.errorMessage" class="popover-error" role="alert">
        {{ notificationsStore.errorMessage }}
      </div>

      <div v-if="notificationsStore.items.length === 0" class="popover-empty">
        Nessuna notifica disponibile al momento.
      </div>

      <ul v-else class="notification-list">
        <li
          v-for="item in notificationsStore.items"
          :key="item.id"
          class="notification-item"
          :class="{
            'is-unread': !item.isRead,
            'is-rejected': item.type === 'SPACE_REJECTED',
            'is-approved': item.type === 'SPACE_APPROVED'
          }"
          :data-testid="`notification-item-${item.id}`"
        >
          <button
            type="button"
            class="item-main-btn"
            @click="handleNotificationClick(item)"
          >
            <div class="item-top">
              <span class="type-pill">{{ typeLabels[item.type] }}</span>
              <span class="item-date">{{ formatDateTime(item.createdAt) }}</span>
            </div>
            <strong class="item-title">{{ item.title }}</strong>
            <p class="item-message">{{ item.message }}</p>
          </button>

          <div v-if="!item.isRead" class="item-footer">
            <button
              type="button"
              class="btn-read-one"
              @click.stop="notificationsStore.markAsRead(item.id)"
            >
              Segna come letta
            </button>
          </div>
        </li>
      </ul>
    </div>
  </div>
</template>

<style scoped lang="scss">
.notification-center {
  position: relative;
  display: inline-flex;
  align-items: center;
}

.bell-button {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  background: #f8fafc;
  border: 1px solid #cbd5e1;
  color: #1e293b;
  padding: 5px 10px;
  border-radius: 999px;
  font-size: 0.84rem;
  font-weight: 600;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;

  &:hover {
    border-color: #1b4965;
    background: #f1f5f9;
  }
}

.unread-badge {
  background: #d62828;
  color: #ffffff;
  font-size: 0.72rem;
  font-weight: 800;
  min-width: 19px;
  height: 19px;
  padding: 0 5px;
  border-radius: 999px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.notification-popover {
  position: absolute;
  top: calc(100% + 8px);
  right: 0;
  width: 370px;
  max-width: calc(100vw - 24px);
  max-height: 460px;
  overflow-y: auto;
  background: #ffffff;
  border: 1px solid #cbd5e1;
  border-radius: 12px;
  box-shadow: 0 12px 30px rgba(15, 23, 42, 0.16);
  z-index: 1100;
  display: flex;
  flex-direction: column;
}

.popover-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 0.75rem 0.95rem;
  border-bottom: 1px solid #e2e8f0;
  background: #f8fafc;
  position: sticky;
  top: 0;

  strong {
    font-size: 0.92rem;
    color: #1b4965;
  }
}

.btn-mark-all {
  background: none;
  border: none;
  color: #0f766e;
  font-size: 0.78rem;
  font-weight: 700;
  cursor: pointer;
  text-decoration: underline;
}

.popover-error {
  padding: 0.65rem 0.9rem;
  background: #fef2f2;
  color: #991b1b;
  font-size: 0.82rem;
}

.popover-empty {
  padding: 1.5rem 1rem;
  text-align: center;
  color: #64748b;
  font-size: 0.88rem;
}

.notification-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
}

.notification-item {
  border-bottom: 1px solid #f1f5f9;
  padding: 0.7rem 0.9rem;
  display: flex;
  flex-direction: column;
  gap: 0.35rem;
  background: #ffffff;

  &.is-unread {
    background: #eff6ff;
    border-left: 3px solid #1b4965;
  }

  &.is-rejected.is-unread {
    background: #fef2f2;
    border-left-color: #d62828;
  }

  &.is-approved.is-unread {
    background: #f0fdf4;
    border-left-color: #2a9d8f;
  }
}

.item-main-btn {
  background: none;
  border: none;
  padding: 0;
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
}

.item-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 0.5rem;
}

.type-pill {
  font-size: 0.7rem;
  font-weight: 700;
  text-transform: uppercase;
  color: #475569;
  background: rgba(148, 163, 184, 0.2);
  padding: 2px 7px;
  border-radius: 6px;
}

.item-date {
  font-size: 0.74rem;
  color: #64748b;
}

.item-title {
  font-size: 0.88rem;
  color: #1e293b;
}

.item-message {
  margin: 0;
  font-size: 0.82rem;
  color: #334155;
  line-height: 1.4;
}

.item-footer {
  display: flex;
  justify-content: flex-end;
}

.btn-read-one {
  background: none;
  border: none;
  color: #1b4965;
  font-size: 0.75rem;
  font-weight: 600;
  cursor: pointer;
  text-decoration: underline;
}
</style>
