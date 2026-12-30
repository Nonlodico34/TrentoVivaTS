<script setup lang="ts">
import { resolveApiUrl } from "@/services/httpClient";
import { getCategoryLabel } from "@/utils/statusLabels";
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
    class="tv-card p-2 tv-map-preview-card shadow-lg overflow-hidden position-absolute"
    role="dialog"
    aria-label="Anteprima punto selezionato sulla mappa"
    data-testid="map-preview-card"
  >
    <div class="d-flex gap-2 gap-sm-3 align-items-center w-100 min-w-0">
      <RouterLink
        :to="pin.detailRoute"
        class="d-flex gap-2 gap-sm-3 align-items-center flex-grow-1 min-w-0 text-decoration-none text-reset overflow-hidden"
        data-testid="map-preview-detail-link"
      >
        <div
          class="rounded-3 bg-light d-flex align-items-center justify-content-center flex-shrink-0 overflow-hidden"
          style="width: 84px; height: 84px"
        >
          <img
            v-if="pin.coverImageUrl"
            :src="resolveApiUrl(pin.coverImageUrl)"
            :alt="pin.title"
            class="w-100 h-100 object-fit-cover"
            loading="lazy"
          />
          <i
            v-else
            class="bi fs-2"
            :class="pin.kind === 'EVENT' ? 'bi-shop-window text-primary' : 'bi-building text-success'"
            aria-hidden="true"
          />
        </div>

        <div class="flex-grow-1 min-w-0 overflow-hidden d-flex flex-column gap-1 pe-1">
          <div class="d-flex align-items-center min-w-0">
            <span
              class="tv-meta-tag text-uppercase text-truncate d-inline-block"
              :class="pin.kind === 'EVENT' ? 'tv-meta-tag--primary' : 'tv-meta-tag--success'"
              style="font-size: 0.65rem; max-width: 100%"
            >
              {{ pin.kind === "EVENT" ? `${getCategoryLabel(pin.category)} · ${pin.badgeText}` : `LOCALE SFITTO · ${pin.metaSecondary}` }}
            </span>
          </div>

          <h3 class="h6 fw-bold mb-0 text-truncate" :title="pin.title">{{ pin.title }}</h3>
          <p class="text-secondary small mb-0 text-truncate" :title="pin.address">{{ pin.address }}</p>
          <span class="small fw-semibold text-dark text-truncate">{{ pin.metaPrimary }}</span>
        </div>
      </RouterLink>

      <button
        type="button"
        class="btn-close btn-sm flex-shrink-0 align-self-start m-1"
        aria-label="Chiudi anteprima"
        data-testid="map-preview-close"
        @click.stop="emit('close')"
      />
    </div>
  </aside>
</template>