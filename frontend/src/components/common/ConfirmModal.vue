<script setup lang="ts">
import { onBeforeUnmount, watch } from "vue";

export type ConfirmModalTone = "primary" | "warning" | "danger";

const props = withDefaults(
  defineProps<{
    open: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    tone?: ConfirmModalTone;
    loading?: boolean;
    confirmTestId?: string;
  }>(),
  {
    confirmLabel: "Conferma",
    cancelLabel: "Annulla",
    tone: "primary",
    loading: false,
    confirmTestId: "confirm-modal-submit-btn"
  }
);

const emit = defineEmits<{
  (e: "confirm"): void;
  (e: "cancel"): void;
}>();

function handleKeydown(event: KeyboardEvent): void {
  if (event.key === "Escape" && props.open && !props.loading) {
    emit("cancel");
  }
}

watch(
  () => props.open,
  (isOpen) => {
    if (isOpen) {
      document.addEventListener("keydown", handleKeydown);
    } else {
      document.removeEventListener("keydown", handleKeydown);
    }
  },
  { immediate: true }
);

onBeforeUnmount(() => {
  document.removeEventListener("keydown", handleKeydown);
});
</script>

<template>
  <Teleport to="body">
    <div
      v-if="open"
      class="confirm-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-modal-title"
      data-testid="confirm-modal"
      @click.self="!loading && emit('cancel')"
    >
      <div class="confirm-modal-card card">
        <h3 id="confirm-modal-title" class="modal-title">{{ title }}</h3>
        <p class="modal-message">{{ message }}</p>

        <slot />

        <div class="modal-actions">
          <button
            type="button"
            class="btn-cancel"
            :disabled="loading"
            data-testid="confirm-modal-cancel-btn"
            @click="emit('cancel')"
          >
            {{ cancelLabel }}
          </button>
          <button
            type="button"
            class="btn-confirm"
            :class="`btn-confirm--${tone}`"
            :disabled="loading"
            :data-testid="confirmTestId"
            @click="emit('confirm')"
          >
            {{ loading ? "Attendere..." : confirmLabel }}
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped lang="scss">
.confirm-modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.55);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  z-index: 1200;
}

.confirm-modal-card {
  width: 100%;
  max-width: 460px;
  display: flex;
  flex-direction: column;
  gap: 0.85rem;
}

.modal-title {
  margin: 0;
  font-size: 1.15rem;
  color: #1d242b;
}

.modal-message {
  margin: 0;
  font-size: 0.93rem;
  color: #475569;
  line-height: 1.5;
}

.modal-actions {
  margin-top: 0.35rem;
  display: flex;
  justify-content: flex-end;
  gap: 0.65rem;
}

.btn-cancel {
  background: #f1f5f9;
  color: #1e293b;
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  padding: 0.52rem 0.95rem;
  font-weight: 600;
  cursor: pointer;

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}

.btn-confirm {
  border: none;
  border-radius: 8px;
  padding: 0.52rem 1.05rem;
  font-weight: 700;
  cursor: pointer;

  &--primary {
    background: #1b4965;
    color: #ffffff;
  }

  &--warning {
    background: #d97706;
    color: #ffffff;
  }

  &--danger {
    background: #dc2626;
    color: #ffffff;
  }

  &:disabled {
    opacity: 0.6;
    cursor: not-allowed;
  }
}
</style>
