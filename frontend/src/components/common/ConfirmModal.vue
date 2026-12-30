<script setup lang="ts">
import { computed, onBeforeUnmount, watch } from "vue";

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

const toneIcon = computed<string>(() => {
  if (props.tone === "danger") return "bi-trash3";
  if (props.tone === "warning") return "bi-exclamation-triangle";
  return "bi-question-circle";
});

const confirmBtnClass = computed<string>(() => {
  if (props.tone === "danger") return "btn-danger";
  if (props.tone === "warning") return "btn-warning text-dark";
  return "btn-primary";
});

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
      document.body.classList.add("overflow-hidden");
    } else {
      document.removeEventListener("keydown", handleKeydown);
      document.body.classList.remove("overflow-hidden");
    }
  },
  { immediate: true }
);

onBeforeUnmount(() => {
  document.removeEventListener("keydown", handleKeydown);
  document.body.classList.remove("overflow-hidden");
});
</script>

<template>
  <Teleport to="body">
    <Transition name="tv-modal-fade">
      <div
        v-if="open"
        class="confirm-modal-backdrop"
        role="dialog"
        aria-modal="true"
        aria-labelledby="confirm-modal-title"
        data-testid="confirm-modal"
        @click.self="!loading && emit('cancel')"
      >
        <div class="confirm-modal-panel bg-white border rounded-4 shadow-lg p-4">
          <div class="d-flex align-items-start gap-3">
            <div
              class="confirm-modal-icon rounded-3 d-flex align-items-center justify-content-center flex-shrink-0"
              :class="`confirm-modal-icon--${tone}`"
              aria-hidden="true"
            >
              <i class="bi fs-5" :class="toneIcon" />
            </div>

            <div class="flex-grow-1 min-w-0 pt-1">
              <h3 id="confirm-modal-title" class="h5 fw-bold text-dark mb-1">
                {{ title }}
              </h3>
              <p class="small text-secondary mb-0 lh-base">
                {{ message }}
              </p>
            </div>

            <button
              type="button"
              class="btn-close flex-shrink-0 mt-1"
              aria-label="Chiudi"
              :disabled="loading"
              @click="emit('cancel')"
            />
          </div>

          <div v-if="$slots.default" class="mt-3 pt-3 border-top">
            <slot />
          </div>

          <div class="d-flex flex-column-reverse flex-sm-row justify-content-end gap-2 mt-4">
            <button
              type="button"
              class="btn btn-light border fw-semibold px-3"
              :disabled="loading"
              data-testid="confirm-modal-cancel-btn"
              @click="emit('cancel')"
            >
              {{ cancelLabel }}
            </button>
            <button
              type="button"
              class="btn fw-semibold px-3 d-inline-flex align-items-center justify-content-center gap-2"
              :class="confirmBtnClass"
              :disabled="loading"
              :data-testid="confirmTestId"
              @click="emit('confirm')"
            >
              <span
                v-if="loading"
                class="spinner-border spinner-border-sm"
                role="status"
                aria-hidden="true"
              />
              <span>{{ loading ? "Attendere..." : confirmLabel }}</span>
            </button>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<style scoped lang="scss">
.confirm-modal-backdrop {
  position: fixed;
  inset: 0;
  background: rgba(15, 23, 42, 0.45);
  backdrop-filter: blur(4px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1rem;
  z-index: 1200;
}

.confirm-modal-panel {
  width: 100%;
  max-width: 440px;
}

.confirm-modal-icon {
  width: 42px;
  height: 42px;

  &--primary {
    background: rgba(27, 73, 101, 0.1);
    color: #1b4965;
  }

  &--warning {
    background: rgba(217, 119, 6, 0.12);
    color: #b45309;
  }

  &--danger {
    background: rgba(220, 38, 38, 0.1);
    color: #dc2626;
  }
}

.tv-modal-fade-enter-active,
.tv-modal-fade-leave-active {
  transition: opacity 0.16s ease;

  .confirm-modal-panel {
    transition: transform 0.16s ease, opacity 0.16s ease;
  }
}

.tv-modal-fade-enter-from,
.tv-modal-fade-leave-to {
  opacity: 0;

  .confirm-modal-panel {
    opacity: 0;
    transform: translateY(8px) scale(0.98);
  }
}
</style>