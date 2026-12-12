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
    class="tv-card p-3 tv-map-preview-card shadow-lg"
    role="dialog"
    aria-label="Anteprima punto selezionato sulla mappa"
    data-testid="map-preview-card"
  >
    <div class="d-flex gap-3 align-items-center">
      <div
        class="rounded-3 bg-light d-flex align-items-center justify-content-center flex-shrink-0 overflow-hidden"
        style="width: 92px; height: 92px"
      >
        <img
          v-if="pin.coverImageUrl"
          :src="pin.coverImageUrl"
          :alt="pin.title"
          class="w-100 h-100 object-fit-cover"
          loading="lazy"
        />
        <i
          v-else
          class="bi fs-1"
          :class="pin.kind === 'EVENT' ? 'bi-shop-window text-primary' : 'bi-building text-success'"
          aria-hidden="true"
        />
      </div>

      <div class="flex-grow-1 min-w-0">
        <div class="d-flex justify-content-between align-items-center mb-1 gap-2">
          <span
            class="badge text-uppercase"
            :class="
              pin.kind === 'EVENT'
                ? 'bg-primary text-white'
                : 'bg-success-subtle text-success'
            "
            style="font-size: 0.68rem"
          >
            {{ pin.kind === "EVENT" ? `${pin.category} · ${pin.badgeText}` : `LOCALE SFITTO · ${pin.metaSecondary}` }}
          </span>

          <button
            type="button"
            class="btn-close btn-sm"
            aria-label="Chiudi anteprima"
            data-testid="map-preview-close"
            @click="emit('close')"
          />
        </div>

        <h3 class="h6 fw-bold mb-1 text-truncate">{{ pin.title }}</h3>
        <p class="text-secondary small mb-2 text-truncate">
          {{ pin.address }} • <strong>{{ pin.metaPrimary }}</strong>
        </p>

        <RouterLink
          :to="pin.detailRoute"
          class="btn btn-primary btn-sm w-100 rounded-pill"
          data-testid="map-preview-detail-link"
        >
          {{ pin.kind === "EVENT" ? "Scopri di più" : "Dettagli e Prenotazione Flash" }}
        </RouterLink>
      </div>
    </div>
  </aside>
</template>
