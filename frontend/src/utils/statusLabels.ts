import type { BookingStatus, PaymentStatus } from "@/types/api.types";

export interface StatusDisplayMeta {
  label: string;
  tagClass: string;
  icon: string;
  description?: string;
}

const eurFormatter = new Intl.NumberFormat("it-IT", {
  style: "currency",
  currency: "EUR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
});

export function formatCurrencyEur(amount: number): string {
  return eurFormatter.format(Number.isFinite(amount) ? amount : 0);
}

const bookingStatusMap: Record<BookingStatus, StatusDisplayMeta> = {
  PENDING_SIGNATURE: {
    label: "In attesa di firma",
    tagClass: "tv-meta-tag--warning",
    icon: "bi-pen"
  },
  PENDING_PAYMENT: {
    label: "In attesa di pagamento",
    tagClass: "tv-meta-tag--warning",
    icon: "bi-hourglass-split"
  },
  CONFIRMED: {
    label: "Confermata",
    tagClass: "tv-meta-tag--success",
    icon: "bi-check-circle-fill"
  },
  ACTIVE: {
    label: "In corso",
    tagClass: "tv-meta-tag--primary",
    icon: "bi-play-circle-fill"
  },
  COMPLETED: {
    label: "Completata",
    tagClass: "tv-meta-tag--neutral",
    icon: "bi-flag-fill"
  },
  CANCELLED: {
    label: "Annullata",
    tagClass: "tv-meta-tag--danger",
    icon: "bi-x-circle-fill"
  },
  EXPIRED: {
    label: "Scaduta",
    tagClass: "tv-meta-tag--neutral",
    icon: "bi-clock-history"
  }
};

const paymentStatusMap: Record<PaymentStatus, StatusDisplayMeta> = {
  PENDING: {
    label: "In attesa",
    tagClass: "tv-meta-tag--neutral",
    icon: "bi-hourglass",
    description: "In attesa di autorizzazione dal gateway simulato"
  },
  PAID: {
    label: "Pagato",
    tagClass: "tv-meta-tag--success",
    icon: "bi-check-circle-fill",
    description: "Autorizzazione approvata e ricevuta emessa"
  },
  FAILED: {
    label: "Rifiutato",
    tagClass: "tv-meta-tag--danger",
    icon: "bi-x-circle-fill",
    description: "Autorizzazione negata dal circuito simulato"
  },
  TIMEOUT: {
    label: "Timeout gateway",
    tagClass: "tv-meta-tag--warning",
    icon: "bi-clock-history",
    description: "Risposta scaduta durante la verifica"
  },
  REFUNDED: {
    label: "Stornato",
    tagClass: "tv-meta-tag--primary",
    icon: "bi-arrow-counterclockwise",
    description: "Effetti del pagamento annullati per indisponibilità sopravvenuta"
  }
};

export function getBookingStatusMeta(status: BookingStatus): StatusDisplayMeta {
  return bookingStatusMap[status] ?? {
    label: status,
    tagClass: "tv-meta-tag--neutral",
    icon: "bi-circle"
  };
}

export function getPaymentStatusMeta(status: PaymentStatus): StatusDisplayMeta {
  return paymentStatusMap[status] ?? {
    label: status,
    tagClass: "tv-meta-tag--neutral",
    icon: "bi-circle"
  };
}

export function getProviderLabel(provider: string): string {
  if (provider === "STRIPE_CHECKOUT") {
    return "Stripe Checkout";
  }
  if (provider === "SIMULATED_PCI_GATEWAY") {
    return "Gateway PCI Simulato";
  }
  return provider;
}
