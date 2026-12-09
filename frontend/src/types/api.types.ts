export type UserRole =
  | "CITIZEN"
  | "CREATOR"
  | "LANDLORD"
  | "ADMIN"
  | "PUBLIC_ENTITY";

export type SpaceStatus =
  | "PENDING_VALIDATION"
  | "FREE"
  | "OCCUPIED"
  | "SUSPENDED"
  | "REJECTED";

export type BookingStatus =
  | "PENDING_PAYMENT"
  | "PENDING_SIGNATURE"
  | "CONFIRMED"
  | "ACTIVE"
  | "COMPLETED"
  | "CANCELLED"
  | "EXPIRED";

export type PaymentStatus =
  | "PENDING"
  | "PAID"
  | "FAILED"
  | "TIMEOUT"
  | "REFUNDED";

export interface ErrorDetail {
  field: string;
  message: string;
}

export interface ErrorResponse {
  statusCode: number;
  code: string;
  message: string;
  details?: ErrorDetail[];
  timestamp: string;
  path: string;
}

export interface PaginationMeta {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  data: T[];
  meta: PaginationMeta;
}

export interface HealthResponse {
  status: string;
  service: string;
  database: "disconnected" | "connected" | "connecting" | "disconnecting";
  timestamp: string;
}
