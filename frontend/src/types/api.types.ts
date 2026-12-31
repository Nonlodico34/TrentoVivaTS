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

export interface GeoPoint {
  type: "Point";
  coordinates: [number, number]; // [longitude, latitude]
}

export interface BookedDateRange {
  startDate: string;
  endDate: string;
  source: "BOOKING" | "LANDLORD_BLOCK";
}

export type SpaceMediaKind = "PHOTO" | "FLOORPLAN" | "TECHNICAL_DOC";

export interface SpaceMediaItem {
  id?: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  kind: SpaceMediaKind;
  originalName?: string;
  caption?: string;
}

export interface UnavailablePeriodItem {
  id?: string;
  startDate: string;
  endDate: string;
  reason?: string;
}

export interface SpaceSummary {
  id: string;
  landlordId: string;
  title: string;
  description: string;
  category: string;
  address: string;
  district: string;
  location: GeoPoint;
  areaSqm: number;
  dailyRateEur: number;
  amenities: string[];
  contractDetails: SpaceContractDetails;
  coverPhotoUrl: string | null;
  status: SpaceStatus;
  averageRating: number;
  reviewsCount: number;
  bookedRanges: BookedDateRange[];
  isUnlisted?: boolean;
  isHiddenByAdmin?: boolean;
  hiddenReason?: string;
}

export interface SpaceDetail extends SpaceSummary {
  media: SpaceMediaItem[];
  createdAt: string;
  updatedAt: string;
}

export interface LandlordSpaceDetail extends SpaceDetail {
  rejectionReason?: string;
  unavailablePeriods: UnavailablePeriodItem[];
}

export interface AdminSpaceLandlordSummary {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  organizationName?: string;
  vatOrTaxCode?: string;
}

export interface AdminSpaceDetail extends LandlordSpaceDetail {
  landlord: AdminSpaceLandlordSummary;
  validatedBy?: string;
  validatedAt?: string;
}

export interface SpaceContractDetails {
  cadastralData?: string;
  intendedUse?: string;
  setupHours?: string;
  openingHours?: string;
  handoverHours?: string;
  securityDepositEur: number;
  rcInsuranceRequired: boolean;
  rcInsuranceMinCoverageEur?: number;
  utilitiesIncluded: boolean;
  cancellationPenaltyPolicy?: string;
}

export interface SpaceContractDetailsInput {
  cadastralData?: string;
  intendedUse?: string;
  setupHours?: string;
  openingHours?: string;
  handoverHours?: string;
  securityDepositEur?: number;
  rcInsuranceRequired?: boolean;
  rcInsuranceMinCoverageEur?: number;
  utilitiesIncluded?: boolean;
  cancellationPenaltyPolicy?: string;
}

export interface CreateLandlordSpacePayload {
  title: string;
  description: string;
  category: string;
  address: string;
  district?: string;
  location?: GeoPoint;
  areaSqm: number;
  dailyRateEur: number;
  amenities?: string[];
  contractDetails?: SpaceContractDetailsInput;
  unavailablePeriods?: Array<{
    startDate: string;
    endDate: string;
    reason?: string;
  }>;
}

export interface UpdateLandlordSpacePayload {
  title?: string;
  description?: string;
  category?: string;
  address?: string;
  district?: string;
  location?: GeoPoint;
  areaSqm?: number;
  dailyRateEur?: number;
  amenities?: string[];
  contractDetails?: SpaceContractDetailsInput;
}

export interface GeocodeAddressResponse {
  location: GeoPoint;
  displayName: string;
  resolvedAddress: string;
}

export type NotificationType =
  | "SPACE_SUBMITTED"
  | "SPACE_APPROVED"
  | "SPACE_REJECTED"
  | "BOOKING_CREATED"
  | "BOOKING_CONTRACT_SIGNED"
  | "BOOKING_CONFIRMED"
  | "BOOKING_CANCELLED"
  | "POPUP_PUBLISHED"
  | "REVIEW_RECEIVED"
  | "REVIEW_REPLY"
  | "SYSTEM";

export interface NotificationItem {
  id: string;
  recipientUserId: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedEntityType?: "SPACE" | "BOOKING" | "USER" | "EVENT" | "REVIEW";
  relatedEntityId?: string;
  actionUrl?: string;
  isRead: boolean;
  readAt?: string;
  createdAt: string;
}

export interface UserNotificationsResponse {
  data: NotificationItem[];
  unreadCount: number;
}

export interface EventCreatorSummary {
  id: string;
  fullName: string;
  organizationName: string | null;
}

export interface EventSpaceSummary {
  id: string;
  title: string;
  address: string;
  district: string;
}

export type EventSourceType = "POPUP_BOOKING" | "ADMIN_CUSTOM";

export interface EventSummary {
  id: string;
  sourceType?: EventSourceType;
  bookingId: string | null;
  spaceId: string | null;
  creatorId: string | null;
  organizerName?: string | null;
  venueName?: string | null;
  title: string;
  description: string;
  category: string;
  openingHours: string;
  coverImageUrl: string | null;
  imageUrls?: string[];
  address: string;
  district: string;
  location: GeoPoint;
  startDate: string;
  endDate: string;
  isPublished: boolean;
  isHiddenByAdmin?: boolean;
  hiddenReason?: string;
  isActiveToday: boolean;
}

export interface EventDetail extends EventSummary {
  creator: EventCreatorSummary | null;
  space: EventSpaceSummary | null;
  createdAt: string;
  updatedAt: string;
}

export type MapPinKind = "EVENT" | "SPACE";

export interface MapPinItem {
  id: string;
  kind: MapPinKind;
  title: string;
  subtitle: string;
  category: string;
  address: string;
  district: string;
  latitude: number;
  longitude: number;
  badgeText: string;
  coverImageUrl: string | null;
  imageUrls?: string[];
  detailRoute: string;
  metaPrimary: string;
  metaSecondary: string;
}

export interface AuthenticatedUserSummary {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  roles: UserRole[];
  phone?: string;
  avatarUrl?: string;
  bio?: string;
  organizationName?: string;
  vatOrTaxCode?: string;
  vatNumber?: string;
  fiscalAddress?: string;
  fiscalCountry?: string;
  iban?: string;
  dac7Compliance?: Dac7ComplianceStatus;
  preferredCategories: string[];
  favoriteEventIds?: string[];
  createdAt: string;
}

export interface Dac7ComplianceStatus {
  isComplete: boolean;
  missingFields: Array<"vatOrTaxCode" | "fiscalAddress" | "iban">;
  warnings: string[];
}

export interface AuthSessionResponse {
  user: AuthenticatedUserSummary;
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
  isNewUser?: boolean;
}

export interface RegisterPayload {
  email: string;
  password: string;
  fullName: string;
  role?: UserRole;
  roles?: UserRole[];
  phone?: string;
  organizationName?: string;
  vatOrTaxCode?: string;
  preferredCategories?: string[];
}

export interface UpdateUserProfilePayload {
  fullName?: string;
  phone?: string;
  avatarUrl?: string | null;
  bio?: string;
  organizationName?: string;
  vatOrTaxCode?: string;
  vatNumber?: string | null;
  fiscalAddress?: string | null;
  fiscalCountry?: string | null;
  iban?: string | null;
  preferredCategories?: string[];
  addRoles?: UserRole[];
}

export interface PublicUserProfile {
  id: string;
  displayName: string;
  role: UserRole;
  roles: UserRole[];
  avatarUrl?: string;
  bio?: string;
  organizationName?: string;
  averageRating: number;
  reviewsCount: number;
  isAnonymized: boolean;
  memberSince: string;
}

export interface ForgotPasswordResponse {
  message: string;
  resetTokenPreview?: string;
}

export interface BookingFeesBreakdown {
  baseRentEur: number;
  creatorFeeEur: number;
  landlordFeeEur: number;
  totalChargedToCreatorEur: number;
  netPayoutToLandlordEur: number;
}

export interface BookingPaymentSummary {
  status: PaymentStatus;
  receiptId?: string;
  provider: string;
  paidAt?: string;
}

export interface BookingSpaceRef {
  id: string;
  title: string;
  address: string;
  district: string;
  dailyRateEur: number;
}

export interface BookingDetail {
  id: string;
  spaceId: string;
  creatorId: string;
  landlordId: string;
  startDate: string;
  endDate: string;
  durationDays: number;
  status: BookingStatus;
  fees: BookingFeesBreakdown;
  payment: BookingPaymentSummary;
  transienceReason?: string;
  cancellationReason?: string;
  cancelledAt?: string;
  annualThresholdWarning?: AnnualThresholdWarning;
  space?: BookingSpaceRef;
  createdAt: string;
  updatedAt: string;
}

export interface AnnualThresholdExceededYear {
  year: number;
  cumulativeDays: number;
}

export interface AnnualThresholdWarning {
  thresholdDays: number;
  minRegistrationTaxEur: number;
  exceededYears: AnnualThresholdExceededYear[];
  message: string;
}

export interface BookingContractDetail {
  id: string;
  bookingId: string;
  contractNumber: string;
  renderedHtml: string;
  isSigned: boolean;
  signedAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AcceptContractResponse {
  booking: BookingDetail;
  contract: BookingContractDetail;
}

export type StripeMode = "test" | "live" | "disabled";

export interface PaymentConfigResponse {
  stripeEnabled: boolean;
  stripeMode: StripeMode;
  publishableKey: string | null;
  webhookConfigured: boolean;
  simulatedFallbackEnabled: boolean;
  defaultProvider: string;
}

export interface StripeSessionResponse {
  sessionId: string;
  checkoutUrl: string;
  bookingId: string;
  provider: string;
  amountEur: number;
  currency: string;
}

export interface PaymentTransactionDetail {
  id: string;
  bookingId: string;
  status: PaymentStatus;
  receiptId?: string;
  provider: string;
  externalSessionId?: string;
  externalPaymentIntentId?: string;
  failureReason?: string;
  fees: BookingFeesBreakdown & { platformRevenueEur: number };
  processedAt?: string;
  createdAt: string;
}

export interface PaymentCheckoutResponse {
  booking: BookingDetail;
  transaction: PaymentTransactionDetail;
}

export interface FavoriteEventsResponse {
  data: EventSummary[];
  favoriteEventIds: string[];
}

export interface RecommendedEventsResponse {
  data: EventSummary[];
  meta: {
    totalItems: number;
    personalized: boolean;
    matchedCategories: string[];
  };
}

export interface ReviewItem {
  id: string;
  bookingId: string;
  spaceId: string;
  spaceTitle?: string;
  authorId: string;
  authorName?: string;
  targetUserId: string;
  direction: "CREATOR_TO_SPACE" | "LANDLORD_TO_CREATOR";
  rating: number;
  comment: string;
  tags?: string[];
  isPublished?: boolean;
  publishedAt?: string;
  landlordReply?: { comment: string; repliedAt: string };
  createdAt: string;
  isHiddenByAdmin?: boolean;
  hiddenReason?: string;
}

export interface CreateBookingReviewPayload {
  rating: number;
  comment: string;
  tags?: string[];
  isPublished?: boolean;
  publishedAt?: string;
  landlordReply?: { comment: string; repliedAt: string };
}

export interface MunicipalityKpis {
  totalApprovedSpaces: number;
  reactivatedSpacesCount: number;
  occupancyRatePercent: number;
  activeOrScheduledPopupsCount: number;
  totalBookedDays: number;
  averageBookingDurationDays: number;
}

export interface DistrictAnalyticsItem {
  district: string;
  approvedSpaces: number;
  reactivatedSpaces: number;
  popupsCount: number;
  bookedDays: number;
}

export interface TimelineAnalyticsItem {
  period: string;
  bookingsCount: number;
  popupsCount: number;
  bookedDays: number;
}

export interface PopupDensityPoint {
  lat: number;
  lng: number;
  district: string;
  category: string;
  title: string;
}

export interface MunicipalityDashboardResponse {
  filters: {
    from: string;
    to: string;
    district: string | null;
    category: string | null;
  };
  availableDistricts: string[];
  availableCategories: string[];
  kpis: {
    periodDays: number;
    totalApprovedSpaces: number;
    reactivatedSpacesCount: number;
    reactivationRatePercent: number | null;
    occupancyRatePercent: number | null;
    activeOrScheduledPopupsCount: number;
    totalBookingsCount: number;
    totalBookedDays: number;
    averageBookingDurationDays: number | null;
    totalApprovedAreaSqm: number;
    reactivatedAreaSqm: number;
    averageDailyRateEur: number | null;
  };
  byDistrict: Array<{
    district: string;
    approvedSpaces: number;
    reactivatedSpaces: number;
    reactivationRatePercent: number | null;
    popupsCount: number;
    bookingsCount: number;
    bookedDays: number;
    occupancyRatePercent: number | null;
    totalAreaSqm: number;
    avgDailyRateEur: number | null;
  }>;
  byCategory: Array<{
    category: string;
    popupsCount: number;
    sharePercent: number;
  }>;
  byDurationBucket: Array<{
    bucket: string;
    bookingsCount: number;
    bookedDays: number;
    sharePercent: number;
  }>;
  timeline: Array<{
    period: string;
    bookingsCount: number;
    popupsCount: number;
    bookedDays: number;
    uniqueSpacesReactivated: number;
    occupancyRatePercent: number | null;
  }>;
  popupDensityPoints: Array<{
    lat: number;
    lng: number;
    district: string;
    category: string;
    title: string;
  }>;
}

export interface SpaceReviewsResponse {
  averageRating: number;
  reviewsCount: number;
  distribution: Record<number, number>;
  topTags: Array<{ tag: string; count: number }>;
  data: ReviewItem[];
}
