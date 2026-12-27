<script setup lang="ts">
import { computed } from "vue";
import logoTrentoVivaPng from "@/assets/logo_trento_viva.png";

interface Props {
  variant?: "dark" | "light";
  size?: number;
  showText?: boolean;
  hideTextOnMobile?: boolean;
}

const props = withDefaults(defineProps<Props>(), {
  variant: "dark",
  size: 40,
  showText: true,
  hideTextOnMobile: false
});

const textColor = computed(() => (props.variant === "light" ? "#FFFFFF" : "#3B6666"));
</script>

<template>
  <span class="d-inline-flex align-items-center gap-2 text-decoration-none">
    <img
      :src="logoTrentoVivaPng"
      alt="Logo Trento Viva"
      :style="{ height: `${props.size}px`, width: 'auto', objectFit: 'contain' }"
      class="rounded-2"
    />
    <span
      v-if="props.showText"
      class="fw-bold"
      :class="{ 'd-none d-md-inline': props.hideTextOnMobile }"
      :style="{ color: textColor, letterSpacing: '0.04em', fontSize: '1.05rem' }"
    >
      TRENTO VIVA
    </span>
  </span>
</template>