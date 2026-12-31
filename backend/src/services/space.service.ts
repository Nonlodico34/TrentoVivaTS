import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Types } from "mongoose";
import { UserRole } from "../constants/roles";
import { SpaceStatus } from "../constants/statuses";
import { ApiError } from "../errors/ApiError";
import { ErrorCode } from "../errors/errorCodes";
import { ISpaceMedia, SpaceMediaKind } from "../models";
import {
  AdminSpaceRecord,
  BookedDateRange,
  SpaceRepository,
  SpaceSearchCriteria,
  SpaceWithBookedRanges
} from "../repositories/space.repository";
import {
  defaultGeocodingService,
  GeocodedLocation,
  GeocodingService,
  normalizeAddressKey
} from "./geocoding.service";
import { NotificationService } from "./notification.service";

const MAX_ITEMS_PER_MEDIA_KIND = 5;
const ALLOWED_PHOTO_MIMES = new Set(["image/jpeg", "image/png", "image/webp"]);
const ALLOWED_PHOTO_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp"]);
const ALLOWED_FLOORPLAN_MIMES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf"
]);
const ALLOWED_FLOORPLAN_EXTS = new Set([".jpg", ".jpeg", ".png", ".webp", ".pdf"]);
const ALLOWED_TECH_DOC_MIMES = new Set(["application/pdf"]);
const ALLOWED_TECH_DOC_EXTS = new Set([".pdf"]);

export interface SpaceMediaDto {
  id?: string;
  url: string;
  mimeType: string;
  sizeBytes: number;
  kind: ISpaceMedia["kind"];
  originalName?: string;
  caption?: string;
}

export interface UnavailablePeriodDto {
  id?: string;
  startDate: string;
  endDate: string;
  reason?: string;
}

export interface SpaceSummaryDto {
  id: string;
  landlordId: string;
  title: string;
  description: string;
  category: string;
  address: string;
  district: string;
  location: {
    type: "Point";
    coordinates: [number, number];
  };
  areaSqm: number;
  dailyRateEur: number;
  amenities: string[];
  contractDetails: SpaceContractDetailsDto;
  coverPhotoUrl: string | null;
  status: SpaceStatus;
  averageRating: number;
  reviewsCount: number;
  bookedRanges: BookedDateRange[];
  isUnlisted?: boolean;
  isHiddenByAdmin?: boolean;
  hiddenReason?: string;
}

export interface SpaceDetailDto extends SpaceSummaryDto {
  media: SpaceMediaDto[];
  createdAt: string;
  updatedAt: string;
}

export interface LandlordSpaceDetailDto extends SpaceDetailDto {
  rejectionReason?: string;
  unavailablePeriods: UnavailablePeriodDto[];
}

export interface AdminSpaceLandlordDto {
  id: string;
  fullName: string;
  email: string;
  phone?: string;
  organizationName?: string;
  vatOrTaxCode?: string;
}

export interface AdminSpaceDetailDto extends LandlordSpaceDetailDto {
  landlord: AdminSpaceLandlordDto;
  validatedBy?: string;
  validatedAt?: string;
}

export interface PaginatedSpacesResponseDto {
  data: SpaceSummaryDto[];
  meta: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
}

export interface SpaceContractDetailsDto {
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

function cleanOptionalText(raw: string | undefined): string | undefined {
  if (raw === undefined) return undefined;
  const trimmed = raw.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function buildSpaceContractDetails(
  input: SpaceContractDetailsInput | undefined,
  existing?: Partial<SpaceContractDetailsDto>
): SpaceContractDetailsDto {
  const resolveText = (
    incoming: string | undefined,
    prev: string | undefined
  ): string | undefined => {
    if (incoming === undefined) return cleanOptionalText(prev);
    return cleanOptionalText(incoming);
  };

  const cadastralData = resolveText(input?.cadastralData, existing?.cadastralData);
  const intendedUse = resolveText(input?.intendedUse, existing?.intendedUse);
  const setupHours = resolveText(input?.setupHours, existing?.setupHours);
  const openingHours = resolveText(input?.openingHours, existing?.openingHours);
  const handoverHours = resolveText(input?.handoverHours, existing?.handoverHours);
  const cancellationPenaltyPolicy = resolveText(
    input?.cancellationPenaltyPolicy,
    existing?.cancellationPenaltyPolicy
  );

  const securityDepositEur = Number(
    (input?.securityDepositEur ?? existing?.securityDepositEur ?? 0).toFixed(2)
  );
  const rcInsuranceRequired = input?.rcInsuranceRequired ?? existing?.rcInsuranceRequired ?? false;
  const utilitiesIncluded = input?.utilitiesIncluded ?? existing?.utilitiesIncluded ?? true;

  let rcInsuranceMinCoverageEur: number | undefined;
  if (rcInsuranceRequired) {
    const candidate = input?.rcInsuranceMinCoverageEur ?? existing?.rcInsuranceMinCoverageEur;
    if (candidate !== undefined && candidate > 0) {
      rcInsuranceMinCoverageEur = Number(candidate.toFixed(2));
    }
  }

  return {
    ...(cadastralData ? { cadastralData } : {}),
    ...(intendedUse ? { intendedUse } : {}),
    ...(setupHours ? { setupHours } : {}),
    ...(openingHours ? { openingHours } : {}),
    ...(handoverHours ? { handoverHours } : {}),
    securityDepositEur,
    rcInsuranceRequired,
    ...(rcInsuranceMinCoverageEur !== undefined ? { rcInsuranceMinCoverageEur } : {}),
    utilitiesIncluded,
    ...(cancellationPenaltyPolicy ? { cancellationPenaltyPolicy } : {})
  };
}

export interface CreateLandlordSpaceInput {
  title: string;
  description: string;
  category: string;
  address: string;
  district?: string;
  location?: {
    type: "Point";
    coordinates: [number, number];
  };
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

export interface UpdateLandlordSpaceInput {
  title?: string;
  description?: string;
  category?: string;
  address?: string;
  district?: string;
  location?: {
    type: "Point";
    coordinates: [number, number];
  };
  areaSqm?: number;
  dailyRateEur?: number;
  amenities?: string[];
  contractDetails?: SpaceContractDetailsInput;
}

export interface UnavailablePeriodInputItem {
  startDate: string;
  endDate: string;
  reason?: string;
}

export interface UploadSpaceMediaInput {
  kind: SpaceMediaKind;
  caption?: string;
  file: {
    originalname: string;
    mimetype: string;
    size: number;
    buffer: Buffer;
  };
}

export interface ProtectedMediaDownloadResult {
  absoluteFilePath: string;
  mimeType: string;
  downloadFilename: string;
}

function mapMediaDto(m: ISpaceMedia): SpaceMediaDto {
  return {
    ...(m._id ? { id: m._id.toString() } : {}),
    url: m.url,
    mimeType: m.mimeType,
    sizeBytes: m.sizeBytes,
    kind: m.kind,
    ...(m.originalName ? { originalName: m.originalName } : {}),
    ...(m.caption ? { caption: m.caption } : {})
  };
}

function extractRawLandlordId(landlordField: unknown): string {
  if (landlordField && typeof landlordField === "object" && "_id" in landlordField) {
    return String((landlordField as { _id: Types.ObjectId })._id);
  }
  return String(landlordField);
}

function mapToSummaryDto(record: SpaceWithBookedRanges): SpaceSummaryDto {
  const { space, bookedRanges } = record;
  const firstPhoto = (space.media ?? []).find((m) => m.kind === "PHOTO");

  return {
    id: space._id.toString(),
    landlordId: extractRawLandlordId(space.landlordId),
    title: space.title,
    description: space.description,
    category: space.category,
    address: space.address,
    district: space.district,
    location: {
      type: "Point",
      coordinates: [space.location.coordinates[0], space.location.coordinates[1]]
    },
    areaSqm: space.areaSqm,
    dailyRateEur: space.dailyRateEur,
    amenities: [...(space.amenities ?? [])],
    contractDetails: buildSpaceContractDetails(space.contractDetails),
    coverPhotoUrl: firstPhoto ? firstPhoto.url : null,
    status: space.status,
    averageRating: space.averageRating,
    reviewsCount: space.reviewsCount,
    bookedRanges,
    ...(space.isUnlisted ? { isUnlisted: true } : {}),
    ...(space.isHiddenByAdmin ? { isHiddenByAdmin: true } : {}),
    ...(space.hiddenReason ? { hiddenReason: space.hiddenReason } : {})
  };
}

function mapToPublicDetailDto(record: SpaceWithBookedRanges): SpaceDetailDto {
  const summary = mapToSummaryDto(record);
  const { space } = record;

  // I documenti tecnici riservati (TECHNICAL_DOC) non sono mai esposti nel catalogo pubblico dei Creatori
  const publicMedia = (space.media ?? [])
    .filter((m) => m.kind !== "TECHNICAL_DOC")
    .map(mapMediaDto);

  return {
    ...summary,
    media: publicMedia,
    createdAt: space.createdAt.toISOString(),
    updatedAt: space.updatedAt.toISOString()
  };
}

export function mapToLandlordDetailDto(record: SpaceWithBookedRanges): LandlordSpaceDetailDto {
  const summary = mapToSummaryDto(record);
  const { space } = record;

  return {
    ...summary,
    media: (space.media ?? []).map(mapMediaDto),
    ...(space.rejectionReason ? { rejectionReason: space.rejectionReason } : {}),
    unavailablePeriods: (space.unavailablePeriods ?? []).map((p) => ({
      ...(p._id ? { id: p._id.toString() } : {}),
      startDate: new Date(p.startDate).toISOString().slice(0, 10),
      endDate: new Date(p.endDate).toISOString().slice(0, 10),
      ...(p.reason ? { reason: p.reason } : {})
    })),
    createdAt: space.createdAt.toISOString(),
    updatedAt: space.updatedAt.toISOString()
  };
}

export function mapToAdminDetailDto(record: AdminSpaceRecord): AdminSpaceDetailDto {
  const base = mapToLandlordDetailDto({
    space: record.space,
    bookedRanges: record.bookedRanges
  });
  const { space, landlord } = record;

  return {
    ...base,
    landlord: landlord
      ? {
          id: landlord._id.toString(),
          fullName: landlord.fullName,
          email: landlord.email,
          ...(landlord.phone ? { phone: landlord.phone } : {}),
          ...(landlord.organizationName ? { organizationName: landlord.organizationName } : {}),
          ...(landlord.vatOrTaxCode ? { vatOrTaxCode: landlord.vatOrTaxCode } : {})
        }
      : {
          id: base.landlordId,
          fullName: "Proprietario",
          email: ""
        },
    ...(space.validatedBy ? { validatedBy: space.validatedBy.toString() } : {}),
    ...(space.validatedAt ? { validatedAt: space.validatedAt.toISOString() } : {})
  };
}

export class SpaceService {
  private readonly uploadsRoot: string;

  constructor(
    private readonly spaceRepository: SpaceRepository = new SpaceRepository(),
    private readonly notificationService: NotificationService = new NotificationService(),
    uploadsRootDir?: string,
    private readonly geocodingService: GeocodingService = defaultGeocodingService
  ) {
    this.uploadsRoot = uploadsRootDir ?? path.resolve(__dirname, "../../uploads");
  }

  async geocodeAddress(address: string, district?: string): Promise<GeocodedLocation> {
    return this.geocodingService.geocodeAddress(address, district);
  }

  async listAvailableSpaces(criteria: SpaceSearchCriteria): Promise<PaginatedSpacesResponseDto> {
    const result = await this.spaceRepository.findValidatedSpaces(criteria);

    return {
      data: result.items.map(mapToSummaryDto),
      meta: {
        page: result.page,
        limit: result.limit,
        totalItems: result.totalItems,
        totalPages: result.totalPages
      }
    };
  }

  async getAvailableSpaceById(
    id: string,
    viewer?: { userId?: string; isAdmin?: boolean }
  ): Promise<SpaceDetailDto> {
    const record = await this.spaceRepository.findValidatedSpaceById(id, viewer);
    if (!record) {
      throw new ApiError(
        404,
        ErrorCode.SPACE_NOT_FOUND,
        "Locale non trovato o non disponibile nel catalogo"
      );
    }

    return mapToPublicDetailDto(record);
  }

  async listLandlordSpaces(landlordId: string): Promise<LandlordSpaceDetailDto[]> {
    const records = await this.spaceRepository.findByLandlordId(landlordId);
    return records.map(mapToLandlordDetailDto);
  }

  async getLandlordSpaceById(spaceId: string, landlordId: string): Promise<LandlordSpaceDetailDto> {
    const record = await this.spaceRepository.findWithBookedRangesById(spaceId);
    if (!record) {
      throw new ApiError(404, ErrorCode.SPACE_NOT_FOUND, "Locale non trovato");
    }
    if (record.space.landlordId.toString() !== landlordId) {
      throw ApiError.forbidden("Non sei autorizzato ad accedere a questo locale");
    }
    return mapToLandlordDetailDto(record);
  }

  async listPendingSpacesForAdmin(): Promise<AdminSpaceDetailDto[]> {
    const records = await this.spaceRepository.findPendingSpacesForAdmin();
    return records.map(mapToAdminDetailDto);
  }

  async getSpaceByIdForAdmin(spaceId: string): Promise<AdminSpaceDetailDto> {
    const record = await this.spaceRepository.findSpaceByIdForAdmin(spaceId);
    if (!record) {
      throw new ApiError(404, ErrorCode.SPACE_NOT_FOUND, "Locale non trovato");
    }
    return mapToAdminDetailDto(record);
  }

  async approveSpaceForAdmin(spaceId: string, adminUserId: string): Promise<AdminSpaceDetailDto> {
    const space = await this.spaceRepository.findActiveById(spaceId);
    if (!space) {
      throw new ApiError(404, ErrorCode.SPACE_NOT_FOUND, "Locale non trovato");
    }

    if (space.status !== SpaceStatus.PENDING_VALIDATION) {
      throw ApiError.conflict(
        `Impossibile approvare un locale in stato ${space.status}; sono approvabili solo i locali in stato PENDING_VALIDATION`
      );
    }

    space.status = SpaceStatus.FREE;
    space.validatedBy = new Types.ObjectId(adminUserId);
    space.validatedAt = new Date();
    space.rejectionReason = undefined;
    await space.save();

    await this.notificationService.notifyLandlordSpaceApproved(
      space.landlordId,
      space._id,
      space.title
    );

    return this.getSpaceByIdForAdmin(spaceId);
  }

  async rejectSpaceForAdmin(
    spaceId: string,
    adminUserId: string,
    rejectionReason: string
  ): Promise<AdminSpaceDetailDto> {
    const space = await this.spaceRepository.findActiveById(spaceId);
    if (!space) {
      throw new ApiError(404, ErrorCode.SPACE_NOT_FOUND, "Locale non trovato");
    }

    if (space.status !== SpaceStatus.PENDING_VALIDATION) {
      throw ApiError.conflict(
        `Impossibile rifiutare un locale in stato ${space.status}; sono rifiutabili solo i locali in stato PENDING_VALIDATION`
      );
    }

    const cleanedReason = rejectionReason.trim();
    if (!cleanedReason) {
      throw ApiError.badRequest("La motivazione del rifiuto è obbligatoria", [
        { field: "rejectionReason", message: "Inserisci una motivazione valida" }
      ]);
    }

    space.status = SpaceStatus.REJECTED;
    space.rejectionReason = cleanedReason;
    space.validatedBy = new Types.ObjectId(adminUserId);
    space.validatedAt = new Date();
    await space.save();

    await this.notificationService.notifyLandlordSpaceRejected(
      space.landlordId,
      space._id,
      space.title,
      cleanedReason
    );

    return this.getSpaceByIdForAdmin(spaceId);
  }

  async createLandlordSpace(
    landlordId: string,
    input: CreateLandlordSpaceInput
  ): Promise<LandlordSpaceDetailDto> {
    const periods = (input.unavailablePeriods ?? []).map((p) => {
      const startDate = new Date(`${p.startDate}T00:00:00.000Z`);
      const endDate = new Date(`${p.endDate}T00:00:00.000Z`);
      if (startDate.getTime() > endDate.getTime()) {
        throw ApiError.badRequest("La data di inizio indisponibilità non può superare la data di fine", [
          { field: "unavailablePeriods", message: "startDate deve essere <= endDate" }
        ]);
      }
      return {
        startDate,
        endDate,
        ...(p.reason ? { reason: p.reason } : {})
      };
    });

    const resolvedDistrict = input.district?.trim() || "Centro Storico";
    const resolvedLocation =
      input.location ??
      (await this.geocodingService.geocodeAddress(input.address, resolvedDistrict)).location;

    const record = await this.spaceRepository.createSpace({
      landlordId: new Types.ObjectId(landlordId),
      title: input.title,
      description: input.description,
      category: input.category,
      address: input.address,
      district: resolvedDistrict,
      location: resolvedLocation,
      areaSqm: input.areaSqm,
      dailyRateEur: input.dailyRateEur,
      amenities: input.amenities ?? [],
      contractDetails: buildSpaceContractDetails(input.contractDetails),
      unavailablePeriods: periods
    });

    await this.notificationService.notifyAdminsOfSpaceSubmission(
      record.space._id,
      record.space.title
    );

    return mapToLandlordDetailDto(record);
  }

  async updateLandlordSpace(
    spaceId: string,
    landlordId: string,
    input: UpdateLandlordSpaceInput
  ): Promise<LandlordSpaceDetailDto> {
    const space = await this.spaceRepository.findActiveById(spaceId);
    if (!space) {
      throw new ApiError(404, ErrorCode.SPACE_NOT_FOUND, "Locale non trovato");
    }
    if (space.landlordId.toString() !== landlordId) {
      throw ApiError.forbidden("Non sei autorizzato a modificare questo locale");
    }

    const addressChanged =
      input.address !== undefined &&
      normalizeAddressKey(input.address) !== normalizeAddressKey(space.address);

    let nextLocation = input.location;
    if (nextLocation === undefined && addressChanged && input.address !== undefined) {
      const geocoded = await this.geocodingService.geocodeAddress(
        input.address,
        input.district ?? space.district
      );
      nextLocation = geocoded.location;
    }

    if (input.title !== undefined) space.title = input.title;
    if (input.description !== undefined) space.description = input.description;
    if (input.category !== undefined) space.category = input.category;
    if (input.address !== undefined) space.address = input.address;
    if (input.district !== undefined) space.district = input.district;
    if (nextLocation !== undefined) space.location = nextLocation;
    if (input.areaSqm !== undefined) space.areaSqm = input.areaSqm;
    if (input.dailyRateEur !== undefined) space.dailyRateEur = input.dailyRateEur;
    if (input.amenities !== undefined) space.amenities = input.amenities;
    if (input.contractDetails !== undefined) {
      space.contractDetails = buildSpaceContractDetails(
        input.contractDetails,
        space.contractDetails
      );
    }

    // Se l'annuncio era stato rifiutato, la modifica lo rimette automaticamente in coda per nuova validazione
    const wasRejected = space.status === SpaceStatus.REJECTED;
    if (wasRejected) {
      space.status = SpaceStatus.PENDING_VALIDATION;
      space.rejectionReason = undefined;
    }

    const saved = await this.spaceRepository.saveSpace(space);

    if (wasRejected) {
      await this.notificationService.notifyAdminsOfSpaceSubmission(
        saved.space._id,
        saved.space.title
      );
    }

    return mapToLandlordDetailDto(saved);
  }

  async suspendLandlordSpace(
    spaceId: string,
    landlordId: string
  ): Promise<LandlordSpaceDetailDto> {
    const space = await this.spaceRepository.findActiveById(spaceId);
    if (!space) {
      throw new ApiError(404, ErrorCode.SPACE_NOT_FOUND, "Locale non trovato");
    }
    if (space.landlordId.toString() !== landlordId) {
      throw ApiError.forbidden("Non sei autorizzato a sospendere questo locale");
    }
    if (space.status !== SpaceStatus.FREE) {
      throw ApiError.conflict(
        `Impossibile mettere in pausa un locale in stato ${space.status}; solo i locali pubblicati (FREE) possono essere messi in pausa`
      );
    }

    space.isUnlisted = true;
    space.unlistedAt = new Date();
    const saved = await this.spaceRepository.saveSpace(space);
    return mapToLandlordDetailDto(saved);
  }

  async reactivateLandlordSpace(
    spaceId: string,
    landlordId: string
  ): Promise<LandlordSpaceDetailDto> {
    const space = await this.spaceRepository.findActiveById(spaceId);
    if (!space) {
      throw new ApiError(404, ErrorCode.SPACE_NOT_FOUND, "Locale non trovato");
    }
    if (space.landlordId.toString() !== landlordId) {
      throw ApiError.forbidden("Non sei autorizzato a riattivare questo locale");
    }
    if (space.isHiddenByAdmin) {
      throw ApiError.forbidden(
        "Questo locale è stato nascosto da un amministratore e non può essere riattivato autonomamente."
      );
    }

    space.isUnlisted = false;
    space.unlistedAt = undefined;
    const saved = await this.spaceRepository.saveSpace(space);
    return mapToLandlordDetailDto(saved);
  }

  async deleteLandlordSpace(spaceId: string, landlordId: string): Promise<void> {
    const space = await this.spaceRepository.findActiveById(spaceId);
    if (!space) {
      throw new ApiError(404, ErrorCode.SPACE_NOT_FOUND, "Locale non trovato");
    }
    if (space.landlordId.toString() !== landlordId) {
      throw ApiError.forbidden("Non sei autorizzato a eliminare questo locale");
    }

    const hasConfirmedBookings = await this.spaceRepository.hasActiveOrFutureConfirmedBookings(spaceId);
    if (hasConfirmedBookings) {
      throw ApiError.conflict(
        "Impossibile eliminare il locale perché sono presenti prenotazioni confermate o attive"
      );
    }

    space.isDeleted = true;
    space.deletedAt = new Date();
    space.status = SpaceStatus.SUSPENDED;
    await space.save();
  }

  async setLandlordSpaceUnavailablePeriods(
    spaceId: string,
    landlordId: string,
    periods: UnavailablePeriodInputItem[]
  ): Promise<LandlordSpaceDetailDto> {
    const space = await this.spaceRepository.findActiveById(spaceId);
    if (!space) {
      throw new ApiError(404, ErrorCode.SPACE_NOT_FOUND, "Locale non trovato");
    }
    if (space.landlordId.toString() !== landlordId) {
      throw ApiError.forbidden("Non sei autorizzato a modificare il calendario di questo locale");
    }

    const normalizedPeriods = periods.map((p) => {
      if (p.startDate > p.endDate) {
        throw ApiError.badRequest(
          "La data di inizio indisponibilità non può superare la data di fine",
          [{ field: "unavailablePeriods", message: "startDate deve essere <= endDate" }]
        );
      }
      return {
        startDateStr: p.startDate,
        endDateStr: p.endDate,
        startDate: new Date(`${p.startDate}T00:00:00.000Z`),
        endDate: new Date(`${p.endDate}T00:00:00.000Z`),
        ...(p.reason && p.reason.trim() ? { reason: p.reason.trim() } : {})
      };
    });

    const confirmedBookings = await this.spaceRepository.findConfirmedBookingsForSpace(spaceId);
    for (const booking of confirmedBookings) {
      const bStart = new Date(booking.startDate).toISOString().slice(0, 10);
      const bEnd = new Date(booking.endDate).toISOString().slice(0, 10);
      const overlaps = normalizedPeriods.some(
        (p) => p.startDateStr <= bEnd && p.endDateStr >= bStart
      );
      if (overlaps) {
        throw ApiError.conflict(
          `Impossibile bloccare il periodo: è già presente una prenotazione confermata dal ${bStart} al ${bEnd}`
        );
      }
    }

    space.unavailablePeriods = normalizedPeriods.map((p) => ({
      startDate: p.startDate,
      endDate: p.endDate,
      ...(p.reason ? { reason: p.reason } : {})
    }));

    const saved = await this.spaceRepository.saveSpace(space);
    return mapToLandlordDetailDto(saved);
  }

  async uploadSpaceMedia(
    spaceId: string,
    landlordId: string,
    input: UploadSpaceMediaInput
  ): Promise<LandlordSpaceDetailDto> {
    const space = await this.spaceRepository.findActiveById(spaceId);
    if (!space) {
      throw new ApiError(404, ErrorCode.SPACE_NOT_FOUND, "Locale non trovato");
    }
    if (space.landlordId.toString() !== landlordId) {
      throw ApiError.forbidden("Non sei autorizzato a caricare allegati su questo locale");
    }

    const { file, kind, caption } = input;
    if (!file || file.size <= 0) {
      throw ApiError.badRequest("Il file caricato è vuoto o mancante", [
        { field: "file", message: "Seleziona un file valido" }
      ]);
    }

    const sameKindCount = (space.media ?? []).filter((m) => m.kind === kind).length;
    if (sameKindCount >= MAX_ITEMS_PER_MEDIA_KIND) {
      throw ApiError.badRequest(
        `Limite massimo raggiunto: massimo ${MAX_ITEMS_PER_MEDIA_KIND} allegati per tipologia ${kind}`,
        [{ field: "kind", message: `Massimo ${MAX_ITEMS_PER_MEDIA_KIND} file consentiti` }]
      );
    }

    const safeOriginalName = path.basename(file.originalname || "allegato");
    const ext = path.extname(safeOriginalName).toLowerCase();
    const mime = (file.mimetype || "").toLowerCase().trim();

    if (kind === "PHOTO") {
      if (!ALLOWED_PHOTO_EXTS.has(ext) || !ALLOWED_PHOTO_MIMES.has(mime)) {
        throw ApiError.badRequest("Formato foto non supportato (ammessi JPG, PNG, WEBP)", [
          { field: "file", message: "Formati ammessi: .jpg, .jpeg, .png, .webp" }
        ]);
      }
    } else if (kind === "FLOORPLAN") {
      if (!ALLOWED_FLOORPLAN_EXTS.has(ext) || !ALLOWED_FLOORPLAN_MIMES.has(mime)) {
        throw ApiError.badRequest("Formato planimetria non supportato (ammessi PDF, JPG, PNG, WEBP)", [
          { field: "file", message: "Formati ammessi: .pdf, .jpg, .jpeg, .png, .webp" }
        ]);
      }
    } else if (kind === "TECHNICAL_DOC") {
      if (!ALLOWED_TECH_DOC_EXTS.has(ext) || !ALLOWED_TECH_DOC_MIMES.has(mime)) {
        throw ApiError.badRequest("La documentazione tecnica deve essere in formato PDF", [
          { field: "file", message: "Formato ammesso: .pdf (application/pdf)" }
        ]);
      }
    }

    const storedFilename = `${crypto.randomUUID()}${ext}`;
    const spaceDir = path.join(this.uploadsRoot, "spaces", spaceId);
    fs.mkdirSync(spaceDir, { recursive: true });
    const absoluteTarget = path.join(spaceDir, storedFilename);
    fs.writeFileSync(absoluteTarget, file.buffer);

    const mediaId = new Types.ObjectId();
    const publicOrProtectedUrl =
      kind === "TECHNICAL_DOC"
        ? `/api/v1/spaces/${spaceId}/media/${mediaId.toString()}/download`
        : `/uploads/spaces/${spaceId}/${storedFilename}`;

    const record = await this.spaceRepository.appendMedia(space, {
      _id: mediaId,
      url: publicOrProtectedUrl,
      mimeType: mime,
      sizeBytes: file.size,
      kind,
      originalName: safeOriginalName,
      ...(caption && caption.trim() ? { caption: caption.trim() } : {})
    });

    return mapToLandlordDetailDto(record);
  }

  async reorderSpacePhotos(
    spaceId: string,
    mediaIds: string[],
    landlordId: string
  ): Promise<LandlordSpaceDetailDto> {
    const space = await this.spaceRepository.findActiveById(spaceId);
    if (!space) {
      throw new ApiError(404, ErrorCode.SPACE_NOT_FOUND, "Locale non trovato");
    }
    if (space.landlordId.toString() !== landlordId) {
      throw ApiError.forbidden("Non sei autorizzato a modificare questo locale");
    }
    const existingPhotos = (space.media ?? []).filter((m) => m.kind === "PHOTO");
    const nonPhotos = (space.media ?? []).filter((m) => m.kind !== "PHOTO");
    const photoMap = new Map<string, ISpaceMedia>(
      existingPhotos.map((m) => [m._id?.toString() ?? "", m])
    );
    const reorderedPhotos: ISpaceMedia[] = [];
    for (const id of mediaIds) {
      const found = photoMap.get(id);
      if (found) {
        reorderedPhotos.push(found);
        photoMap.delete(id);
      }
    }
    for (const leftover of photoMap.values()) {
      reorderedPhotos.push(leftover);
    }
    space.media = [...reorderedPhotos, ...nonPhotos];
    const updatedRecord = await this.spaceRepository.saveSpace(space);
    return mapToLandlordDetailDto(updatedRecord);
  }

  async deleteSpaceMedia(
    spaceId: string,
    mediaId: string,
    landlordId: string
  ): Promise<LandlordSpaceDetailDto> {
    const space = await this.spaceRepository.findActiveById(spaceId);
    if (!space) {
      throw new ApiError(404, ErrorCode.SPACE_NOT_FOUND, "Locale non trovato");
    }
    if (space.landlordId.toString() !== landlordId) {
      throw ApiError.forbidden("Non sei autorizzato a eliminare allegati da questo locale");
    }

    const idx = (space.media ?? []).findIndex((m) => m._id?.toString() === mediaId);
    if (idx === -1) {
      throw new ApiError(404, ErrorCode.NOT_FOUND, "Allegato non trovato");
    }

    const [removed] = space.media.splice(idx, 1);
    const updatedRecord = await this.spaceRepository.saveSpace(space);

    if (removed) {
      this.tryRemovePhysicalMediaFile(spaceId, removed);
    }

    return mapToLandlordDetailDto(updatedRecord);
  }

  async resolveProtectedMediaDownload(
    spaceId: string,
    mediaId: string,
    requester: { userId: string; roles: UserRole[] }
  ): Promise<ProtectedMediaDownloadResult> {
    const space = await this.spaceRepository.findActiveById(spaceId);
    if (!space) {
      throw new ApiError(404, ErrorCode.SPACE_NOT_FOUND, "Locale non trovato");
    }

    const mediaItem = (space.media ?? []).find((m) => m._id?.toString() === mediaId);
    if (!mediaItem) {
      throw new ApiError(404, ErrorCode.NOT_FOUND, "Allegato non trovato");
    }

    const isOwner = space.landlordId.toString() === requester.userId;
    const isAdmin = requester.roles.includes(UserRole.ADMIN);

    if (
      (mediaItem.kind === "TECHNICAL_DOC" || mediaItem.kind === "FLOORPLAN") &&
      !isOwner &&
      !isAdmin
    ) {
      throw ApiError.forbidden(
        "Accesso negato: documentazione tecnica e planimetrie sono riservate al Proprietario titolare e all'Amministratore"
      );
    }

    const spaceDir = path.resolve(this.uploadsRoot, "spaces", spaceId);
    let candidatePath: string | null = null;

    if (mediaItem.url.startsWith("/uploads/spaces/")) {
      const relative = mediaItem.url.replace(/^\/uploads\//, "");
      candidatePath = path.resolve(this.uploadsRoot, relative);
    } else if (fs.existsSync(spaceDir)) {
      const ext = mediaItem.originalName ? path.extname(mediaItem.originalName).toLowerCase() : ".pdf";
      const files = fs.readdirSync(spaceDir).filter((f) => f.toLowerCase().endsWith(ext));
      if (files.length > 0) {
        candidatePath = path.join(spaceDir, files[files.length - 1]);
      }
    }

    if (!candidatePath || !candidatePath.startsWith(spaceDir) || !fs.existsSync(candidatePath)) {
      throw new ApiError(404, ErrorCode.NOT_FOUND, "File allegato non disponibile su disco");
    }

    return {
      absoluteFilePath: candidatePath,
      mimeType: mediaItem.mimeType,
      downloadFilename: mediaItem.originalName || path.basename(candidatePath)
    };
  }

  private tryRemovePhysicalMediaFile(spaceId: string, mediaItem: ISpaceMedia): void {
    try {
      const spaceDir = path.resolve(this.uploadsRoot, "spaces", spaceId);
      if (mediaItem.url.startsWith("/uploads/spaces/")) {
        const relative = mediaItem.url.replace(/^\/uploads\//, "");
        const filePath = path.resolve(this.uploadsRoot, relative);
        if (filePath.startsWith(spaceDir) && fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      }
    } catch {
      // Ignora errori I/O non bloccanti durante la pulizia file
    }
  }
}
