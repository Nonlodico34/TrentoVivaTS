import { ApiError } from "../errors/ApiError";
import { ErrorCode } from "../errors/errorCodes";
import { EventModel, UserModel } from "../models";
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

export interface RecommendedEventsResponseDto {
  data: EventSummaryDto[];
  meta: {
    totalItems: number;
    personalized: boolean;
    matchedCategories: string[];
  };
}

function toIsoDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

export function mapEventRecordToSummaryDto(record: EnrichedEventRecord): EventSummaryDto {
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
  const summary = mapEventRecordToSummaryDto(record);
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
      data: result.items.map(mapEventRecordToSummaryDto),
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

  async getRecommendedEvents(userId?: string, limit = 12): Promise<RecommendedEventsResponseDto> {
    const candidatesResult = await this.eventRepository.findPublicEvents({
      page: 1,
      limit: 100
    });
    const candidates = candidatesResult.items.map(mapEventRecordToSummaryDto);
    if (candidates.length === 0) {
      return {
        data: [],
        meta: { totalItems: 0, personalized: false, matchedCategories: [] }
      };
    }

    const categoryWeights = new Map<string, number>();
    const matchedCategoriesDisplay = new Set<string>();
    const savedEventIds = new Set<string>();

    if (userId) {
      const user = await UserModel.findById(userId)
        .select("preferredCategories favoriteEventIds")
        .lean()
        .exec();
      if (user) {
        for (const cat of user.preferredCategories ?? []) {
          const key = cat.trim().toLowerCase();
          if (!key) continue;
          categoryWeights.set(key, (categoryWeights.get(key) ?? 0) + 10);
          matchedCategoriesDisplay.add(cat.trim());
        }
        const favObjIds = user.favoriteEventIds ?? [];
        for (const fid of favObjIds) {
          savedEventIds.add(fid.toString());
        }
        if (favObjIds.length > 0) {
          const favEvents = await EventModel.find({ _id: { $in: favObjIds } })
            .select("category")
            .lean()
            .exec();
          for (const fe of favEvents) {
            const key = fe.category.trim().toLowerCase();
            if (!key) continue;
            categoryWeights.set(key, (categoryWeights.get(key) ?? 0) + 6);
            matchedCategoriesDisplay.add(fe.category.trim());
          }
        }
      }
    }

    const personalized = categoryWeights.size > 0;
    const scored = candidates.map((ev) => {
      const catKey = ev.category.trim().toLowerCase();
      const catScore = categoryWeights.get(catKey) ?? 0;
      const activeBonus = ev.isActiveToday ? 3 : 0;
      const alreadySavedPenalty = savedEventIds.has(ev.id) ? -1 : 0;
      return {
        ev,
        score: catScore + activeBonus + alreadySavedPenalty
      };
    });

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.ev.startDate !== b.ev.startDate) return a.ev.startDate.localeCompare(b.ev.startDate);
      return a.ev.title.localeCompare(b.ev.title);
    });

    const limited = scored.slice(0, Math.max(1, limit)).map((item) => item.ev);
    return {
      data: limited,
      meta: {
        totalItems: limited.length,
        personalized,
        matchedCategories: Array.from(matchedCategoriesDisplay)
      }
    };
  }
}
