<script setup lang="ts">
import L from "leaflet";
import { nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { MapPinItem } from "@/types/api.types";

const props = withDefaults(
  defineProps<{
    pins: MapPinItem[];
    selectedPinId?: string | null;
    showSpacesLegend?: boolean;
    compact?: boolean;
  }>(),
  {
    selectedPinId: null,
    showSpacesLegend: false,
    compact: false
  }
);

const emit = defineEmits<{
  (e: "select-pin", pin: MapPinItem): void;
  (e: "clear-selection"): void;
}>();

const mapContainerRef = ref<HTMLElement | null>(null);
let mapInstance: L.Map | null = null;
let markersLayer: L.LayerGroup | null = null;
let resizeObserver: ResizeObserver | null = null;

const TRENTO_CENTER: [number, number] = [46.0679, 11.1211];
const DEFAULT_ZOOM = 15;

const CARTO_API_KEY = (import.meta.env.VITE_CARTO_API_KEY as string | undefined)?.trim();
const CARTO_TILE_URL = CARTO_API_KEY
  ? `https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=${encodeURIComponent(CARTO_API_KEY)}`
  : "https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png";

function createPinIcon(pin: MapPinItem, isSelected: boolean): L.DivIcon {
  const isEvent = pin.kind === "EVENT";
  const bg = isEvent ? "#FF5722" : "#37474F";
  const glyph = isEvent ? "bi-stars" : "bi-shop-window";
  const ring = isSelected
    ? "0 0 0 4px rgba(59, 102, 102, 0.45), 0 4px 12px rgba(0,0,0,0.32)"
    : "0 4px 12px rgba(0,0,0,0.28)";
  const scale = isSelected ? "scale(1.16)" : "scale(1)";

  const html = `
    <div style="
      width:36px;height:36px;border-radius:50%;
      background:${bg};color:#fff;
      display:flex;align-items:center;justify-content:center;
      border:3px solid #fff;box-shadow:${ring};
      transform:${scale};transition:transform 0.15s ease;
      font-size:15px;">
      <i class="bi ${glyph}"></i>
    </div>
  `;

  return L.divIcon({
    html,
    className: `tv-custom-leaflet-pin tv-map-pin--${pin.kind.toLowerCase()}`,
    iconSize: [36, 36],
    iconAnchor: [18, 18]
  });
}

function renderMarkers(): void {
  if (!mapInstance || !markersLayer) {
    return;
  }

  markersLayer.clearLayers();
  const boundsPoints: [number, number][] = [];

  for (const pin of props.pins) {
    if (!Number.isFinite(pin.latitude) || !Number.isFinite(pin.longitude)) {
      continue;
    }
    const isSelected = props.selectedPinId === pin.id;
    const marker = L.marker([pin.latitude, pin.longitude], {
      icon: createPinIcon(pin, isSelected),
      title: pin.title,
      alt: `${pin.kind === "EVENT" ? "Evento" : "Locale sfitto"}: ${pin.title}`
    });

    marker.on("click", () => {
      emit("select-pin", pin);
    });

    marker.addTo(markersLayer);
    boundsPoints.push([pin.latitude, pin.longitude]);
  }

  if (boundsPoints.length === 1) {
    mapInstance.setView(boundsPoints[0], 16, { animate: true });
  } else if (boundsPoints.length > 1) {
    const bounds = L.latLngBounds(boundsPoints);
    mapInstance.fitBounds(bounds, { padding: [64, 64], maxZoom: 16 });
  } else {
    mapInstance.setView(TRENTO_CENTER, DEFAULT_ZOOM);
  }
}

onMounted(async () => {
  await nextTick();
  if (!mapContainerRef.value) {
    return;
  }

  mapInstance = L.map(mapContainerRef.value, {
    center: TRENTO_CENTER,
    zoom: DEFAULT_ZOOM,
    zoomControl: false,
    scrollWheelZoom: true
  });

  L.tileLayer(CARTO_TILE_URL, {
    maxZoom: 19,
    attribution:
      '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors © <a href="https://carto.com/attributions">CARTO</a>'
  }).addTo(mapInstance);

  mapInstance.on("click", () => {
    emit("clear-selection");
  });

  markersLayer = L.layerGroup().addTo(mapInstance);
  renderMarkers();

  requestAnimationFrame(() => {
    mapInstance?.invalidateSize();
  });

  if (typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver(() => {
      mapInstance?.invalidateSize();
    });
    resizeObserver.observe(mapContainerRef.value);
  }
});

watch(
  () => [props.pins, props.selectedPinId],
  () => {
    renderMarkers();
  },
  { deep: true }
);

onBeforeUnmount(() => {
  if (resizeObserver) {
    resizeObserver.disconnect();
    resizeObserver = null;
  }
  if (mapInstance) {
    mapInstance.remove();
    mapInstance = null;
  }
});
</script>

<template>
  <div
    class="position-relative w-100"
    :class="props.compact ? 'rounded-3 overflow-hidden border' : 'tv-map-canvas-wrap'"
    :style="props.compact ? { height: '280px' } : undefined"
    data-testid="trento-map"
  >
    <div
      ref="mapContainerRef"
      :class="props.compact ? 'w-100 h-100' : 'tv-map-canvas'"
      aria-label="Mappa interattiva di Trento"
    />

    <div
      v-if="!props.compact"
      class="tv-card px-3 py-2 shadow-sm position-absolute d-none d-md-flex flex-column gap-1 small"
      style="bottom: 1.25rem; left: 1.25rem; z-index: 950"
      aria-label="Legenda pin mappa"
    >
      <div class="d-flex align-items-center gap-2 fw-medium">
        <span
          class="rounded-circle d-inline-block"
          style="width: 11px; height: 11px; background: #FF5722"
        />
        <span>Pop-Up & Eventi attivi</span>
      </div>
      <div v-if="props.showSpacesLegend" class="d-flex align-items-center gap-2 fw-medium">
        <span
          class="rounded-circle d-inline-block"
          style="width: 11px; height: 11px; background: #37474F"
        />
        <span>Locali sfitti</span>
      </div>
    </div>
  </div>
</template>
