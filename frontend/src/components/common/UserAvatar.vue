<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import {
  getUserInitials,
  normalizeAvatarUrl,
  type AvatarPreviewStatus
} from "@/utils/avatar";

const props = withDefaults(
  defineProps<{
    src?: string | null;
    name?: string | null;
    size?: number;
    shape?: "circle" | "rounded";
    alt?: string;
  }>(),
  {
    src: "",
    name: "",
    size: 32,
    shape: "circle",
    alt: ""
  }
);

const emit = defineEmits<{
  (e: "status", status: AvatarPreviewStatus): void;
}>();

const imgRef = ref<HTMLImageElement | null>(null);
const loadState = ref<"idle" | "loaded" | "error">("idle");

const trimmedRaw = computed<string>(() => (props.src ?? "").trim());
const safeSrc = computed<string | null>(() => normalizeAvatarUrl(props.src));
const initials = computed<string>(() => getUserInitials(props.name));
const computedAlt = computed<string>(() =>
  props.alt.trim() || (props.name?.trim() ? `Foto profilo di ${props.name.trim()}` : "Foto profilo")
);

const previewStatus = computed<AvatarPreviewStatus>(() => {
  if (!trimmedRaw.value) {
    return "empty";
  }
  if (!safeSrc.value) {
    return "invalid";
  }
  if (loadState.value === "loaded") {
    return "loaded";
  }
  if (loadState.value === "error") {
    return "error";
  }
  return "loading";
});

const boxStyle = computed(() => ({
  width: `${props.size}px`,
  height: `${props.size}px`,
  fontSize: `${Math.max(11, Math.round(props.size * 0.38))}px`
}));

function syncCachedImageState(): void {
  const el = imgRef.value;
  if (!el || !safeSrc.value) {
    return;
  }
  if (el.complete) {
    loadState.value = el.naturalWidth > 0 ? "loaded" : "error";
  }
}

function handleLoad(): void {
  loadState.value = "loaded";
}

function handleError(): void {
  loadState.value = "error";
}

watch(
  safeSrc,
  async () => {
    loadState.value = "idle";
    await nextTick();
    syncCachedImageState();
  },
  { flush: "post" }
);

watch(
  previewStatus,
  (status) => {
    emit("status", status);
  },
  { immediate: true }
);

onMounted(() => {
  syncCachedImageState();
});
</script>

<template>
  <span
    class="tv-avatar-box"
    :class="shape === 'rounded' ? 'rounded-3' : 'rounded-circle'"
    :style="boxStyle"
  >
    <span v-if="initials" class="tv-avatar-fallback" aria-hidden="true">
      {{ initials }}
    </span>
    <i v-else class="bi bi-person-fill tv-avatar-fallback" aria-hidden="true" />
    <img
      v-if="safeSrc"
      :key="safeSrc"
      ref="imgRef"
      :src="safeSrc"
      :alt="computedAlt"
      class="tv-avatar-img"
      :class="{ 'is-ready': previewStatus === 'loaded' }"
      referrerpolicy="no-referrer"
      decoding="async"
      @load="handleLoad"
      @error="handleError"
    />
  </span>
</template>

<style scoped lang="scss">
.tv-avatar-box {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  overflow: hidden;
  background-color: var(--bs-primary, #3b6666);
  color: #ffffff;
  font-weight: 700;
  line-height: 1;
  user-select: none;
  border: 1px solid rgba(15, 23, 42, 0.08);
}

.tv-avatar-fallback {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100%;
}

.tv-avatar-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0;
  transition: opacity 0.16s ease;
}

.tv-avatar-img.is-ready {
  opacity: 1;
}
</style>
