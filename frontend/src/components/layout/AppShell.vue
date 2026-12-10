<script setup lang="ts">
import { RouterLink } from "vue-router";
</script>

<template>
  <div class="app-shell">
    <header class="app-header">
      <RouterLink to="/" class="brand-mark">
        <span>Trento Viva</span>
      </RouterLink>
      <nav class="nav-links" aria-label="Navigazione principale">
        <RouterLink to="/">Mappa Trento</RouterLink>
        <RouterLink to="/explore/list">Elenco Eventi</RouterLink>
      </nav>
    </header>

    <main class="app-main">
      <slot />
    </main>

    <footer class="app-footer">
      Trento Viva — Piattaforma per la rigenerazione urbana e gli affitti flash nel centro storico
    </footer>
  </div>
</template>
