import { Types } from "mongoose";
import { BookingStatus } from "../constants/statuses";
import { ApiError } from "../errors/ApiError";
import { BookingModel, IReview, ReviewModel, SpaceModel, UserModel } from "../models";
import { CreateBookingReviewBodyInput } from "../validators/review.validator";

export interface ReviewDto {
  id: string;
  bookingId: string;
  spaceId: string;
  spaceTitle?: string;
  authorId: string;
  authorName?: string;
  targetUserId: string;
  direction: "CREATOR_TO_SPACE" | "LANDLORD_TO_CREATOR";
  rating: number;
  comment: string;
  createdAt: string;
}

function startOfTodayUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

export class ReviewService {
  private mapReviewToDto(
    rev: IReview,
    authorName?: string,
    spaceTitle?: string
  ): ReviewDto {
    return {
      id: rev._id.toString(),
      bookingId: rev.bookingId.toString(),
      spaceId: rev.spaceId.toString(),
      ...(spaceTitle ? { spaceTitle } : {}),
      authorId: rev.authorId.toString(),
      ...(authorName ? { authorName } : {}),
      targetUserId: rev.targetUserId.toString(),
      direction: rev.direction,
      rating: rev.rating,
      comment: rev.comment,
      createdAt: rev.createdAt.toISOString()
    };
  }

  private async recalculateSpaceRating(spaceId: Types.ObjectId): Promise<void> {
    const stats = await ReviewModel.aggregate<{ avgRating: number; count: number }>([
      { $match: { spaceId, direction: "CREATOR_TO_SPACE" } },
      { $group: { _id: "$spaceId", avgRating: { $avg: "$rating" }, count: { $sum: 1 } } }
    ]).exec();

    const reviewsCount = stats[0]?.count ?? 0;
    const averageRating = reviewsCount > 0 ? Number(stats[0].avgRating.toFixed(2)) : 0;
    await SpaceModel.findByIdAndUpdate(spaceId, {
      $set: { averageRating, reviewsCount }
    }).exec();
  }

  async submitBookingReview(
    bookingId: string,
    authorUserId: string,
    input: CreateBookingReviewBodyInput
  ): Promise<ReviewDto> {
    const booking = await BookingModel.findById(bookingId).exec();
    if (!booking) {
      throw ApiError.notFound("Prenotazione non trovata");
    }

    const isCreator = booking.creatorId.toString() === authorUserId;
    const isLandlord = booking.landlordId.toString() === authorUserId;
    if (!isCreator && !isLandlord) {
      throw ApiError.forbidden(
        "Solo il Creatore o il Proprietario della prenotazione possono inviare una recensione"
      );
    }

    const isConcluded =
      booking.status === BookingStatus.COMPLETED ||
      ((booking.status === BookingStatus.CONFIRMED || booking.status === BookingStatus.ACTIVE) &&
        new Date(booking.endDate) < startOfTodayUtc());

    if (!isConcluded) {
      throw ApiError.conflict(
        "La recensione reciproca può essere inviata solo al termine del periodo di prenotazione"
      );
    }

    const existing = await ReviewModel.findOne({
      bookingId: booking._id,
      authorId: new Types.ObjectId(authorUserId)
    }).exec();
    if (existing) {
      throw ApiError.conflict("Hai già inviato una recensione per questa prenotazione");
    }

    const direction: "CREATOR_TO_SPACE" | "LANDLORD_TO_CREATOR" = isCreator
      ? "CREATOR_TO_SPACE"
      : "LANDLORD_TO_CREATOR";
    const targetUserId = isCreator ? booking.landlordId : booking.creatorId;

    const created = await ReviewModel.create({
      bookingId: booking._id,
      spaceId: booking.spaceId,
      authorId: new Types.ObjectId(authorUserId),
      targetUserId,
      direction,
      rating: input.rating,
      comment: input.comment.trim()
    });

    if (direction === "CREATOR_TO_SPACE") {
      await this.recalculateSpaceRating(booking.spaceId);
    }

    const [author, space] = await Promise.all([
      UserModel.findById(authorUserId).select("fullName organizationName isAnonymized").lean().exec(),
      SpaceModel.findById(booking.spaceId).select("title").lean().exec()
    ]);

    const authorName = author
      ? author.isAnonymized
        ? "Utente Anonimizzato"
        : author.organizationName || author.fullName
      : undefined;

    return this.mapReviewToDto(created, authorName, space?.title);
  }

  async listBookingReviews(bookingId: string): Promise<{ data: ReviewDto[] }> {
    const reviews = await ReviewModel.find({ bookingId: new Types.ObjectId(bookingId) })
      .sort({ createdAt: -1 })
      .exec();
    const data = await this.enrichReviews(reviews);
    return { data };
  }

  async listUserReceivedReviews(targetUserId: string): Promise<{ data: ReviewDto[] }> {
    if (!Types.ObjectId.isValid(targetUserId)) {
      throw ApiError.badRequest("ID utente non valido");
    }
    const reviews = await ReviewModel.find({ targetUserId: new Types.ObjectId(targetUserId) })
      .sort({ createdAt: -1 })
      .limit(50)
      .exec();
    const data = await this.enrichReviews(reviews);
    return { data };
  }

  private async enrichReviews(reviews: IReview[]): Promise<ReviewDto[]> {
    if (reviews.length === 0) return [];
    const authorIds = Array.from(new Set(reviews.map((r) => r.authorId.toString())));
    const spaceIds = Array.from(new Set(reviews.map((r) => r.spaceId.toString())));

    const [authors, spaces] = await Promise.all([
      UserModel.find({ _id: { $in: authorIds } })
        .select("fullName organizationName isAnonymized")
        .lean()
        .exec(),
      SpaceModel.find({ _id: { $in: spaceIds } }).select("title").lean().exec()
    ]);

    const authorMap = new Map<string, string>();
    for (const a of authors) {
      authorMap.set(
        a._id.toString(),
        a.isAnonymized ? "Utente Anonimizzato" : a.organizationName || a.fullName
      );
    }
    const spaceMap = new Map<string, string>();
    for (const s of spaces) {
      spaceMap.set(s._id.toString(), s.title);
    }

    return reviews.map((rev) =>
      this.mapReviewToDto(
        rev,
        authorMap.get(rev.authorId.toString()),
        spaceMap.get(rev.spaceId.toString())
      )
    );
  }
}
