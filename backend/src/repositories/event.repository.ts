import { FilterQuery, Types } from "mongoose";
import { BookingStatus } from "../constants/statuses";
import { BookingModel, EventModel, IEvent, SpaceModel, UserModel } from "../models";

export interface EventSearchCriteria {
  page: number;
  limit: number;
  category?: string;
  district?: string;
  date?: Date;
  todayOnly?: boolean;
  includePast?: boolean;
}

export interface EventCreatorPublicInfo {
  id: string;
  fullName: string;
  organizationName: string | null;
}

export interface EventSpacePublicInfo {
  id: string;
  title: string;
  address: string;
  district: string;
}

export interface EnrichedEventRecord {
  event: IEvent;
  isActiveToday: boolean;
  creator: EventCreatorPublicInfo | null;
  space: EventSpacePublicInfo | null;
}

export interface PaginatedEventRecords {
  items: EnrichedEventRecord[];
  totalItems: number;
  totalPages: number;
  page: number;
  limit: number;
}

function escapeRegex(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function startOfUtcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
}

export function endOfUtcDay(d: Date): Date {
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999));
}

export function computeIsActiveOnDay(startDate: Date, endDate: Date, dayStart: Date, dayEnd: Date): boolean {
  return startDate.getTime() <= dayEnd.getTime() && endDate.getTime() >= dayStart.getTime();
}

export class EventRepository {
  async findPublicEvents(criteria: EventSearchCriteria): Promise<PaginatedEventRecords> {
    const now = new Date();
    const todayStart = startOfUtcDay(now);
    const todayEnd = endOfUtcDay(now);

    const filter: FilterQuery<IEvent> = {
      isPublished: true,
      isHiddenByAdmin: { $ne: true }
    };

    if (criteria.category) {
      filter.category = new RegExp(`^${escapeRegex(criteria.category.trim())}$`, "i");
    }

    if (criteria.district) {
      filter.district = new RegExp(escapeRegex(criteria.district.trim()), "i");
    }

    if (criteria.date) {
      const targetStart = startOfUtcDay(criteria.date);
      const targetEnd = endOfUtcDay(criteria.date);
      filter.startDate = { $lte: targetEnd };
      filter.endDate = { $gte: targetStart };
    } else if (criteria.todayOnly) {
      filter.startDate = { $lte: todayEnd };
      filter.endDate = { $gte: todayStart };
    } else if (!criteria.includePast) {
      filter.endDate = { $gte: todayStart };
    }

    const candidateEvents = await EventModel.find(filter)
      .sort({ startDate: 1, createdAt: -1, _id: 1 })
      .exec();

    if (candidateEvents.length === 0) {
      return {
        items: [],
        totalItems: 0,
        totalPages: 0,
        page: criteria.page,
        limit: criteria.limit
      };
    }

    const bookingIds = candidateEvents
      .filter((e) => e.sourceType !== "ADMIN_CUSTOM" && e.bookingId)
      .map((e) => e.bookingId as Types.ObjectId);

    const validBookingSet = new Set<string>();
    if (bookingIds.length > 0) {
      const validBookings = await BookingModel.find({
        _id: { $in: bookingIds },
        status: {
          $in: [BookingStatus.CONFIRMED, BookingStatus.ACTIVE, BookingStatus.COMPLETED]
        }
      })
        .select("_id")
        .lean()
        .exec();
      for (const b of validBookings) {
        validBookingSet.add(b._id.toString());
      }
    }

    const activeRecords: EnrichedEventRecord[] = [];
    for (const ev of candidateEvents) {
      if (ev.sourceType !== "ADMIN_CUSTOM") {
        if (!ev.bookingId || !validBookingSet.has(ev.bookingId.toString())) {
          continue;
        }
      }
      activeRecords.push({
        event: ev,
        isActiveToday: computeIsActiveOnDay(ev.startDate, ev.endDate, todayStart, todayEnd),
        creator: null,
        space: null
      });
    }

    const totalItems = activeRecords.length;
    const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / criteria.limit);
    const offset = (criteria.page - 1) * criteria.limit;
    const pagedItems = activeRecords.slice(offset, offset + criteria.limit);

    return {
      items: pagedItems,
      totalItems,
      totalPages,
      page: criteria.page,
      limit: criteria.limit
    };
  }

  async findPublicEventById(
    id: string,
    viewer?: { userId?: string; isAdmin?: boolean }
  ): Promise<EnrichedEventRecord | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }

    const filter: FilterQuery<IEvent> = {
      _id: new Types.ObjectId(id)
    };

    if (!viewer?.isAdmin) {
      if (viewer?.userId && Types.ObjectId.isValid(viewer.userId)) {
        filter.$or = [
          { isPublished: true, isHiddenByAdmin: { $ne: true } },
          { creatorId: new Types.ObjectId(viewer.userId) }
        ];
      } else {
        filter.isPublished = true;
        filter.isHiddenByAdmin = { $ne: true };
      }
    }

    const event = await EventModel.findOne(filter).exec();

    if (!event) {
      return null;
    }

    const isAdminCustom = event.sourceType === "ADMIN_CUSTOM";
    if (!isAdminCustom) {
      if (!event.bookingId) {
        return null;
      }
      const validBooking = await BookingModel.findOne({
        _id: event.bookingId,
        status: {
          $in: [BookingStatus.CONFIRMED, BookingStatus.ACTIVE, BookingStatus.COMPLETED]
        }
      })
        .select("_id")
        .lean()
        .exec();

      if (!validBooking) {
        return null;
      }
    }

    const [creatorDoc, spaceDoc] = await Promise.all([
      event.creatorId
        ? UserModel.findById(event.creatorId)
            .select("_id fullName organizationName")
            .lean()
            .exec()
        : Promise.resolve(null),
      event.spaceId
        ? SpaceModel.findById(event.spaceId)
            .select("_id title address district")
            .lean()
            .exec()
        : Promise.resolve(null)
    ]);

    const now = new Date();
    const isActiveToday = computeIsActiveOnDay(
      event.startDate,
      event.endDate,
      startOfUtcDay(now),
      endOfUtcDay(now)
    );

    return {
      event,
      isActiveToday,
      creator: creatorDoc
        ? {
            id: creatorDoc._id.toString(),
            fullName: creatorDoc.fullName,
            organizationName: creatorDoc.organizationName ?? null
          }
        : null,
      space: spaceDoc
        ? {
            id: spaceDoc._id.toString(),
            title: spaceDoc.title,
            address: spaceDoc.address,
            district: spaceDoc.district
          }
        : null
    };
  }

  async findAllAdminCustomEvents(): Promise<EnrichedEventRecord[]> {
    const now = new Date();
    const todayStart = startOfUtcDay(now);
    const todayEnd = endOfUtcDay(now);

    const events = await EventModel.find({ sourceType: "ADMIN_CUSTOM" })
      .sort({ startDate: -1, createdAt: -1 })
      .exec();

    return events.map((ev) => ({
      event: ev,
      isActiveToday: computeIsActiveOnDay(ev.startDate, ev.endDate, todayStart, todayEnd),
      creator: null,
      space: null
    }));
  }
}