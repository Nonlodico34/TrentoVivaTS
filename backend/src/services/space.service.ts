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
  media: ISpaceMedia[];
  createdAt: string;
  updatedAt: string;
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

function mapToDetailDto(record: SpaceWithBookedRanges): SpaceDetailDto {
  const summary = mapToSummaryDto(record);
  const { space } = record;

  return {
    ...summary,
    media: (space.media ?? []).map((m) => ({
      url: m.url,
      mimeType: m.mimeType,
      sizeBytes: m.sizeBytes,
      kind: m.kind,
      ...(m.caption ? { caption: m.caption } : {})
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

    return mapToDetailDto(record);
  }
}
