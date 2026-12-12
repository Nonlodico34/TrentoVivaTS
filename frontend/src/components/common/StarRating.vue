<script setup lang="ts">
interface Props {
  rating?: number;
  count?: number;
}

const props = defineProps<Props>();
</script>

<template>
  <span v-if="!props.rating || props.rating <= 0" class="text-secondary small">
    Nessuna recensione
  </span>
  <span v-else class="d-inline-flex align-items-center gap-1 fw-semibold small">
    <i class="bi bi-star-fill text-primary" aria-hidden="true" />
    <span>{{ props.rating.toFixed(1) }}</span>
    <span v-if="typeof props.count === 'number'" class="text-secondary fw-normal">
      ({{ props.count }})
    </span>
  </span>
</template>
