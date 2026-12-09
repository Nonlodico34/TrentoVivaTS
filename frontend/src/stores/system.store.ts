import { defineStore } from "pinia";
import { ref } from "vue";
import { httpClient } from "@/services/httpClient";
import type { HealthResponse } from "@/types/api.types";

export const useSystemStore = defineStore("system", () => {
  const apiStatus = ref<"checking" | "online" | "offline">("checking");
  const databaseStatus = ref<HealthResponse["database"]>("disconnected");
  const lastCheck = ref<string | null>(null);

  async function checkBackendHealth(): Promise<void> {
    apiStatus.value = "checking";
    try {
      const data = await httpClient.get<HealthResponse>("/health");
      apiStatus.value = data.status === "ok" ? "online" : "offline";
      databaseStatus.value = data.database;
      lastCheck.value = data.timestamp;
    } catch {
      apiStatus.value = "offline";
      databaseStatus.value = "disconnected";
    }
  }

  return {
    apiStatus,
    databaseStatus,
    lastCheck,
    checkBackendHealth
  };
});
