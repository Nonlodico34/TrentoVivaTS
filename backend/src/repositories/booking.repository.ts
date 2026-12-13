import { ClientSession, Types } from "mongoose";
import { BookingStatus } from "../constants/statuses";
import { BookingModel, IBooking, IFeeBreakdown, IPaymentRecord } from "../models";

export interface CreateBookingRecordInput {
  spaceId: Types.ObjectId;
  creatorId: Types.ObjectId;
  landlordId: Types.ObjectId;
  startDate: Date;
  endDate: Date;
  durationDays: number;
  fees: IFeeBreakdown;
  payment: IPaymentRecord;
  status: BookingStatus;
}

const ACTIVE_HOLD_TTL_MS = 15 * 60 * 1000;

export class BookingRepository {
  async findOverlappingBookings(
    spaceId: string | Types.ObjectId,
    startDate: Date,
    endDate: Date,
    options?: {
      session?: ClientSession;
      excludeBookingId?: string | Types.ObjectId;
      holdCutoffDate?: Date;
    }
  ): Promise<IBooking[]> {
    const cutoff = options?.holdCutoffDate ?? new Date(Date.now() - ACTIVE_HOLD_TTL_MS);

    const query: Record<string, unknown> = {
      spaceId: new Types.ObjectId(spaceId.toString()),
      startDate: { $lte: endDate },
      endDate: { $gte: startDate },
      $or: [
        { status: { $in: [BookingStatus.CONFIRMED, BookingStatus.ACTIVE] } },
        {
          status: { $in: [BookingStatus.PENDING_SIGNATURE, BookingStatus.PENDING_PAYMENT] },
          createdAt: { $gte: cutoff }
        }
      ]
    };

    if (options?.excludeBookingId) {
      query._id = { $ne: new Types.ObjectId(options.excludeBookingId.toString()) };
    }

    const q = BookingModel.find(query);
    if (options?.session) {
      q.session(options.session);
    }
    return q.exec();
  }

  async createBooking(
    input: CreateBookingRecordInput,
    session?: ClientSession
  ): Promise<IBooking> {
    const [created] = await BookingModel.create([input], session ? { session } : undefined);
    return created;
  }

  async findByIdPopulated(id: string): Promise<IBooking | null> {
    return BookingModel.findById(id)
      .populate("spaceId", "title address district dailyRateEur media")
      .populate("creatorId", "fullName organizationName")
      .populate("landlordId", "fullName organizationName")
      .exec();
  }

  async findByIdRaw(id: string, session?: ClientSession): Promise<IBooking | null> {
    const q = BookingModel.findById(id);
    if (session) {
      q.session(session);
    }
    return q.exec();
  }

  async findByCreatorId(creatorId: string): Promise<IBooking[]> {
    return BookingModel.find({ creatorId: new Types.ObjectId(creatorId) })
      .sort({ createdAt: -1 })
      .populate("spaceId", "title address district dailyRateEur media")
      .populate("creatorId", "fullName organizationName")
      .populate("landlordId", "fullName organizationName")
      .exec();
  }

  async findByLandlordId(landlordId: string): Promise<IBooking[]> {
    return BookingModel.find({ landlordId: new Types.ObjectId(landlordId) })
      .sort({ createdAt: -1 })
      .populate("spaceId", "title address district dailyRateEur media")
      .populate("creatorId", "fullName organizationName")
      .populate("landlordId", "fullName organizationName")
      .exec();
  }
}
