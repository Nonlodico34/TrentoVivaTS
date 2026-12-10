<script setup lang="ts">
import { RouterLink } from "vue-router";
import type { MapPinItem } from "@/types/api.types";

defineProps<{
  pin: MapPinItem;
}>();

const emit = defineEmits<{
  (e: "close"): void;
}>();
</script>

<template>
  <aside
    class="map-preview-card"
    role="dialog"
    aria-label="Anteprima punto selezionato sulla mappa"
    data-testid="map-preview-card"
  >
    <button
      type="button"
      class="preview-close-btn"
      aria-label="Chiudi anteprima"
      data-testid="map-preview-close"
      @click="emit('close')"
    >
      ×
    </button>

    <div v-if="pin.coverImageUrl" class="preview-media">
      <img :src="pin.coverImageUrl" :alt="pin.title" loading="lazy" />
    </div>

    <div class="preview-body">
      <div class="preview-badges">
        <span
          class="kind-pill"
          :class="pin.kind === 'EVENT' ? 'kind-pill--event' : 'kind-pill--space'"
        >
          {{ pin.kind === "EVENT" ? "Pop-Up / Evento" : "Locale Sfitto" }}
        </span>
        <span class="status-pill">{{ pin.badgeText }}</span>
      </div>

      <h3 class="preview-title">{{ pin.title }}</h3>
      <p class="preview-address">{{ pin.address }}</p>

      <div class="preview-meta">
        <span>{{ pin.metaPrimary }}</span>
        <span>{{ pin.metaSecondary }}</span>
      </div>

      <RouterLink
        :to="pin.detailRoute"
        class="preview-cta"
        data-testid="map-preview-detail-link"
      >
        Apri dettaglio →
      </RouterLink>
    </div>
  </aside>
</template>

<style scoped lang="scss">
.map-preview-card {
  position: absolute;
  top: 16px;
  right: 16px;
  z-index: 650;
  width: min(340px, calc(100% - 32px));
  background: rgba(255, 255, 255, 0.98);
  backdrop-filter: blur(8px);
  border: 1px solid #cbd5e1;
  border-radius: 14px;
  overflow: hidden;
  box-shadow: 0 14px 32px rgba(15, 23, 42, 0.22);
}

.preview-close-btn {
  position: absolute;
  top: 10px;
  right: 10px;
  z-index: 2;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  border: 1px solid #cbd5e1;
  background: rgba(255, 255, 255, 0.92);
  color: #0f172a;
  font-size: 1.2rem;
  line-height: 1;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}

.preview-media {
  width: 100%;
  height: 132px;
  background: #e2e8f0;

  img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
}

.preview-body {
  padding: 14px 16px 16px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.preview-badges {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  padding-right: 28px;
}

.kind-pill {
  font-size: 0.75rem;
  font-weight: 700;
  padding: 3px 9px;
  border-radius: 999px;

  &--event {
    background: #fee2e2;
    color: #991b1b;
  }

  &--space {
    background: #ccfbf1;
    color: #115e59;
  }
}

.status-pill {
  font-size: 0.75rem;
  font-weight: 600;
  color: #0f766e;
  background: #f0fdfa;
  border: 1px solid #99f6e4;
  padding: 2px 8px;
  border-radius: 999px;
}

.preview-title {
  margin: 0;
  font-size: 1.05rem;
  line-height: 1.3;
  color: #0f172a;
}

.preview-address {
  margin: 0;
  font-size: 0.85rem;
  color: #475569;
}

.preview-meta {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 6px;
  font-size: 0.82rem;
  color: #334155;
  background: #f8fafc;
  padding: 7px 10px;
  border-radius: 8px;
}

.preview-cta {
  margin-top: 4px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 9px 14px;
  border-radius: 8px;
  background: #0f766e;
  color: #ffffff;
  font-weight: 700;
  font-size: 0.9rem;
  text-decoration: none;
  transition: background 0.15s ease;

  &:hover {
    background: #115e59;
  }
}
</style>
