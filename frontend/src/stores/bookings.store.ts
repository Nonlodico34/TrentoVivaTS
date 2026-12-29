import { defineStore } from "pinia";
import { ref, watch } from "vue";
import { useToastStore } from "@/stores/toast.store";
import { HttpClientError, httpClient } from "@/services/httpClient";
import type {
  AcceptContractResponse,
  BookingContractDetail,
  BookingDetail,
  PaymentCheckoutResponse,
  PaymentConfigResponse,
  PaymentTransactionDetail,
  StripeSessionResponse
} from "@/types/api.types";

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `idem-${crypto.randomUUID()}`;
  }
  return `idem-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export const useBookingsStore = defineStore("bookings", () => {
  const creatorBookings = ref<BookingDetail[]>([]);
  const landlordBookings = ref<BookingDetail[]>([]);
  const activeBooking = ref<BookingDetail | null>(null);
  const activeContract = ref<BookingContractDetail | null>(null);
  const activeTransactions = ref<PaymentTransactionDetail[]>([]);
  const transactionsByBooking = ref<Record<string, PaymentTransactionDetail[]>>({});
  const paymentConfig = ref<PaymentConfigResponse | null>(null);
  const loading = ref<boolean>(false);
  const errorMessage = ref<string | null>(null);
  const toastStore = useToastStore();
  watch(errorMessage, (msg) => {
    if (msg) toastStore.error(msg);
  });

  function extractError(err: unknown, fallback: string): string {
    if (err instanceof HttpClientError) {
      return err.message;
    }
    return fallback;
  }

  async function fetchPaymentConfig(forceRefresh = false): Promise<PaymentConfigResponse> {
    if (paymentConfig.value && !forceRefresh) {
      return paymentConfig.value;
    }
    try {
      const cfg = await httpClient.get<PaymentConfigResponse>("/api/v1/payments/config");
      paymentConfig.value = cfg;
      return cfg;
    } catch {
      const fallback: PaymentConfigResponse = {
        stripeEnabled: false,
        stripeMode: "disabled",
        publishableKey: null,
        webhookConfigured: false,
        simulatedFallbackEnabled: true,
        defaultProvider: "SIMULATED_PCI_GATEWAY"
      };
      paymentConfig.value = fallback;
      return fallback;
    }
  }

  async function createFlashBooking(payload: {
    spaceId: string;
    startDate: string;
    endDate: string;
    transienceReason?: string;
  }): Promise<BookingDetail> {
    loading.value = true;
    errorMessage.value = null;
    try {
      const created = await httpClient.post<BookingDetail>("/api/v1/bookings", payload);
      activeBooking.value = created;
      activeTransactions.value = [];
      return created;
    } catch (err) {
      errorMessage.value = extractError(err, "Impossibile creare la richiesta di prenotazione.");
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function fetchBookingTransactions(bookingId: string): Promise<PaymentTransactionDetail[]> {
    try {
      const res = await httpClient.get<{ data: PaymentTransactionDetail[] }>(
        `/api/v1/payments/bookings/${bookingId}/transactions`
      );
      transactionsByBooking.value = {
        ...transactionsByBooking.value,
        [bookingId]: res.data
      };
      if (activeBooking.value?.id === bookingId) {
        activeTransactions.value = res.data;
      }
      return res.data;
    } catch {
      return [];
    }
  }

  async function fetchBookingAndContract(bookingId: string): Promise<{
    booking: BookingDetail;
    contract: BookingContractDetail;
  }> {
    loading.value = true;
    errorMessage.value = null;
    try {
      const [booking, contract, txRes] = await Promise.all([
        httpClient.get<BookingDetail>(`/api/v1/bookings/${bookingId}`),
        httpClient.get<BookingContractDetail>(`/api/v1/bookings/${bookingId}/contract`),
        httpClient
          .get<{ data: PaymentTransactionDetail[] }>(
            `/api/v1/payments/bookings/${bookingId}/transactions`
          )
          .catch(() => ({ data: [] as PaymentTransactionDetail[] }))
      ]);
      activeBooking.value = booking;
      activeContract.value = contract;
      activeTransactions.value = txRes.data;
      transactionsByBooking.value = {
        ...transactionsByBooking.value,
        [bookingId]: txRes.data
      };
      return { booking, contract };
    } catch (err) {
      errorMessage.value = extractError(err, "Errore nel caricamento della prenotazione o del contratto.");
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function acceptOrRejectContract(
    bookingId: string,
    accepted: boolean,
    rejectionReason?: string
  ): Promise<AcceptContractResponse> {
    loading.value = true;
    errorMessage.value = null;
    try {
      const res = await httpClient.post<AcceptContractResponse>(
        `/api/v1/bookings/${bookingId}/accept`,
        { accepted, ...(rejectionReason ? { rejectionReason } : {}) }
      );
      activeBooking.value = res.booking;
      activeContract.value = res.contract;
      return res;
    } catch (err) {
      errorMessage.value = extractError(err, "Errore durante l'accettazione o il rifiuto del contratto.");
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function createStripeSession(
    bookingId: string,
    idempotencyKey: string = generateIdempotencyKey()
  ): Promise<StripeSessionResponse> {
    loading.value = true;
    errorMessage.value = null;
    try {
      return await httpClient.post<StripeSessionResponse>("/api/v1/payments/stripe/session", {
        bookingId,
        idempotencyKey
      });
    } catch (err) {
      errorMessage.value = extractError(
        err,
        "Impossibile avviare la sessione Stripe Checkout."
      );
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function confirmStripeSession(
    bookingId: string,
    sessionId: string
  ): Promise<PaymentCheckoutResponse> {
    loading.value = true;
    errorMessage.value = null;
    try {
      const res = await httpClient.post<PaymentCheckoutResponse>(
        "/api/v1/payments/stripe/confirm-session",
        {
          bookingId,
          sessionId
        }
      );
      activeBooking.value = res.booking;
      await fetchBookingTransactions(bookingId);
      return res;
    } catch (err) {
      errorMessage.value = extractError(
        err,
        "Impossibile confermare la sessione di pagamento Stripe."
      );
      // Aggiorna prenotazione e transazioni anche in caso di rimborso automatico per conflict (409)
      try {
        const refreshed = await httpClient.get<BookingDetail>(`/api/v1/bookings/${bookingId}`);
        activeBooking.value = refreshed;
      } catch {
        // lascia lo stato corrente se il refresh fallisce
      }
      await fetchBookingTransactions(bookingId);
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function checkoutPayment(
    bookingId: string,
    simulatedOutcome: "PAID" | "FAILED" | "TIMEOUT" = "PAID",
    idempotencyKey: string = generateIdempotencyKey()
  ): Promise<PaymentCheckoutResponse> {
    loading.value = true;
    errorMessage.value = null;
    try {
      const res = await httpClient.post<PaymentCheckoutResponse>("/api/v1/payments/checkout", {
        bookingId,
        simulatedOutcome,
        idempotencyKey
      });
      activeBooking.value = res.booking;
      await fetchBookingTransactions(bookingId);
      return res;
    } catch (err) {
      errorMessage.value = extractError(
        err,
        "Pagamento simulato non riuscito. La prenotazione resta non confermata."
      );
      await fetchBookingTransactions(bookingId);
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function cancelBooking(bookingId: string, reason?: string): Promise<BookingDetail> {
    loading.value = true;
    errorMessage.value = null;
    try {
      const updated = await httpClient.post<BookingDetail>(
        `/api/v1/bookings/${bookingId}/cancel`,
        reason ? { reason } : {}
      );
      activeBooking.value = updated;
      creatorBookings.value = creatorBookings.value.map((b) =>
        b.id === updated.id ? updated : b
      );
      return updated;
    } catch (err) {
      errorMessage.value = extractError(err, "Impossibile annullare la prenotazione.");
      throw err;
    } finally {
      loading.value = false;
    }
  }

  async function fetchCreatorBookings(): Promise<void> {
    loading.value = true;
    errorMessage.value = null;
    try {
      const res = await httpClient.get<{ data: BookingDetail[] }>("/api/v1/bookings/my");
      creatorBookings.value = res.data;
    } catch (err) {
      errorMessage.value = extractError(err, "Errore nel caricamento delle tue prenotazioni.");
    } finally {
      loading.value = false;
    }
  }

  async function fetchLandlordBookings(): Promise<void> {
    loading.value = true;
    errorMessage.value = null;
    try {
      const res = await httpClient.get<{ data: BookingDetail[] }>("/api/v1/bookings/landlord");
      landlordBookings.value = res.data;
    } catch (err) {
      errorMessage.value = extractError(err, "Errore nel caricamento delle prenotazioni ricevute.");
    } finally {
      loading.value = false;
    }
  }

  async function triggerDocumentDownload(
    bookingId: string,
    kind: "contract" | "receipt",
    format: "pdf" | "html" = "pdf"
  ): Promise<void> {
    const endpoint =
      kind === "contract"
        ? `/api/v1/bookings/${bookingId}/contract/download`
        : `/api/v1/bookings/${bookingId}/receipt/download`;
    const blob = await httpClient.downloadBlob(endpoint, { query: { format } });
    const objectUrl = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = `${kind}-${bookingId}.${format}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(objectUrl);
  }

  return {
    creatorBookings,
    landlordBookings,
    activeBooking,
    activeContract,
    activeTransactions,
    transactionsByBooking,
    paymentConfig,
    loading,
    errorMessage,
    fetchPaymentConfig,
    createFlashBooking,
    fetchBookingTransactions,
    fetchBookingAndContract,
    acceptOrRejectContract,
    createStripeSession,
    confirmStripeSession,
    checkoutPayment,
    cancelBooking,
    fetchCreatorBookings,
    fetchLandlordBookings,
    triggerDocumentDownload
  };
});
