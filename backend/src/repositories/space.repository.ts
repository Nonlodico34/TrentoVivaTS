import { FilterQuery, Types } from "mongoose";
import { BookingStatus, SpaceStatus } from "../constants/statuses";
import { BookingModel, ISpace, ISpaceContractDetails, ISpaceMedia, SpaceModel, UserModel } from "../models";

export interface BookedDateRange {
  startDate: string;
  endDate: string;
  source: "BOOKING" | "LANDLORD_BLOCK";
}

export interface SpaceWithBookedRanges {
  space: ISpace;
  bookedRanges: BookedDateRange[];
}

export interface PopulatedLandlordSummary {
  _id: Types.ObjectId;
  fullName: string;
  email: string;
  phone?: string;
  organizationName?: string;
  vatOrTaxCode?: string;
}

export interface AdminSpaceRecord {
  space: ISpace;
  landlord: PopulatedLandlordSummary | null;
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

export interface CreateSpaceRecordInput {
  landlordId: Types.ObjectId;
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
  contractDetails?: ISpaceContractDetails;
  unavailablePeriods: Array<{
    startDate: Date;
    endDate: Date;
    reason?: string;
  }>;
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
  buildBookedRanges(
    space: ISpace,
    activeBookings: Array<{ startDate: Date; endDate: Date }>
  ): BookedDateRange[] {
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

    return [...manualBlocks, ...bookingRanges].sort((a, b) =>
      a.startDate.localeCompare(b.startDate)
    );
  }

  async findValidatedSpaces(criteria: SpaceSearchCriteria): Promise<PaginatedSpaceRecords> {
    const filter: FilterQuery<ISpace> = {
      status: SpaceStatus.FREE,
      isDeleted: { $ne: true }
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

    const bookingsBySpace = new Map<string, Array<{ startDate: Date; endDate: Date }>>();
    for (const b of activeBookings) {
      const key = b.spaceId.toString();
      const list = bookingsBySpace.get(key) ?? [];
      list.push({ startDate: b.startDate, endDate: b.endDate });
      bookingsBySpace.set(key, list);
    }

    const reqStartStr = criteria.startDate ? toIsoDateOnly(criteria.startDate) : undefined;
    const reqEndStr = criteria.endDate
      ? toIsoDateOnly(criteria.endDate)
      : reqStartStr;

    const availableRecords: SpaceWithBookedRanges[] = [];

    for (const space of candidateSpaces) {
      const bookedRanges = this.buildBookedRanges(
        space,
        bookingsBySpace.get(space._id.toString()) ?? []
      );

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

  async findValidatedSpaceById(
    id: string,
    viewer?: { userId?: string; isAdmin?: boolean }
  ): Promise<SpaceWithBookedRanges | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }

    const filter: Record<string, unknown> = {
      _id: new Types.ObjectId(id),
      isDeleted: { $ne: true }
    };

    if (viewer?.isAdmin) {
      filter.status = { $in: [SpaceStatus.FREE, SpaceStatus.SUSPENDED] };
    } else if (viewer?.userId && Types.ObjectId.isValid(viewer.userId)) {
      filter.$or = [
        { status: SpaceStatus.FREE, isHiddenByAdmin: { $ne: true }, isUnlisted: { $ne: true } },
        {
          landlordId: new Types.ObjectId(viewer.userId),
          status: { $in: [SpaceStatus.FREE, SpaceStatus.SUSPENDED] }
        }
      ];
    } else {
      filter.status = SpaceStatus.FREE;
      filter.isHiddenByAdmin = { $ne: true };
      filter.isUnlisted = { $ne: true };
    }

    const space = await SpaceModel.findOne(filter).exec();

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

    return {
      space,
      bookedRanges: this.buildBookedRanges(space, activeBookings)
    };
  }

  async findActiveById(id: string): Promise<ISpace | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    return SpaceModel.findOne({
      _id: new Types.ObjectId(id),
      isDeleted: { $ne: true }
    }).exec();
  }

  async findWithBookedRangesById(id: string): Promise<SpaceWithBookedRanges | null> {
    const space = await this.findActiveById(id);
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

    return {
      space,
      bookedRanges: this.buildBookedRanges(space, activeBookings)
    };
  }

  async findByLandlordId(landlordId: string): Promise<SpaceWithBookedRanges[]> {
    if (!Types.ObjectId.isValid(landlordId)) {
      return [];
    }
    const spaces = await SpaceModel.find({
      landlordId: new Types.ObjectId(landlordId),
      isDeleted: { $ne: true }
    })
      .sort({ createdAt: -1, _id: -1 })
      .exec();

    if (spaces.length === 0) {
      return [];
    }

    const spaceIds = spaces.map((s) => s._id);
    const activeBookings = await BookingModel.find({
      spaceId: { $in: spaceIds },
      status: { $in: [BookingStatus.CONFIRMED, BookingStatus.ACTIVE] }
    })
      .select("spaceId startDate endDate")
      .lean()
      .exec();

    const bookingsBySpace = new Map<string, Array<{ startDate: Date; endDate: Date }>>();
    for (const b of activeBookings) {
      const key = b.spaceId.toString();
      const list = bookingsBySpace.get(key) ?? [];
      list.push({ startDate: b.startDate, endDate: b.endDate });
      bookingsBySpace.set(key, list);
    }

    return spaces.map((space) => ({
      space,
      bookedRanges: this.buildBookedRanges(space, bookingsBySpace.get(space._id.toString()) ?? [])
    }));
  }

  async findPendingSpacesForAdmin(): Promise<AdminSpaceRecord[]> {
    const spaces = await SpaceModel.find({
      status: SpaceStatus.PENDING_VALIDATION,
      isDeleted: { $ne: true }
    })
      .sort({ updatedAt: 1, createdAt: 1 })
      .exec();

    if (spaces.length === 0) {
      return [];
    }

    const landlordIds = Array.from(new Set(spaces.map((s) => s.landlordId.toString()))).map(
      (id) => new Types.ObjectId(id)
    );
    const landlords = await UserModel.find({ _id: { $in: landlordIds } })
      .select("fullName email phone organizationName vatOrTaxCode")
      .lean()
      .exec();

    const landlordMap = new Map<string, PopulatedLandlordSummary>();
    for (const u of landlords) {
      landlordMap.set(u._id.toString(), {
        _id: u._id,
        fullName: u.fullName,
        email: u.email,
        ...(u.phone ? { phone: u.phone } : {}),
        ...(u.organizationName ? { organizationName: u.organizationName } : {}),
        ...(u.vatOrTaxCode ? { vatOrTaxCode: u.vatOrTaxCode } : {})
      });
    }

    return spaces.map((doc) => ({
      space: doc,
      landlord: landlordMap.get(doc.landlordId.toString()) ?? null,
      bookedRanges: this.buildBookedRanges(doc, [])
    }));
  }

  async findSpaceByIdForAdmin(spaceId: string): Promise<AdminSpaceRecord | null> {
    const doc = await this.findActiveById(spaceId);
    if (!doc) {
      return null;
    }

    const [activeBookings, landlordDoc] = await Promise.all([
      BookingModel.find({
        spaceId: doc._id,
        status: { $in: [BookingStatus.CONFIRMED, BookingStatus.ACTIVE] }
      })
        .select("startDate endDate")
        .lean()
        .exec(),
      UserModel.findById(doc.landlordId)
        .select("fullName email phone organizationName vatOrTaxCode")
        .lean()
        .exec()
    ]);

    const landlord: PopulatedLandlordSummary | null = landlordDoc
      ? {
          _id: landlordDoc._id,
          fullName: landlordDoc.fullName,
          email: landlordDoc.email,
          ...(landlordDoc.phone ? { phone: landlordDoc.phone } : {}),
          ...(landlordDoc.organizationName
            ? { organizationName: landlordDoc.organizationName }
            : {}),
          ...(landlordDoc.vatOrTaxCode ? { vatOrTaxCode: landlordDoc.vatOrTaxCode } : {})
        }
      : null;

    return {
      space: doc,
      landlord,
      bookedRanges: this.buildBookedRanges(doc, activeBookings)
    };
  }

  async createSpace(input: CreateSpaceRecordInput): Promise<SpaceWithBookedRanges> {
    const created = await SpaceModel.create({
      landlordId: input.landlordId,
      title: input.title,
      description: input.description,
      category: input.category,
      address: input.address,
      district: input.district,
      location: input.location,
      areaSqm: input.areaSqm,
      dailyRateEur: input.dailyRateEur,
      amenities: input.amenities,
      ...(input.contractDetails ? { contractDetails: input.contractDetails } : {}),
      unavailablePeriods: input.unavailablePeriods,
      status: SpaceStatus.PENDING_VALIDATION,
      isDeleted: false
    });

    return {
      space: created,
      bookedRanges: this.buildBookedRanges(created, [])
    };
  }

  async saveSpace(space: ISpace): Promise<SpaceWithBookedRanges> {
    const saved = await space.save();
    const activeBookings = await BookingModel.find({
      spaceId: saved._id,
      status: { $in: [BookingStatus.CONFIRMED, BookingStatus.ACTIVE] }
    })
      .select("startDate endDate")
      .lean()
      .exec();

    return {
      space: saved,
      bookedRanges: this.buildBookedRanges(saved, activeBookings)
    };
  }

  async appendMedia(space: ISpace, mediaEntry: ISpaceMedia): Promise<SpaceWithBookedRanges> {
    space.media.push(mediaEntry);
    return this.saveSpace(space);
  }

  async hasActiveOrFutureConfirmedBookings(spaceId: string): Promise<boolean> {
    if (!Types.ObjectId.isValid(spaceId)) {
      return false;
    }
    const todayUtc = new Date();
    todayUtc.setUTCHours(0, 0, 0, 0);

    const count = await BookingModel.countDocuments({
      spaceId: new Types.ObjectId(spaceId),
      status: { $in: [BookingStatus.CONFIRMED, BookingStatus.ACTIVE] },
      endDate: { $gte: todayUtc }
    }).exec();

    return count > 0;
  }

  async findConfirmedBookingsForSpace(
    spaceId: string
  ): Promise<Array<{ startDate: Date; endDate: Date }>> {
    if (!Types.ObjectId.isValid(spaceId)) {
      return [];
    }
    return BookingModel.find({
      spaceId: new Types.ObjectId(spaceId),
      status: { $in: [BookingStatus.CONFIRMED, BookingStatus.ACTIVE] }
    })
      .select("startDate endDate")
      .lean()
      .exec();
  }
}
