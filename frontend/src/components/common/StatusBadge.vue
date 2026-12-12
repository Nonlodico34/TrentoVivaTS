<script setup lang="ts">
import { computed } from "vue";
import type { SpaceStatus } from "@/types/api.types";

const props = withDefaults(
  defineProps<{
    status: SpaceStatus;
    size?: "sm" | "md";
    customLabel?: string;
  }>(),
  {
    size: "md",
    customLabel: undefined
  }
);

const defaultLabels: Record<SpaceStatus, string> = {
  PENDING_VALIDATION: "In validazione",
  FREE: "Pubblicato",
  OCCUPIED: "Occupato",
  SUSPENDED: "Sospeso",
  REJECTED: "Rifiutato"
};

const variantClasses: Record<SpaceStatus, string> = {
  PENDING_VALIDATION: "status-badge--pending",
  FREE: "status-badge--free",
  OCCUPIED: "status-badge--occupied",
  SUSPENDED: "status-badge--suspended",
  REJECTED: "status-badge--rejected"
};

const resolvedLabel = computed<string>(() => props.customLabel ?? defaultLabels[props.status]);
const resolvedVariant = computed<string>(() => variantClasses[props.status]);
</script>

<template>
  <span
    class="status-badge"
    :class="[resolvedVariant, `status-badge--${size}`]"
    :data-status="status"
  >
    <span class="status-dot" aria-hidden="true"></span>
    <span>{{ resolvedLabel }}</span>
  </span>
</template>

<style scoped lang="scss">
.status-badge {
  display: inline-flex;
  align-items: center;
  gap: 0.35rem;
  border-radius: 999px;
  font-weight: 700;
  line-height: 1.2;
  white-space: nowrap;

  &--sm {
    font-size: 0.74rem;
    padding: 2px 8px;
  }

  &--md {
    font-size: 0.8rem;
    padding: 3px 10px;
  }

  &--free {
    background: #dcfce7;
    color: #166534;
  }

  &--pending {
    background: #fef3c7;
    color: #92400e;
  }

  &--suspended {
    background: #e2e8f0;
    color: #334155;
  }

  &--rejected {
    background: #fee2e2;
    color: #991b1b;
  }

  &--occupied {
    background: #dbeafe;
    color: #1e40af;
  }
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: currentColor;
}
</style>
