<script setup lang="ts">
import { computed, ref, watch } from "vue";

export interface GalleryItem {
  url: string;
  caption?: string | null;
}

const props = withDefaults(
  defineProps<{
    items: GalleryItem[];
    altFallback?: string;
    heightPx?: number;
  }>(),
  {
    altFallback: "Immagine",
    heightPx: 360
  }
);

const activeIndex = ref(0);

watch(
  () => props.items.length,
  (len) => {
    if (len === 0) activeIndex.value = 0;
    else if (activeIndex.value >= len) activeIndex.value = len - 1;
  }
);

const current = computed(() => props.items[activeIndex.value] ?? null);
const hasMultiple = computed(() => props.items.length > 1);

function prev(): void {
  if (props.items.length <= 1) return;
  activeIndex.value = (activeIndex.value - 1 + props.items.length) % props.items.length;
}

function next(): void {
  if (props.items.length <= 1) return;
  activeIndex.value = (activeIndex.value + 1) % props.items.length;
}
</script>

<template>
  <section v-if="current" class="tv-gallery my-4" :aria-label="`Galleria fotografica: ${altFallback}`">
    <div
      class="tv-gallery-stage position-relative rounded-4 overflow-hidden bg-light border"
      :style="{ height: `${heightPx}px` }"
    >
      <img
        :src="current.url"
        :alt="current.caption || `${altFallback} (${activeIndex + 1} di ${items.length})`"
        class="w-100 h-100 object-fit-cover d-block"
      />

      <span
        v-if="hasMultiple"
        class="position-absolute top-0 end-0 m-3 px-2 py-1 rounded-pill bg-dark bg-opacity-75 text-white small fw-semibold"
        style="font-size: 0.78rem"
      >
        {{ activeIndex + 1 }} / {{ items.length }}
      </span>

      <button
        v-if="hasMultiple"
        type="button"
        class="tv-gallery-nav tv-gallery-nav--prev"
        aria-label="Immagine precedente"
        @click="prev"
      >
        <i class="bi bi-chevron-left" aria-hidden="true" />
      </button>

      <button
        v-if="hasMultiple"
        type="button"
        class="tv-gallery-nav tv-gallery-nav--next"
        aria-label="Immagine successiva"
        @click="next"
      >
        <i class="bi bi-chevron-right" aria-hidden="true" />
      </button>

      <span
        v-if="current.caption"
        class="rounded-2 bg-dark bg-opacity-75 text-white small position-absolute bottom-0 start-0 m-3 px-3 py-2"
      >
        {{ current.caption }}
      </span>
    </div>

    <div v-if="hasMultiple" class="d-flex gap-2 mt-2 overflow-auto pb-1">
      <button
        v-for="(item, idx) in items"
        :key="`${item.url}-${idx}`"
        type="button"
        class="btn p-0 rounded-3 overflow-hidden border flex-shrink-0 tv-gallery-thumb"
        :class="idx === activeIndex ? 'is-active' : ''"
        style="width: 88px; height: 60px"
        :aria-label="`Mostra foto ${idx + 1}`"
        :aria-pressed="idx === activeIndex"
        @click="activeIndex = idx"
      >
        <img
          :src="item.url"
          :alt="item.caption || `Miniatura ${idx + 1}`"
          class="w-100 h-100 object-fit-cover d-block"
        />
      </button>
    </div>
  </section>
</template>

<style scoped lang="scss">
.tv-gallery-nav {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 38px;
  height: 38px;
  border-radius: 50%;
  border: 1px solid rgba(255, 255, 255, 0.7);
  background: rgba(255, 255, 255, 0.92);
  color: #1e2424;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 1rem;
  box-shadow: 0 2px 8px rgba(15, 23, 42, 0.22);
  cursor: pointer;
  transition: transform 0.15s ease, background-color 0.15s ease;

  &:hover,
  &:focus-visible {
    background: #ffffff;
    transform: translateY(-50%) scale(1.06);
    outline: none;
  }
}

.tv-gallery-nav--prev {
  left: 0.85rem;
}

.tv-gallery-nav--next {
  right: 0.85rem;
}

.tv-gallery-thumb {
  border-color: transparent !important;
  opacity: 0.72;
  transition: opacity 0.15s ease, border-color 0.15s ease;

  &:hover,
  &:focus-visible {
    opacity: 1;
    outline: none;
  }

  &.is-active {
    opacity: 1;
    border: 2px solid var(--tv-primary, #3b6666) !important;
  }
}
</style>