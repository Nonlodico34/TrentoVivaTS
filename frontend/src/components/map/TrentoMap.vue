<script setup lang="ts">
import L from "leaflet";
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { MapPinItem } from "@/types/api.types";

const props = withDefaults(
  defineProps<{
    pins: MapPinItem[];
    selectedPinId?: string | null;
    showSpacesLegend?: boolean;
  }>(),
  {
    selectedPinId: null,
    showSpacesLegend: false
  }
);

const emit = defineEmits<{
  (e: "select-pin", pin: MapPinItem): void;
  (e: "clear-selection"): void;
}>();

const mapContainerRef = ref<HTMLElement | null>(null);
let mapInstance: L.Map | null = null;
let markersLayer: L.LayerGroup | null = null;

// Centro storico di Trento (Piazza Duomo / Via Belenzani)
const TRENTO_CENTER: [number, number] = [46.0697, 11.1211];
const DEFAULT_ZOOM = 15;

function createPinIcon(pin: MapPinItem, isSelected: boolean): L.DivIcon {
  const isEvent = pin.kind === "EVENT";
  const fill = isEvent ? "#d9483b" : "#0f766e";
  const ring = isSelected ? "#f59e0b" : "#ffffff";
  const scale = isSelected ? "scale(1.18)" : "scale(1)";
  const labelChar = isEvent ? "E" : "L";

  const html = `
    <div style="
      width: 34px;
      height: 34px;
      border-radius: 50% 50% 50% 0;
      background: ${fill};
      border: 3px solid ${ring};
      transform: rotate(-45deg) ${scale};
      box-shadow: 0 4px 10px rgba(15, 23, 42, 0.32);
      display: flex;
      align-items: center;
      justify-content: center;
      transition: transform 0.15s ease;
    ">
      <span style="
        transform: rotate(45deg);
        color: #ffffff;
        font-weight: 700;
        font-size: 13px;
        font-family: system-ui, sans-serif;
      ">${labelChar}</span>
    </div>
  `;

  return L.divIcon({
    html,
    className: `tv-map-pin tv-map-pin--${pin.kind.toLowerCase()}`,
    iconSize: [34, 34],
    iconAnchor: [17, 34]
  });
}

function renderMarkers(): void {
  if (!mapInstance || !markersLayer) {
    return;
  }

  markersLayer.clearLayers();
  const boundsPoints: [number, number][] = [];

  for (const pin of props.pins) {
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
    mapInstance.fitBounds(bounds, { padding: [48, 48], maxZoom: 16 });
  } else {
    mapInstance.setView(TRENTO_CENTER, DEFAULT_ZOOM);
  }
}

onMounted(() => {
  if (!mapContainerRef.value) {
    return;
  }

  mapInstance = L.map(mapContainerRef.value, {
    center: TRENTO_CENTER,
    zoom: DEFAULT_ZOOM,
    zoomControl: true
  });

  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 19,
    attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(mapInstance);

  mapInstance.on("click", () => {
    emit("clear-selection");
  });

  markersLayer = L.layerGroup().addTo(mapInstance);
  renderMarkers();
});

watch(
  () => [props.pins, props.selectedPinId],
  () => {
    renderMarkers();
  },
  { deep: true }
);

onBeforeUnmount(() => {
  if (mapInstance) {
    mapInstance.remove();
    mapInstance = null;
  }
});
</script>

<template>
  <div class="trento-map-wrapper" data-testid="trento-map">
    <div ref="mapContainerRef" class="trento-map-canvas" aria-label="Mappa interattiva di Trento" />

    <div class="trento-map-legend" aria-label="Legenda pin mappa">
      <div class="legend-item">
        <span class="legend-dot legend-dot--event" />
        <span>Pop-Up & Eventi attivi</span>
      </div>
      <div v-if="showSpacesLegend" class="legend-item">
        <span class="legend-dot legend-dot--space" />
        <span>Locali sfitti (Demo Creatore)</span>
      </div>
    </div>
  </div>
</template>

<style scoped lang="scss">
.trento-map-wrapper {
  position: relative;
  width: 100%;
  height: 520px;
  border-radius: 12px;
  overflow: hidden;
  border: 1px solid #d8dee9;
  background: #eef2f6;
}

.trento-map-canvas {
  width: 100%;
  height: 100%;
  z-index: 1;
}

.trento-map-legend {
  position: absolute;
  bottom: 14px;
  left: 14px;
  z-index: 500;
  background: rgba(255, 255, 255, 0.95);
  backdrop-filter: blur(6px);
  border: 1px solid #cbd5e1;
  border-radius: 8px;
  padding: 8px 12px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 0.85rem;
  box-shadow: 0 4px 12px rgba(15, 23, 42, 0.12);
}

.legend-item {
  display: flex;
  align-items: center;
  gap: 8px;
  color: #1e293b;
  font-weight: 500;
}

.legend-dot {
  width: 12px;
  height: 12px;
  border-radius: 50%;
  display: inline-block;
  border: 2px solid #ffffff;
  box-shadow: 0 0 0 1px rgba(15, 23, 42, 0.25);

  &--event {
    background: #d9483b;
  }

  &--space {
    background: #0f766e;
  }
}
</style>
