<script setup lang="ts">
import { computed } from "vue";
import { RouterView, useRoute } from "vue-router";
import ToastContainer from "@/components/common/ToastContainer.vue";
import AppShell from "@/components/layout/AppShell.vue";

const route = useRoute();
const isFullScreenLayout = computed(() => Boolean(route.meta.fullScreenLayout));
</script>

<template>
  <div v-if="isFullScreenLayout" class="tv-fullscreen-scroll">
    <RouterView />
  </div>
  <AppShell v-else>
    <RouterView />
  </AppShell>
  <ToastContainer />
</template>
