<script setup lang="ts">
import { useToastStore, type ToastVariant } from "@/stores/toast.store";

const toastStore = useToastStore();

const variantIcon: Record<ToastVariant, string> = {
  error: "bi-exclamation-octagon-fill",
  warning: "bi-exclamation-triangle-fill",
  success: "bi-check-circle-fill",
  info: "bi-info-circle-fill"
};
</script>

<template>
  <Teleport to="body">
    <div
      v-if="toastStore.items.length > 0"
      class="tv-toast-viewport"
      aria-label="Notifiche di sistema"
      data-testid="toast-container"
    >
      <TransitionGroup name="tv-toast" tag="div" class="tv-toast-stack">
        <div
          v-for="item in toastStore.items"
          :key="item.id"
          class="tv-toast"
          :class="`tv-toast--${item.variant}`"
          :role="item.variant === 'error' || item.variant === 'warning' ? 'alert' : 'status'"
          :aria-live="item.variant === 'error' ? 'assertive' : 'polite'"
          :data-testid="`toast-${item.variant}`"
          @mouseenter="toastStore.pause(item.id)"
          @mouseleave="toastStore.resume(item.id)"
          @focusin="toastStore.pause(item.id)"
          @focusout="toastStore.resume(item.id)"
        >
          <i class="bi tv-toast-icon" :class="variantIcon[item.variant]" aria-hidden="true" />
          <div class="tv-toast-message">{{ item.message }}</div>
          <button
            type="button"
            class="tv-toast-close"
            aria-label="Chiudi notifica"
            data-testid="toast-close-btn"
            @click="toastStore.dismiss(item.id)"
          >
            <i class="bi bi-x-lg" aria-hidden="true" />
          </button>
          <div v-if="item.durationMs > 0" class="tv-toast-progress" aria-hidden="true">
            <div
              :key="`${item.id}-${item.runKey}`"
              class="tv-toast-progress-bar"
              :style="{
                animationDuration: `${item.durationMs}ms`,
                animationPlayState: item.paused ? 'paused' : 'running'
              }"
            />
          </div>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
.tv-toast-viewport {
  position: fixed;
  left: 50%;
  bottom: 1.5rem;
  transform: translateX(-50%);
  z-index: 1300;
  width: min(560px, calc(100vw - 1.5rem));
  pointer-events: none;
}

.tv-toast-stack {
  display: flex;
  flex-direction: column;
  gap: 0.65rem;
  align-items: center;
}

.tv-toast {
  pointer-events: auto;
  position: relative;
  overflow: hidden;
  width: 100%;
  display: flex;
  align-items: flex-start;
  gap: 0.7rem;
  padding: 0.85rem 0.75rem 0.95rem 0.95rem;
  border-radius: 0.75rem;
  background-color: #ffffff;
  color: var(--tv-text, #1e2424);
  border: 1px solid #d5dddd;
  border-left: 4px solid var(--tv-primary, #3b6666);
  box-shadow:
    0 12px 32px rgba(15, 23, 42, 0.16),
    0 2px 8px rgba(15, 23, 42, 0.08);
}

.tv-toast-icon {
  font-size: 1.1rem;
  line-height: 1.35;
  flex-shrink: 0;
  color: var(--tv-primary, #3b6666);
}

.tv-toast-message {
  flex: 1 1 auto;
  min-width: 0;
  font-size: 0.88rem;
  line-height: 1.45;
  overflow-wrap: anywhere;
  word-break: break-word;
  max-height: 28vh;
  overflow-y: auto;
  padding-right: 0.25rem;
}

.tv-toast-close {
  flex-shrink: 0;
  width: 28px;
  height: 28px;
  margin: -0.15rem -0.1rem 0 0;
  border: 0;
  border-radius: 0.5rem;
  background: transparent;
  color: #637070;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 0.8rem;
  cursor: pointer;
  transition: background-color 0.15s ease, color 0.15s ease;

  &:hover,
  &:focus-visible {
    background-color: #eef2f2;
    color: #1e2424;
    outline: none;
  }
}

.tv-toast-progress {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 3px;
  background-color: rgba(30, 36, 36, 0.07);
}

.tv-toast-progress-bar {
  height: 100%;
  width: 100%;
  transform-origin: left center;
  background-color: var(--tv-primary, #3b6666);
  animation-name: tv-toast-countdown;
  animation-timing-function: linear;
  animation-fill-mode: forwards;
}

.tv-toast--error {
  border-left-color: var(--tv-danger, #b42318);

  .tv-toast-icon {
    color: var(--tv-danger, #b42318);
  }

  .tv-toast-progress-bar {
    background-color: var(--tv-danger, #b42318);
  }
}

.tv-toast--warning {
  border-left-color: var(--tv-warning, #9a6700);

  .tv-toast-icon {
    color: var(--tv-warning, #9a6700);
  }

  .tv-toast-progress-bar {
    background-color: var(--tv-warning, #9a6700);
  }
}

.tv-toast--success {
  border-left-color: var(--tv-success, #236b43);

  .tv-toast-icon {
    color: var(--tv-success, #236b43);
  }

  .tv-toast-progress-bar {
    background-color: var(--tv-success, #236b43);
  }
}

.tv-toast--info {
  border-left-color: var(--tv-primary, #3b6666);
}

@keyframes tv-toast-countdown {
  from {
    transform: scaleX(1);
  }
  to {
    transform: scaleX(0);
  }
}

.tv-toast-enter-active,
.tv-toast-leave-active {
  transition: transform 0.22s ease, opacity 0.22s ease;
}

.tv-toast-enter-from {
  opacity: 0;
  transform: translateY(18px) scale(0.97);
}

.tv-toast-leave-to {
  opacity: 0;
  transform: translateY(10px) scale(0.97);
}

.tv-toast-move {
  transition: transform 0.2s ease;
}

@media (max-width: 991.98px) {
  .tv-toast-viewport {
    bottom: calc(60px + env(safe-area-inset-bottom, 0px) + 0.75rem);
    width: calc(100vw - 1rem);
  }
}

@media (prefers-reduced-motion: reduce) {
  .tv-toast-enter-active,
  .tv-toast-leave-active,
  .tv-toast-move {
    transition: none;
  }

  .tv-toast-progress-bar {
    animation: none;
  }
}
</style>