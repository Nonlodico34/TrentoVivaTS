import { defineStore } from "pinia";
import { ref } from "vue";

export type ToastVariant = "error" | "warning" | "success" | "info";

export interface ToastItem {
  id: number;
  message: string;
  variant: ToastVariant;
  durationMs: number;
  remainingMs: number;
  paused: boolean;
  runKey: number;
}

export interface ToastOptions {
  variant?: ToastVariant;
  durationMs?: number;
}

const DEFAULT_DURATION_MS: Record<ToastVariant, number> = {
  error: 8500,
  warning: 6500,
  info: 5000,
  success: 4500
};

const MAX_VISIBLE_TOASTS = 4;

interface ToastTimerMeta {
  timerId: number | null;
  startedAt: number;
}

export const useToastStore = defineStore("toast", () => {
  const items = ref<ToastItem[]>([]);
  const timers = new Map<number, ToastTimerMeta>();
  let nextId = 1;

  function clearTimer(id: number): void {
    const meta = timers.get(id);
    if (meta && meta.timerId !== null) {
      window.clearTimeout(meta.timerId);
      meta.timerId = null;
    }
  }

  function scheduleDismiss(id: number): void {
    clearTimer(id);
    const item = items.value.find((t) => t.id === id);
    if (!item || item.durationMs <= 0 || item.paused) return;

    const delay = Math.max(0, item.remainingMs);
    const timerId = window.setTimeout(() => {
      dismiss(id);
    }, delay);

    timers.set(id, {
      timerId,
      startedAt: Date.now()
    });
  }

  function dismiss(id: number): void {
    clearTimer(id);
    timers.delete(id);
    items.value = items.value.filter((t) => t.id !== id);
  }

  function pause(id: number): void {
    const item = items.value.find((t) => t.id === id);
    if (!item || item.durationMs <= 0 || item.paused) return;

    const meta = timers.get(id);
    if (meta && meta.timerId !== null) {
      const elapsed = Date.now() - meta.startedAt;
      item.remainingMs = Math.max(200, item.remainingMs - elapsed);
      window.clearTimeout(meta.timerId);
      meta.timerId = null;
    }
    item.paused = true;
  }

  function resume(id: number): void {
    const item = items.value.find((t) => t.id === id);
    if (!item || item.durationMs <= 0 || !item.paused) return;
    item.paused = false;
    scheduleDismiss(id);
  }

  function clear(): void {
    for (const id of timers.keys()) {
      clearTimer(id);
    }
    timers.clear();
    items.value = [];
  }

  function show(rawMessage: string, options: ToastOptions = {}): number {
    const message = rawMessage.trim();
    if (!message) return -1;

    const variant: ToastVariant = options.variant ?? "info";
    const durationMs =
      options.durationMs !== undefined ? options.durationMs : DEFAULT_DURATION_MS[variant];

    const existing = items.value.find((t) => t.message === message && t.variant === variant);
    if (existing) {
      existing.durationMs = durationMs;
      existing.remainingMs = durationMs;
      existing.paused = false;
      existing.runKey += 1;
      items.value = [...items.value.filter((t) => t.id !== existing.id), existing];
      scheduleDismiss(existing.id);
      return existing.id;
    }

    while (items.value.length >= MAX_VISIBLE_TOASTS) {
      const oldest = items.value[0];
      if (!oldest) break;
      dismiss(oldest.id);
    }

    const id = nextId++;
    const entry: ToastItem = {
      id,
      message,
      variant,
      durationMs,
      remainingMs: durationMs,
      paused: false,
      runKey: 1
    };

    items.value = [...items.value, entry];
    scheduleDismiss(id);
    return id;
  }

  function error(message: string, durationMs?: number): number {
    return show(message, { variant: "error", durationMs });
  }

  function warning(message: string, durationMs?: number): number {
    return show(message, { variant: "warning", durationMs });
  }

  function success(message: string, durationMs?: number): number {
    return show(message, { variant: "success", durationMs });
  }

  function info(message: string, durationMs?: number): number {
    return show(message, { variant: "info", durationMs });
  }

  return {
    items,
    show,
    error,
    warning,
    success,
    info,
    dismiss,
    pause,
    resume,
    clear
  };
});