import { defineStore } from "pinia";
import { ref, watch } from "vue";
import { useToastStore } from "@/stores/toast.store";
import { HttpClientError, httpClient } from "@/services/httpClient";
import type { AdminSpaceDetail } from "@/types/api.types";

export const useAdminSpacesStore = defineStore("adminSpaces", () => {
  const pendingSpaces = ref<AdminSpaceDetail[]>([]);
  const selectedSpace = ref<AdminSpaceDetail | null>(null);
  const loading = ref<boolean>(false);
  const actionLoading = ref<boolean>(false);
  const errorMessage = ref<string | null>(null);
  const toastStore = useToastStore();
  watch(errorMessage, (msg) => {
    if (msg) toastStore.error(msg);
  });

  async function fetchPendingSpaces(): Promise<AdminSpaceDetail[]> {
    loading.value = true;
    errorMessage.value = null;
    try {
      const response = await httpClient.get<{ data: AdminSpaceDetail[] }>(
        "/api/v1/admin/spaces/pending"
      );
      pendingSpaces.value = response.data;

      if (response.data.length === 0) {
        selectedSpace.value = null;
      } else if (
        !selectedSpace.value ||
        !response.data.some((s) => s.id === selectedSpace.value?.id)
      ) {
        selectedSpace.value = response.data[0];
      } else {
        const refreshed = response.data.find((s) => s.id === selectedSpace.value?.id) ?? null;
        selectedSpace.value = refreshed;
      }

      return response.data;
    } catch (err) {
      errorMessage.value =
        err instanceof HttpClientError
          ? err.message
          : "Impossibile caricare i locali in attesa di validazione.";
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function fetchSpaceById(spaceId: string): Promise<AdminSpaceDetail> {
    loading.value = true;
    errorMessage.value = null;
    try {
      const detail = await httpClient.get<AdminSpaceDetail>(`/api/v1/admin/spaces/${spaceId}`);
      selectedSpace.value = detail;
      return detail;
    } catch (err) {
      errorMessage.value =
        err instanceof HttpClientError ? err.message : "Dettaglio locale non disponibile.";
      throw err;
    } finally {
      loading.value = false;
    }
  }

  function selectSpace(space: AdminSpaceDetail): void {
    selectedSpace.value = space;
    errorMessage.value = null;
  }

  async function approveSpace(spaceId: string): Promise<AdminSpaceDetail> {
    actionLoading.value = true;
    errorMessage.value = null;
    try {
      const approved = await httpClient.post<AdminSpaceDetail>(
        `/api/v1/admin/spaces/${spaceId}/approve`
      );
      pendingSpaces.value = pendingSpaces.value.filter((s) => s.id !== spaceId);
      selectedSpace.value = pendingSpaces.value[0] ?? null;
      return approved;
    } catch (err) {
      errorMessage.value =
        err instanceof HttpClientError ? err.message : "Errore durante l'approvazione del locale.";
      throw err;
    } finally {
      actionLoading.value = false;
    }
  }

  async function rejectSpace(spaceId: string, rejectionReason: string): Promise<AdminSpaceDetail> {
    actionLoading.value = true;
    errorMessage.value = null;
    try {
      const rejected = await httpClient.post<AdminSpaceDetail>(
        `/api/v1/admin/spaces/${spaceId}/reject`,
        { rejectionReason }
      );
      pendingSpaces.value = pendingSpaces.value.filter((s) => s.id !== spaceId);
      selectedSpace.value = pendingSpaces.value[0] ?? null;
      return rejected;
    } catch (err) {
      errorMessage.value =
        err instanceof HttpClientError ? err.message : "Errore durante il rifiuto del locale.";
      throw err;
    } finally {
      actionLoading.value = false;
    }
  }

  return {
    pendingSpaces,
    selectedSpace,
    loading,
    actionLoading,
    errorMessage,
    fetchPendingSpaces,
    fetchSpaceById,
    selectSpace,
    approveSpace,
    rejectSpace
  };
});
