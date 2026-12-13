import mongoose, { ClientSession, Types } from "mongoose";
import {
  CREATOR_SERVICE_FEE_RATE,
  LANDLORD_PLATFORM_FEE_RATE,
  MAX_BOOKING_DAYS,
  MIN_BOOKING_DAYS
} from "../constants/fees";
import { UserRole } from "../constants/roles";
import { BookingStatus, PaymentStatus, SpaceStatus } from "../constants/statuses";
import { ApiError } from "../errors/ApiError";
import { ErrorCode } from "../errors/errorCodes";
import { IBooking, ISpaceMedia, SpaceModel } from "../models";
import { BookingRepository } from "../repositories/booking.repository";
import { computeInclusiveDays, parseStrictUtcDate } from "../validators/booking.validator";

export interface FeeBreakdownDto {
  baseRentEur: number;
  creatorFeeEur: number;
  landlordFeeEur: number;
  totalChargedToCreatorEur: number;
  netPayoutToLandlordEur: number;
  platformRevenueEur: number;
}

export interface BookingSpaceRefDto {
  id: string;
  title: string;
  address: string;
  district: string;
  dailyRateEur: number;
  coverPhotoUrl: string | null;
}

export interface BookingUserRefDto {
  id: string;
  fullName: string;
  organizationName?: string;
}

export interface BookingDetailDto {
  id: string;
  spaceId: string;
  creatorId: string;
  landlordId: string;
  startDate: string;
  endDate: string;
  durationDays: number;
  fees: FeeBreakdownDto;
  payment: {
    status: PaymentStatus;
    receiptId?: string;
    provider: string;
    paidAt?: string;
  };
  status: BookingStatus;
  cancellationReason?: string;
  cancelledAt?: string;
  space?: BookingSpaceRefDto;
  creator?: BookingUserRefDto;
  landlord?: BookingUserRefDto;
  createdAt: string;
  updatedAt: string;
}

export interface CreateBookingInput {
  spaceId: string;
  startDate: string;
  endDate: string;
}

function roundEur(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateSplitFees(dailyRateEur: number, durationDays: number): FeeBreakdownDto {
  const baseRentEur = roundEur(dailyRateEur * durationDays);
  const creatorFeeEur = roundEur(baseRentEur * CREATOR_SERVICE_FEE_RATE);
  const landlordFeeEur = roundEur(baseRentEur * LANDLORD_PLATFORM_FEE_RATE);
  const totalChargedToCreatorEur = roundEur(baseRentEur + creatorFeeEur);
  const netPayoutToLandlordEur = roundEur(baseRentEur - landlordFeeEur);
  const platformRevenueEur = roundEur(creatorFeeEur + landlordFeeEur);

  return {
    baseRentEur,
    creatorFeeEur,
    landlordFeeEur,
    totalChargedToCreatorEur,
    netPayoutToLandlordEur,
    platformRevenueEur
  };
}

function isMongoWriteConflict(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }
  const errObj = error as {
    code?: number;
    codeName?: string;
    errorLabels?: string[];
    message?: string;
  };
  if (errObj.code === 112 || errObj.codeName === "WriteConflict") {
    return true;
  }
  if (
    Array.isArray(errObj.errorLabels) &&
    errObj.errorLabels.includes("TransientTransactionError")
  ) {
    return true;
  }
  return typeof errObj.message === "string" && errObj.message.includes("Write conflict");
}

function extractId(field: unknown): string {
  if (field && typeof field === "object" && "_id" in field) {
    return String((field as { _id: Types.ObjectId })._id);
  }
  return String(field);
}

function mapBookingToDto(booking: IBooking): BookingDetailDto {
  const spaceField = booking.spaceId as unknown;
  const creatorField = booking.creatorId as unknown;
  const landlordField = booking.landlordId as unknown;

  let spaceDto: BookingSpaceRefDto | undefined;
  if (spaceField && typeof spaceField === "object" && "title" in spaceField) {
    const sp = spaceField as {
      _id: Types.ObjectId;
      title: string;
      address: string;
      district: string;
      dailyRateEur: number;
      media?: ISpaceMedia[];
    };
    const firstPhoto = (sp.media ?? []).find((m) => m.kind === "PHOTO");
    spaceDto = {
      id: sp._id.toString(),
      title: sp.title,
      address: sp.address,
      district: sp.district,
      dailyRateEur: sp.dailyRateEur,
      coverPhotoUrl: firstPhoto ? firstPhoto.url : null
    };
  }

  let creatorDto: BookingUserRefDto | undefined;
  if (creatorField && typeof creatorField === "object" && "fullName" in creatorField) {
    const cr = creatorField as {
      _id: Types.ObjectId;
      fullName: string;
      organizationName?: string;
    };
    creatorDto = {
      id: cr._id.toString(),
      fullName: cr.fullName,
      ...(cr.organizationName ? { organizationName: cr.organizationName } : {})
    };
  }

  let landlordDto: BookingUserRefDto | undefined;
  if (landlordField && typeof landlordField === "object" && "fullName" in landlordField) {
    const ll = landlordField as {
      _id: Types.ObjectId;
      fullName: string;
      organizationName?: string;
    };
    landlordDto = {
      id: ll._id.toString(),
      fullName: ll.fullName,
      ...(ll.organizationName ? { organizationName: ll.organizationName } : {})
    };
  }

  const platformRevenueEur = roundEur(
    booking.fees.creatorFeeEur + booking.fees.landlordFeeEur
  );

  return {
    id: booking._id.toString(),
    spaceId: extractId(spaceField),
    creatorId: extractId(creatorField),
    landlordId: extractId(landlordField),
    startDate: new Date(booking.startDate).toISOString().slice(0, 10),
    endDate: new Date(booking.endDate).toISOString().slice(0, 10),
    durationDays: booking.durationDays,
    fees: {
      baseRentEur: booking.fees.baseRentEur,
      creatorFeeEur: booking.fees.creatorFeeEur,
      landlordFeeEur: booking.fees.landlordFeeEur,
      totalChargedToCreatorEur: booking.fees.totalChargedToCreatorEur,
      netPayoutToLandlordEur: booking.fees.netPayoutToLandlordEur,
      platformRevenueEur
    },
    payment: {
      status: booking.payment.status,
      ...(booking.payment.receiptId ? { receiptId: booking.payment.receiptId } : {}),
      provider: booking.payment.provider,
      ...(booking.payment.paidAt ? { paidAt: booking.payment.paidAt.toISOString() } : {})
    },
    status: booking.status,
    ...(booking.cancellationReason ? { cancellationReason: booking.cancellationReason } : {}),
    ...(booking.cancelledAt ? { cancelledAt: booking.cancelledAt.toISOString() } : {}),
    ...(spaceDto ? { space: spaceDto } : {}),
    ...(creatorDto ? { creator: creatorDto } : {}),
    ...(landlordDto ? { landlord: landlordDto } : {}),
    createdAt: booking.createdAt.toISOString(),
    updatedAt: booking.updatedAt.toISOString()
  };
}

export class BookingService {
  constructor(private readonly bookingRepository: BookingRepository = new BookingRepository()) {}

  async createBookingRequest(
    creatorId: string,
    input: CreateBookingInput
  ): Promise<BookingDetailDto> {
    const startDate = parseStrictUtcDate(input.startDate);
    const endDate = parseStrictUtcDate(input.endDate);
    if (!startDate || !endDate) {
      throw ApiError.badRequest("Date di prenotazione non valide", [
        { field: "startDate", message: "Formato data atteso YYYY-MM-DD" }
      ]);
    }

    const durationDays = computeInclusiveDays(startDate, endDate);
    if (durationDays < MIN_BOOKING_DAYS || durationDays > MAX_BOOKING_DAYS) {
      throw ApiError.badRequest(
        `La durata dell'affitto flash deve essere compresa tra ${MIN_BOOKING_DAYS} e ${MAX_BOOKING_DAYS} giorni`,
        [{ field: "endDate", message: "Durata fuori dall'intervallo 1-30 giorni" }]
      );
    }

    const maxRetries = 4;
    let createdBookingId: string | null = null;

    for (let attempt = 1; attempt <= maxRetries; attempt += 1) {
      const session = await mongoose.startSession();
      try {
        await session.withTransaction(async () => {
          const space = await SpaceModel.findOne({
            _id: input.spaceId,
            isDeleted: false
          })
            .session(session)
            .exec();

          if (!space || space.status !== SpaceStatus.FREE) {
            throw new ApiError(
              404,
              ErrorCode.SPACE_NOT_FOUND,
              "Locale non trovato o non disponibile per la prenotazione"
            );
          }

          if (space.landlordId.toString() === creatorId) {
            throw ApiError.forbidden(
              "Un Proprietario non può prenotare un locale di sua proprietà"
            );
          }

          const lockedSpace = await SpaceModel.findOneAndUpdate(
            {
              _id: space._id,
              __v: space.__v,
              status: SpaceStatus.FREE,
              isDeleted: false
            },
            { $inc: { __v: 1 } },
            { session, new: true }
          ).exec();

          if (!lockedSpace) {
            throw new ApiError(
              409,
              ErrorCode.DOUBLE_BOOKING,
              "Conflitto concorrente sul locale selezionato: riprova o verifica disponibilità"
            );
          }

          const hasManualBlockOverlap = (lockedSpace.unavailablePeriods ?? []).some((period) => {
            const pStart = new Date(period.startDate);
            const pEnd = new Date(period.endDate);
            return pStart.getTime() <= endDate.getTime() && pEnd.getTime() >= startDate.getTime();
          });

          if (hasManualBlockOverlap) {
            throw new ApiError(
              409,
              ErrorCode.DOUBLE_BOOKING,
              "Il locale non è disponibile nelle date selezionate (periodo bloccato dal Proprietario)"
            );
          }

          const overlapping = await this.bookingRepository.findOverlappingBookings(
            lockedSpace._id,
            startDate,
            endDate,
            { session }
          );

          if (overlapping.length > 0) {
            throw new ApiError(
              409,
              ErrorCode.DOUBLE_BOOKING,
              "Le date selezionate si sovrappongono a una prenotazione già presente per questo locale"
            );
          }

          const fees = calculateSplitFees(lockedSpace.dailyRateEur, durationDays);

          const booking = await this.bookingRepository.createBooking(
            {
              spaceId: lockedSpace._id,
              creatorId: new Types.ObjectId(creatorId),
              landlordId: lockedSpace.landlordId,
              startDate,
              endDate,
              durationDays,
              fees: {
                baseRentEur: fees.baseRentEur,
                creatorFeeEur: fees.creatorFeeEur,
                landlordFeeEur: fees.landlordFeeEur,
                totalChargedToCreatorEur: fees.totalChargedToCreatorEur,
                netPayoutToLandlordEur: fees.netPayoutToLandlordEur
              },
              payment: {
                status: PaymentStatus.PENDING,
                provider: "SIMULATED_PCI_GATEWAY"
              },
              status: BookingStatus.PENDING_SIGNATURE
            },
            session
          );

          createdBookingId = booking._id.toString();
        });

        break;
      } catch (error) {
        if (isMongoWriteConflict(error) && attempt < maxRetries) {
          continue;
        }
        if (isMongoWriteConflict(error)) {
          throw new ApiError(
            409,
            ErrorCode.DOUBLE_BOOKING,
            "Conflitto di prenotazione simultanea sul locale: le date non sono più disponibili"
          );
        }
        throw error;
      } finally {
        await session.endSession();
      }
    }

    if (!createdBookingId) {
      throw new ApiError(
        409,
        ErrorCode.DOUBLE_BOOKING,
        "Impossibile completare la richiesta per conflitto concorrente sul locale"
      );
    }

    const hydrated = await this.bookingRepository.findByIdPopulated(createdBookingId);
    if (!hydrated) {
      throw ApiError.notFound("Prenotazione appena creata non trovata");
    }

    return mapBookingToDto(hydrated);
  }

  async assertSpaceAvailabilityForConfirmation(
    booking: IBooking,
    session: ClientSession
  ): Promise<void> {
    const space = await SpaceModel.findOne({
      _id: booking.spaceId,
      isDeleted: false
    })
      .session(session)
      .exec();

    if (!space || space.status !== SpaceStatus.FREE) {
      throw new ApiError(
        409,
        ErrorCode.DOUBLE_BOOKING,
        "Il locale non è più disponibile per la conferma della prenotazione"
      );
    }

    const lockedSpace = await SpaceModel.findOneAndUpdate(
      {
        _id: space._id,
        __v: space.__v,
        status: SpaceStatus.FREE,
        isDeleted: false
      },
      { $inc: { __v: 1 } },
      { session, new: true }
    ).exec();

    if (!lockedSpace) {
      throw new ApiError(
        409,
        ErrorCode.DOUBLE_BOOKING,
        "Conflitto concorrente durante la verifica finale di disponibilità del locale"
      );
    }

    const hasManualBlockOverlap = (lockedSpace.unavailablePeriods ?? []).some((period) => {
      const pStart = new Date(period.startDate);
      const pEnd = new Date(period.endDate);
      return (
        pStart.getTime() <= booking.endDate.getTime() &&
        pEnd.getTime() >= booking.startDate.getTime()
      );
    });

    if (hasManualBlockOverlap) {
      throw new ApiError(
        409,
        ErrorCode.DOUBLE_BOOKING,
        "Le date risultano ora bloccate dal Proprietario"
      );
    }

    const overlapping = await this.bookingRepository.findOverlappingBookings(
      lockedSpace._id,
      booking.startDate,
      booking.endDate,
      {
        session,
        excludeBookingId: booking._id
      }
    );

    if (overlapping.length > 0) {
      throw new ApiError(
        409,
        ErrorCode.DOUBLE_BOOKING,
        "Una prenotazione concorrente è già stata confermata sulle stesse date"
      );
    }
  }

  async listCreatorBookings(creatorId: string): Promise<BookingDetailDto[]> {
    const items = await this.bookingRepository.findByCreatorId(creatorId);
    return items.map(mapBookingToDto);
  }

  async listLandlordBookings(landlordId: string): Promise<BookingDetailDto[]> {
    const items = await this.bookingRepository.findByLandlordId(landlordId);
    return items.map(mapBookingToDto);
  }

  async getBookingByIdForUser(
    bookingId: string,
    requester: { userId: string; roles: UserRole[] }
  ): Promise<BookingDetailDto> {
    const booking = await this.bookingRepository.findByIdPopulated(bookingId);
    if (!booking) {
      throw ApiError.notFound("Prenotazione non trovata");
    }

    const creatorId = extractId(booking.creatorId);
    const landlordId = extractId(booking.landlordId);
    const isAdmin = requester.roles.includes(UserRole.ADMIN);

    if (creatorId !== requester.userId && landlordId !== requester.userId && !isAdmin) {
      throw ApiError.forbidden("Non sei autorizzato a consultare questa prenotazione");
    }

    return mapBookingToDto(booking);
  }

  async cancelBookingForUser(
    bookingId: string,
    requester: { userId: string },
    reason?: string
  ): Promise<BookingDetailDto> {
    const booking = await this.bookingRepository.findByIdRaw(bookingId);
    if (!booking) {
      throw ApiError.notFound("Prenotazione non trovata");
    }

    const isCreatorOwner = booking.creatorId.toString() === requester.userId;
    const isLandlordOwner = booking.landlordId.toString() === requester.userId;
    if (!isCreatorOwner && !isLandlordOwner) {
      throw ApiError.forbidden("Non sei autorizzato ad annullare questa prenotazione");
    }

    if (
      booking.status === BookingStatus.CANCELLED ||
      booking.status === BookingStatus.COMPLETED ||
      booking.status === BookingStatus.EXPIRED ||
      booking.status === BookingStatus.ACTIVE
    ) {
      throw ApiError.conflict(
        `Impossibile annullare una prenotazione in stato ${booking.status}`
      );
    }

    const now = new Date();
    const todayUtc = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );

    if (booking.status === BookingStatus.CONFIRMED && todayUtc.getTime() >= booking.startDate.getTime()) {
      throw ApiError.conflict(
        "Non è possibile annullare una prenotazione confermata a partire dalla data di inizio dell'affitto"
      );
    }

    if (booking.payment.status === PaymentStatus.PAID) {
      booking.payment.status = PaymentStatus.REFUNDED;
    }

    booking.status = BookingStatus.CANCELLED;
    booking.cancelledAt = now;
    if (reason && reason.trim()) {
      booking.cancellationReason = reason.trim();
    }

    await booking.save();

    const hydrated = await this.bookingRepository.findByIdPopulated(bookingId);
    return mapBookingToDto(hydrated ?? booking);
  }
}
