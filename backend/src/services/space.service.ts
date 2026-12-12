import { Types } from "mongoose";
import { SpaceStatus } from "../constants/statuses";
import { ApiError } from "../errors/ApiError";
import { ErrorCode } from "../errors/errorCodes";
import { ISpaceMedia } from "../models";
import {
  BookedDateRange,
  SpaceRepository,
  SpaceSearchCriteria,
  SpaceWithBookedRanges
} from "../repositories/space.repository";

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
  coverPhotoUrl: string | null;
  status: SpaceStatus;
  averageRating: number;
  reviewsCount: number;
  bookedRanges: BookedDateRange[];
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

export interface PaginatedSpacesResponseDto {
  data: SpaceSummaryDto[];
  meta: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
}

export interface CreateLandlordSpaceInput {
  title: string;
  description: string;
  category: string;
  address: string;
  district?: string;
  location: {
    type: "Point";
    coordinates: [number, number];
  };
  areaSqm: number;
  dailyRateEur: number;
  amenities?: string[];
  unavailablePeriods?: Array<{
    startDate: string;
    endDate: string;
    reason?: string;
  }>;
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

function mapToSummaryDto(record: SpaceWithBookedRanges): SpaceSummaryDto {
  const { space, bookedRanges } = record;
  const firstPhoto = (space.media ?? []).find((m) => m.kind === "PHOTO");

  return {
    id: space._id.toString(),
    landlordId: space.landlordId.toString(),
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
    coverPhotoUrl: firstPhoto ? firstPhoto.url : null,
    status: space.status,
    averageRating: space.averageRating,
    reviewsCount: space.reviewsCount,
    bookedRanges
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

export class SpaceService {
  constructor(private readonly spaceRepository: SpaceRepository = new SpaceRepository()) {}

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

  async getAvailableSpaceById(id: string): Promise<SpaceDetailDto> {
    const record = await this.spaceRepository.findValidatedSpaceById(id);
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

    const record = await this.spaceRepository.createSpace({
      landlordId: new Types.ObjectId(landlordId),
      title: input.title,
      description: input.description,
      category: input.category,
      address: input.address,
      district: input.district?.trim() || "Centro Storico",
      location: input.location,
      areaSqm: input.areaSqm,
      dailyRateEur: input.dailyRateEur,
      amenities: input.amenities ?? [],
      unavailablePeriods: periods
    });

    return mapToLandlordDetailDto(record);
  }
}
