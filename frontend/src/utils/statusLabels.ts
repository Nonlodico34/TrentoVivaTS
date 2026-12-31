import type {
  BookingStatus,
  NotificationType,
  PaymentStatus,
  SpaceMediaKind,
  SpaceStatus,
  UserRole
} from "@/types/api.types";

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

function humanizeFallbackCode(raw: string): string {
  const cleaned = raw.trim();
  if (!cleaned) return "";
  if (/^[A-Z0-9_]+$/.test(cleaned)) {
    const words = cleaned.toLowerCase().split("_").filter(Boolean);
    return words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
  }
  return cleaned;
}

const userRoleMap: Record<UserRole, string> = {
  CITIZEN: "Cittadino",
  CREATOR: "Creatore",
  LANDLORD: "Proprietario",
  ADMIN: "Amministratore",
  PUBLIC_ENTITY: "Ente Pubblico"
};

export function getUserRoleLabel(role: UserRole | string): string {
  return userRoleMap[role as UserRole] ?? humanizeFallbackCode(role);
}

const spaceStatusMap: Record<SpaceStatus, string> = {
  PENDING_VALIDATION: "In validazione",
  FREE: "Pubblicato",
  OCCUPIED: "Occupato",
  SUSPENDED: "Sospeso",
  REJECTED: "Rifiutato"
};

const spaceStatusDetailedMap: Record<SpaceStatus, string> = {
  PENDING_VALIDATION: "In validazione amministratore",
  FREE: "Pubblicato",
  OCCUPIED: "Occupato",
  SUSPENDED: "Sospeso",
  REJECTED: "Rifiutato (richiede modifiche)"
};

export function getSpaceStatusLabel(status: SpaceStatus | string, detailed = false): string {
  const map = detailed ? spaceStatusDetailedMap : spaceStatusMap;
  return map[status as SpaceStatus] ?? humanizeFallbackCode(status);
}

const notificationTypeMap: Record<NotificationType, string> = {
  SPACE_SUBMITTED: "Nuova richiesta di validazione",
  SPACE_APPROVED: "Locale approvato",
  SPACE_REJECTED: "Locale rifiutato",
  BOOKING_CREATED: "Nuova prenotazione",
  BOOKING_CONTRACT_SIGNED: "Contratto firmato",
  BOOKING_CONFIRMED: "Prenotazione confermata",
  BOOKING_CANCELLED: "Prenotazione annullata",
  POPUP_PUBLISHED: "Pop-Up pubblicato",
  REVIEW_RECEIVED: "Recensione",
  REVIEW_REPLY: "Risposta a recensione",
  SYSTEM: "Avviso di sistema"
};

export function getNotificationTypeLabel(type: NotificationType | string): string {
  return notificationTypeMap[type as NotificationType] ?? humanizeFallbackCode(type);
}

const mediaKindMap: Record<SpaceMediaKind, string> = {
  PHOTO: "Foto",
  FLOORPLAN: "Planimetria",
  TECHNICAL_DOC: "Documento tecnico"
};

export function getMediaKindLabel(kind: SpaceMediaKind | string): string {
  return mediaKindMap[kind as SpaceMediaKind] ?? humanizeFallbackCode(kind);
}

const categoryLabelMap: Record<string, string> = {
  RETAIL: "Negozio / Retail",
  GALLERY: "Galleria / Esposizione",
  WORKSHOP: "Laboratorio artigianale",
  SHOWROOM: "Showroom",
  FOOD_POPUP: "Food & Pop-Up",
  FOOD: "Food & Degustazioni",
  ARTIGIANATO: "Artigianato",
  DESIGN: "Design",
  CULTURA: "Cultura",
  POPUP: "Pop-Up Store",
  POP_UP: "Pop-Up Store",
  OFFICE: "Ufficio / Coworking",
  COWORKING: "Ufficio / Coworking",
  EVENT_SPACE: "Spazio Eventi / Cultura"
};

export function getCategoryLabel(category: string): string {
  const normalized = category.trim().toUpperCase();
  return categoryLabelMap[normalized] ?? humanizeFallbackCode(category);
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

export function getBookingStatusMeta(status: BookingStatus | string): StatusDisplayMeta {
  return bookingStatusMap[status as BookingStatus] ?? {
    label: humanizeFallbackCode(status),
    tagClass: "tv-meta-tag--neutral",
    icon: "bi-circle"
  };
}

export function getPaymentStatusMeta(status: PaymentStatus | string): StatusDisplayMeta {
  return paymentStatusMap[status as PaymentStatus] ?? {
    label: humanizeFallbackCode(status),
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
  return humanizeFallbackCode(provider);
}