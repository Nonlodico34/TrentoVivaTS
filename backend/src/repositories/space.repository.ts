import { FilterQuery, Types } from "mongoose";
import { BookingStatus, SpaceStatus } from "../constants/statuses";
import { BookingModel, ISpace, SpaceModel } from "../models";

export interface BookedDateRange {
  startDate: string;
  endDate: string;
  source: "BOOKING" | "LANDLORD_BLOCK";
}

export interface SpaceWithBookedRanges {
  space: ISpace;
  bookedRanges: BookedDateRange[];
}

export interface SpaceSearchCriteria {
  page: number;
  limit: number;
  minArea?: number;
  maxArea?: number;
  minPrice?: number;
  maxPrice?: number;
  category?: string;
  district?: string;
  startDate?: Date;
  endDate?: Date;
}

export interface PaginatedSpaceRecords {
  items: SpaceWithBookedRanges[];
  totalItems: number;
  totalPages: number;
  page: number;
  limit: number;
}

function escapeRegex(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function toIsoDateOnly(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function rangesOverlap(
  aStart: string,
  aEnd: string,
  bStart: string,
  bEnd: string
): boolean {
  return aStart <= bEnd && aEnd >= bStart;
}

export class SpaceRepository {
  async findValidatedSpaces(criteria: SpaceSearchCriteria): Promise<PaginatedSpaceRecords> {
    const filter: FilterQuery<ISpace> = {
      status: SpaceStatus.FREE
    };

    if (criteria.minArea !== undefined || criteria.maxArea !== undefined) {
      filter.areaSqm = {};
      if (criteria.minArea !== undefined) {
        filter.areaSqm.$gte = criteria.minArea;
      }
      if (criteria.maxArea !== undefined) {
        filter.areaSqm.$lte = criteria.maxArea;
      }
    }

    if (criteria.minPrice !== undefined || criteria.maxPrice !== undefined) {
      filter.dailyRateEur = {};
      if (criteria.minPrice !== undefined) {
        filter.dailyRateEur.$gte = criteria.minPrice;
      }
      if (criteria.maxPrice !== undefined) {
        filter.dailyRateEur.$lte = criteria.maxPrice;
      }
    }

    if (criteria.category) {
      filter.category = new RegExp(`^${escapeRegex(criteria.category.trim())}$`, "i");
    }

    if (criteria.district) {
      filter.district = new RegExp(escapeRegex(criteria.district.trim()), "i");
    }

    const candidateSpaces = await SpaceModel.find(filter)
      .sort({ createdAt: -1, _id: 1 })
      .exec();

    if (candidateSpaces.length === 0) {
      return {
        items: [],
        totalItems: 0,
        totalPages: 0,
        page: criteria.page,
        limit: criteria.limit
      };
    }

    const spaceIds = candidateSpaces.map((s) => s._id);
    const activeBookings = await BookingModel.find({
      spaceId: { $in: spaceIds },
      status: { $in: [BookingStatus.CONFIRMED, BookingStatus.ACTIVE] }
    })
      .select("spaceId startDate endDate")
      .lean()
      .exec();

    const bookingsBySpace = new Map<string, BookedDateRange[]>();
    for (const b of activeBookings) {
      const key = b.spaceId.toString();
      const list = bookingsBySpace.get(key) ?? [];
      list.push({
        startDate: toIsoDateOnly(new Date(b.startDate)),
        endDate: toIsoDateOnly(new Date(b.endDate)),
        source: "BOOKING"
      });
      bookingsBySpace.set(key, list);
    }

    const reqStartStr = criteria.startDate ? toIsoDateOnly(criteria.startDate) : undefined;
    const reqEndStr = criteria.endDate
      ? toIsoDateOnly(criteria.endDate)
      : reqStartStr;

    const availableRecords: SpaceWithBookedRanges[] = [];

    for (const space of candidateSpaces) {
      const manualBlocks: BookedDateRange[] = (space.unavailablePeriods ?? []).map((p) => ({
        startDate: toIsoDateOnly(new Date(p.startDate)),
        endDate: toIsoDateOnly(new Date(p.endDate)),
        source: "LANDLORD_BLOCK"
      }));

      const bookedRanges = [
        ...manualBlocks,
        ...(bookingsBySpace.get(space._id.toString()) ?? [])
      ].sort((a, b) => a.startDate.localeCompare(b.startDate));

      if (reqStartStr && reqEndStr) {
        const hasConflict = bookedRanges.some((range) =>
          rangesOverlap(range.startDate, range.endDate, reqStartStr, reqEndStr)
        );
        if (hasConflict) {
          continue;
        }
      }

      availableRecords.push({ space, bookedRanges });
    }

    const totalItems = availableRecords.length;
    const totalPages = totalItems === 0 ? 0 : Math.ceil(totalItems / criteria.limit);
    const offset = (criteria.page - 1) * criteria.limit;
    const pagedItems = availableRecords.slice(offset, offset + criteria.limit);

    return {
      items: pagedItems,
      totalItems,
      totalPages,
      page: criteria.page,
      limit: criteria.limit
    };
  }

  async findValidatedSpaceById(id: string): Promise<SpaceWithBookedRanges | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }

    const space = await SpaceModel.findOne({
      _id: new Types.ObjectId(id),
      status: SpaceStatus.FREE
    }).exec();

    if (!space) {
      return null;
    }

    const activeBookings = await BookingModel.find({
      spaceId: space._id,
      status: { $in: [BookingStatus.CONFIRMED, BookingStatus.ACTIVE] }
    })
      .select("startDate endDate")
      .lean()
      .exec();

    const manualBlocks: BookedDateRange[] = (space.unavailablePeriods ?? []).map((p) => ({
      startDate: toIsoDateOnly(new Date(p.startDate)),
      endDate: toIsoDateOnly(new Date(p.endDate)),
      source: "LANDLORD_BLOCK"
    }));

    const bookingRanges: BookedDateRange[] = activeBookings.map((b) => ({
      startDate: toIsoDateOnly(new Date(b.startDate)),
      endDate: toIsoDateOnly(new Date(b.endDate)),
      source: "BOOKING"
    }));

    const bookedRanges = [...manualBlocks, ...bookingRanges].sort((a, b) =>
      a.startDate.localeCompare(b.startDate)
    );

    return { space, bookedRanges };
  }
}
