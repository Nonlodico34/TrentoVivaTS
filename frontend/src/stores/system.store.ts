import { defineStore } from "pinia";
import { ref } from "vue";

export const useSystemStore = defineStore("system", () => {
  const apiStatus = ref<"checking" | "online" | "offline">("checking");
  const lastCheck = ref<string | null>(null);

  async function checkBackendHealth(): Promise<void> {
    apiStatus.value = "checking";
    try {
      const response = await fetch("/health");
      if (!response.ok) {
        apiStatus.value = "offline";
        return;
      }
      const data = (await response.json()) as { status?: string; timestamp?: string };
      apiStatus.value = data.status === "ok" ? "online" : "offline";
      lastCheck.value = data.timestamp ?? new Date().toISOString();
    } catch {
      apiStatus.value = "offline";
    }
  }

  return {
    apiStatus,
    lastCheck,
    checkBackendHealth
  };
});
