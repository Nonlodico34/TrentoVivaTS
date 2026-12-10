import { ApiError } from "../errors/ApiError";
import { ErrorCode } from "../errors/errorCodes";
import {
  EnrichedEventRecord,
  EventCreatorPublicInfo,
  EventRepository,
  EventSearchCriteria,
  EventSpacePublicInfo
} from "../repositories/event.repository";

export interface EventSummaryDto {
  id: string;
  bookingId: string;
  spaceId: string;
  creatorId: string;
  title: string;
  description: string;
  category: string;
  openingHours: string;
  coverImageUrl: string | null;
  address: string;
  district: string;
  location: {
    type: "Point";
    coordinates: [number, number];
  };
  startDate: string;
  endDate: string;
  isPublished: boolean;
  isActiveToday: boolean;
}

export interface EventDetailDto extends EventSummaryDto {
  creator: EventCreatorPublicInfo | null;
  space: EventSpacePublicInfo | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedEventsResponseDto {
  data: EventSummaryDto[];
  meta: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
}

function toIsoDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function mapToSummaryDto(record: EnrichedEventRecord): EventSummaryDto {
  const { event, isActiveToday } = record;
  return {
    id: event._id.toString(),
    bookingId: event.bookingId.toString(),
    spaceId: event.spaceId.toString(),
    creatorId: event.creatorId.toString(),
    title: event.title,
    description: event.description,
    category: event.category,
    openingHours: event.openingHours,
    coverImageUrl: event.coverImageUrl ?? null,
    address: event.address,
    district: event.district,
    location: {
      type: "Point",
      coordinates: [event.location.coordinates[0], event.location.coordinates[1]]
    },
    startDate: toIsoDateOnly(event.startDate),
    endDate: toIsoDateOnly(event.endDate),
    isPublished: event.isPublished,
    isActiveToday
  };
}

function mapToDetailDto(record: EnrichedEventRecord): EventDetailDto {
  const summary = mapToSummaryDto(record);
  const { event, creator, space } = record;
  return {
    ...summary,
    creator,
    space,
    createdAt: event.createdAt.toISOString(),
    updatedAt: event.updatedAt.toISOString()
  };
}

export class EventService {
  constructor(private readonly eventRepository: EventRepository = new EventRepository()) {}

  async listPublicEvents(criteria: EventSearchCriteria): Promise<PaginatedEventsResponseDto> {
    const result = await this.eventRepository.findPublicEvents(criteria);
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

  async getPublicEventById(id: string): Promise<EventDetailDto> {
    const record = await this.eventRepository.findPublicEventById(id);
    if (!record) {
      throw new ApiError(
        404,
        ErrorCode.EVENT_NOT_FOUND,
        "Evento o pop-up store non trovato o non pubblicato"
      );
    }
    return mapToDetailDto(record);
  }
}
