<script setup lang="ts">
import { onMounted } from "vue";
import { useSystemStore } from "@/stores/system.store";

const systemStore = useSystemStore();

onMounted(() => {
  void systemStore.checkBackendHealth();
});
</script>

<template>
  <section class="card">
    <h1>Benvenuto su Trento Viva</h1>
    <p>
      Scopri i locali commerciali sfitti disponibili per affitti temporanei (1–30 giorni) e gli
      eventi pop-up attivi nel centro storico di Trento.
    </p>

    <div>
      <strong>Stato API Backend: </strong>
      <span
        class="status-pill"
        :class="systemStore.apiStatus === 'online' ? 'status-pill--ok' : 'status-pill--warn'"
      >
        {{
          systemStore.apiStatus === "online"
            ? "Connesso"
            : systemStore.apiStatus === "checking"
              ? "Verifica in corso..."
              : "Backend non raggiungibile"
        }}
      </span>
    </div>
  </section>
</template>
