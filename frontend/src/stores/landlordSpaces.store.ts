import { defineStore } from "pinia";
import { computed, ref, watch } from "vue";
import { useToastStore } from "@/stores/toast.store";
import { HttpClientError, httpClient } from "@/services/httpClient";
import type {
  CreateLandlordSpacePayload,
  GeocodeAddressResponse,
  LandlordSpaceDetail,
  SpaceMediaKind,
  UnavailablePeriodItem,
  UpdateLandlordSpacePayload
} from "@/types/api.types";

export const useLandlordSpacesStore = defineStore("landlordSpaces", () => {
  const spaces = ref<LandlordSpaceDetail[]>([]);
  const currentSpace = ref<LandlordSpaceDetail | null>(null);
  const loading = ref<boolean>(false);
  const actionLoading = ref<boolean>(false);
  const errorMessage = ref<string | null>(null);
  const toastStore = useToastStore();
  watch(errorMessage, (msg) => {
    if (msg) toastStore.error(msg);
  });

  const stats = computed(() => {
    const all = spaces.value;
    return {
      total: all.length,
      free: all.filter((s) => s.status === "FREE").length,
      pending: all.filter((s) => s.status === "PENDING_VALIDATION").length,
      suspended: all.filter((s) => s.status === "SUSPENDED").length,
      rejected: all.filter((s) => s.status === "REJECTED").length,
      occupied: all.filter((s) => s.status === "OCCUPIED").length
    };
  });

  function upsertSpaceInList(updated: LandlordSpaceDetail): void {
    const idx = spaces.value.findIndex((s) => s.id === updated.id);
    if (idx === -1) {
      spaces.value.unshift(updated);
    } else {
      spaces.value[idx] = updated;
    }
    if (currentSpace.value?.id === updated.id) {
      currentSpace.value = updated;
    }
  }

  async function fetchMySpaces(): Promise<LandlordSpaceDetail[]> {
    loading.value = true;
    errorMessage.value = null;
    try {
      const response = await httpClient.get<{ data: LandlordSpaceDetail[] }>("/api/v1/landlord/spaces");
      spaces.value = response.data;
      return response.data;
    } catch (err) {
      errorMessage.value =
        err instanceof HttpClientError
          ? err.message
          : "Impossibile caricare l'elenco dei tuoi locali.";
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function fetchMySpaceById(spaceId: string): Promise<LandlordSpaceDetail> {
    loading.value = true;
    errorMessage.value = null;
    try {
      const detail = await httpClient.get<LandlordSpaceDetail>(`/api/v1/landlord/spaces/${spaceId}`);
      currentSpace.value = detail;
      upsertSpaceInList(detail);
      return detail;
    } catch (err) {
      errorMessage.value =
        err instanceof HttpClientError ? err.message : "Locale non trovato o non accessibile.";
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function createSpace(payload: CreateLandlordSpacePayload): Promise<LandlordSpaceDetail> {
    actionLoading.value = true;
    errorMessage.value = null;
    try {
      const created = await httpClient.post<LandlordSpaceDetail>("/api/v1/landlord/spaces", payload);
      upsertSpaceInList(created);
      currentSpace.value = created;
      return created;
    } catch (err) {
      errorMessage.value =
        err instanceof HttpClientError ? err.message : "Errore durante il salvataggio del locale.";
      throw err;
    } finally {
      actionLoading.value = false;
    }
  }

  async function updateSpace(
    spaceId: string,
    payload: UpdateLandlordSpacePayload
  ): Promise<LandlordSpaceDetail> {
    actionLoading.value = true;
    errorMessage.value = null;
    try {
      const updated = await httpClient.patch<LandlordSpaceDetail>(
        `/api/v1/landlord/spaces/${spaceId}`,
        payload
      );
      upsertSpaceInList(updated);
      return updated;
    } catch (err) {
      errorMessage.value =
        err instanceof HttpClientError ? err.message : "Errore durante l'aggiornamento del locale.";
      throw err;
    } finally {
      actionLoading.value = false;
    }
  }

  async function suspendSpace(spaceId: string): Promise<LandlordSpaceDetail> {
    actionLoading.value = true;
    errorMessage.value = null;
    try {
      const updated = await httpClient.patch<LandlordSpaceDetail>(
        `/api/v1/landlord/spaces/${spaceId}/suspend`
      );
      upsertSpaceInList(updated);
      return updated;
    } catch (err) {
      errorMessage.value =
        err instanceof HttpClientError ? err.message : "Impossibile sospendere il locale.";
      throw err;
    } finally {
      actionLoading.value = false;
    }
  }

  async function reactivateSpace(spaceId: string): Promise<LandlordSpaceDetail> {
    actionLoading.value = true;
    errorMessage.value = null;
    try {
      const updated = await httpClient.patch<LandlordSpaceDetail>(
        `/api/v1/landlord/spaces/${spaceId}/reactivate`
      );
      upsertSpaceInList(updated);
      return updated;
    } catch (err) {
      errorMessage.value =
        err instanceof HttpClientError ? err.message : "Impossibile riattivare il locale.";
      throw err;
    } finally {
      actionLoading.value = false;
    }
  }

  async function deleteSpace(spaceId: string): Promise<void> {
    actionLoading.value = true;
    errorMessage.value = null;
    try {
      await httpClient.delete(`/api/v1/landlord/spaces/${spaceId}`);
      spaces.value = spaces.value.filter((s) => s.id !== spaceId);
      if (currentSpace.value?.id === spaceId) {
        currentSpace.value = null;
      }
    } catch (err) {
      errorMessage.value =
        err instanceof HttpClientError ? err.message : "Impossibile eliminare il locale.";
      throw err;
    } finally {
      actionLoading.value = false;
    }
  }

  async function setUnavailablePeriods(
    spaceId: string,
    unavailablePeriods: Array<Pick<UnavailablePeriodItem, "startDate" | "endDate" | "reason">>
  ): Promise<LandlordSpaceDetail> {
    actionLoading.value = true;
    errorMessage.value = null;
    try {
      const updated = await httpClient.put<LandlordSpaceDetail>(
        `/api/v1/landlord/spaces/${spaceId}/unavailable-periods`,
        { unavailablePeriods }
      );
      upsertSpaceInList(updated);
      return updated;
    } catch (err) {
      errorMessage.value =
        err instanceof HttpClientError
          ? err.message
          : "Impossibile aggiornare le date di indisponibilità.";
      throw err;
    } finally {
      actionLoading.value = false;
    }
  }

  async function uploadSpaceMedia(
    spaceId: string,
    file: File,
    kind: SpaceMediaKind,
    caption?: string
  ): Promise<LandlordSpaceDetail> {
    actionLoading.value = true;
    errorMessage.value = null;
    try {
      const formData = new FormData();
      formData.append("kind", kind);
      if (caption && caption.trim()) {
        formData.append("caption", caption.trim());
      }
      formData.append("file", file);

      const updated = await httpClient.postFormData<LandlordSpaceDetail>(
        `/api/v1/landlord/spaces/${spaceId}/media`,
        formData
      );
      upsertSpaceInList(updated);
      return updated;
    } catch (err) {
      errorMessage.value =
        err instanceof HttpClientError ? err.message : "Errore durante il caricamento del file.";
      throw err;
    } finally {
      actionLoading.value = false;
    }
  }

  async function reorderSpacePhotos(spaceId: string, mediaIds: string[]): Promise<LandlordSpaceDetail> {
    actionLoading.value = true;
    errorMessage.value = null;
    try {
      const updated = await httpClient.patch<LandlordSpaceDetail>(
        `/api/v1/landlord/spaces/${spaceId}/media/reorder`,
        { mediaIds }
      );
      upsertSpaceInList(updated);
      return updated;
    } catch (err) {
      errorMessage.value =
        err instanceof HttpClientError ? err.message : "Errore durante il riordinamento delle foto.";
      throw err;
    } finally {
      actionLoading.value = false;
    }
  }

  async function deleteSpaceMedia(spaceId: string, mediaId: string): Promise<LandlordSpaceDetail> {
    actionLoading.value = true;
    errorMessage.value = null;
    try {
      const updated = await httpClient.delete<LandlordSpaceDetail>(
        `/api/v1/landlord/spaces/${spaceId}/media/${mediaId}`
      );
      upsertSpaceInList(updated);
      return updated;
    } catch (err) {
      errorMessage.value =
        err instanceof HttpClientError ? err.message : "Errore durante l'eliminazione dell'allegato.";
      throw err;
    } finally {
      actionLoading.value = false;
    }
  }

  async function geocodeAddress(
    address: string,
    district?: string
  ): Promise<GeocodeAddressResponse> {
    return httpClient.post<GeocodeAddressResponse>("/api/v1/landlord/spaces/geocode", {
      address: address.trim(),
      ...(district ? { district } : {})
    });
  }

  return {
    spaces,
    currentSpace,
    loading,
    actionLoading,
    errorMessage,
    stats,
    fetchMySpaces,
    fetchMySpaceById,
    geocodeAddress,
    createSpace,
    updateSpace,
    suspendSpace,
    reactivateSpace,
    deleteSpace,
    reorderSpacePhotos,
    setUnavailablePeriods,
    uploadSpaceMedia,
    deleteSpaceMedia
  };
});
