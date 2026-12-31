import { Types } from "mongoose";
import { BookingStatus } from "../constants/statuses";
import { ApiError } from "../errors/ApiError";
import { NotificationService } from "./notification.service";
import { BookingModel, IReview, ReviewModel, SpaceModel, UserModel } from "../models";
import { CreateBookingReviewBodyInput, ReplyReviewBodyInput } from "../validators/review.validator";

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
  tags: string[];
  isPublished: boolean;
  isHiddenByAdmin?: boolean;
  hiddenReason?: string;
  publishedAt?: string;
  landlordReply?: {
    comment: string;
    repliedAt: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface SpaceReviewsResponse {
  averageRating: number;
  reviewsCount: number;
  distribution: Record<number, number>;
  topTags: Array<{ tag: string; count: number }>;
  data: ReviewDto[];
}

function startOfTodayUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

function isDoubleBlindExpired(createdAt: Date): boolean {
  const fourteenDaysMs = 14 * 24 * 60 * 60 * 1000;
  return Date.now() - createdAt.getTime() >= fourteenDaysMs;
}

export class ReviewService {
  constructor(private readonly notificationService: NotificationService = new NotificationService()) {}
  private mapReviewToDto(
    rev: IReview,
    authorName?: string,
    spaceTitle?: string
  ): ReviewDto {
    const published = Boolean(rev.publishedAt) || isDoubleBlindExpired(rev.createdAt);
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
      comment: rev.comment ?? "",
      tags: Array.isArray(rev.tags) ? rev.tags : [],
      isPublished: published,
      ...(rev.isHiddenByAdmin ? { isHiddenByAdmin: true } : {}),
      ...(rev.hiddenReason ? { hiddenReason: rev.hiddenReason } : {}),
      ...(rev.publishedAt ? { publishedAt: rev.publishedAt.toISOString() } : {}),
      ...(rev.landlordReply
        ? {
            landlordReply: {
              comment: rev.landlordReply.comment,
              repliedAt: rev.landlordReply.repliedAt.toISOString()
            }
          }
        : {}),
      createdAt: rev.createdAt.toISOString(),
      updatedAt: rev.updatedAt.toISOString()
    };
  }

  private async recalculateSpaceRating(spaceId: Types.ObjectId): Promise<void> {
    const stats = await ReviewModel.aggregate<{ avgRating: number; count: number }>([
      {
        $match: {
          spaceId,
          direction: "CREATOR_TO_SPACE",
          isHiddenByAdmin: { $ne: true },
          $or: [
            { publishedAt: { $exists: true, $ne: null } },
            { createdAt: { $lte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) } }
          ]
        }
      },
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

    const counterpartyReview = await ReviewModel.findOne({
      bookingId: booking._id,
      authorId: targetUserId
    }).exec();

    const now = new Date();
    const publishedAt = counterpartyReview ? now : undefined;

    const created = await ReviewModel.create({
      bookingId: booking._id,
      spaceId: booking.spaceId,
      authorId: new Types.ObjectId(authorUserId),
      targetUserId,
      direction,
      rating: input.rating,
      comment: input.comment.trim(),
      tags: Array.from(new Set((input.tags ?? []).map((t) => t.trim()).filter(Boolean))),
      ...(publishedAt ? { publishedAt } : {})
    });

    if (counterpartyReview && !counterpartyReview.publishedAt) {
      counterpartyReview.publishedAt = now;
      await counterpartyReview.save();
    }

    if (publishedAt) {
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

    await this.notificationService
      .notifyReviewSubmitted({
        targetUserId: created.targetUserId,
        authorUserId: created.authorId,
        reviewId: created._id,
        spaceId: booking.spaceId,
        spaceTitle: space?.title ?? "Locale",
        isPublishedBoth: Boolean(publishedAt)
      })
      .catch(() => undefined);

    return this.mapReviewToDto(created, authorName, space?.title);
  }

  async updateBookingReview(
    bookingId: string,
    reviewId: string,
    authorUserId: string,
    input: CreateBookingReviewBodyInput
  ): Promise<ReviewDto> {
    const review = await ReviewModel.findOne({
      _id: new Types.ObjectId(reviewId),
      bookingId: new Types.ObjectId(bookingId)
    }).exec();

    if (!review) {
      throw ApiError.notFound("Recensione non trovata");
    }
    if (review.authorId.toString() !== authorUserId) {
      throw ApiError.forbidden("Puoi modificare solo la tua recensione");
    }
    if (review.publishedAt || isDoubleBlindExpired(review.createdAt)) {
      throw ApiError.conflict("La recensione è già pubblicata e non può più essere modificata");
    }

    review.rating = input.rating;
    review.comment = input.comment.trim();
    review.tags = Array.from(new Set((input.tags ?? []).map((t) => t.trim()).filter(Boolean)));
    await review.save();

    const [author, space] = await Promise.all([
      UserModel.findById(authorUserId).select("fullName organizationName isAnonymized").lean().exec(),
      SpaceModel.findById(review.spaceId).select("title").lean().exec()
    ]);
    const authorName = author
      ? author.isAnonymized
        ? "Utente Anonimizzato"
        : author.organizationName || author.fullName
      : undefined;

    await this.notificationService
      .notifyReviewReply({
        creatorId: review.authorId,
        reviewId: review._id,
        spaceId: review.spaceId,
        spaceTitle: space?.title ?? "Locale"
      })
      .catch(() => undefined);

    return this.mapReviewToDto(review, authorName, space?.title);
  }

  async replyToReview(
    reviewId: string,
    landlordUserId: string,
    input: ReplyReviewBodyInput
  ): Promise<ReviewDto> {
    const review = await ReviewModel.findById(reviewId).exec();
    if (!review) {
      throw ApiError.notFound("Recensione non trovata");
    }
    if (review.direction !== "CREATOR_TO_SPACE") {
      throw ApiError.conflict("È possibile rispondere solo alle recensioni sui locali");
    }
    if (review.targetUserId.toString() !== landlordUserId) {
      throw ApiError.forbidden("Solo il Proprietario del locale può rispondere a questa recensione");
    }
    if (!review.publishedAt && !isDoubleBlindExpired(review.createdAt)) {
      throw ApiError.conflict("Puoi rispondere solo dopo la pubblicazione della recensione");
    }

    review.landlordReply = {
      comment: input.comment.trim(),
      repliedAt: new Date()
    };
    await review.save();

    const [author, space] = await Promise.all([
      UserModel.findById(review.authorId).select("fullName organizationName isAnonymized").lean().exec(),
      SpaceModel.findById(review.spaceId).select("title").lean().exec()
    ]);
    const authorName = author
      ? author.isAnonymized
        ? "Utente Anonimizzato"
        : author.organizationName || author.fullName
      : undefined;

    await this.notificationService
      .notifyReviewReply({
        creatorId: review.authorId,
        reviewId: review._id,
        spaceId: review.spaceId,
        spaceTitle: space?.title ?? "Locale"
      })
      .catch(() => undefined);

    return this.mapReviewToDto(review, authorName, space?.title);
  }

  async listBookingReviews(bookingId: string, viewerUserId?: string): Promise<{ data: ReviewDto[] }> {
    const reviews = await ReviewModel.find({ bookingId: new Types.ObjectId(bookingId) })
      .sort({ createdAt: -1 })
      .exec();

    const visible = reviews.filter((rev) => {
      const isAuthor = Boolean(viewerUserId && rev.authorId.toString() === viewerUserId);
      if (rev.isHiddenByAdmin && !isAuthor) return false;
      if (rev.publishedAt || isDoubleBlindExpired(rev.createdAt)) return true;
      return isAuthor;
    });

    const data = await this.enrichReviews(visible);
    return { data };
  }

  async listSpaceReviews(
    spaceId: string,
    viewer?: { userId: string; isAdmin: boolean }
  ): Promise<SpaceReviewsResponse> {
    if (!Types.ObjectId.isValid(spaceId)) {
      throw ApiError.badRequest("ID locale non valido");
    }

    const publishedCondition = {
      $or: [
        { publishedAt: { $exists: true, $ne: null } },
        { createdAt: { $lte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) } }
      ]
    };

    const filter: Record<string, unknown> = {
      spaceId: new Types.ObjectId(spaceId),
      direction: "CREATOR_TO_SPACE"
    };

    if (!viewer?.isAdmin) {
      if (viewer?.userId && Types.ObjectId.isValid(viewer.userId)) {
        filter.$or = [
          { authorId: new Types.ObjectId(viewer.userId) },
          {
            $and: [
              publishedCondition,
              { isHiddenByAdmin: { $ne: true } }
            ]
          }
        ];
      } else {
        filter.$and = [
          publishedCondition,
          { isHiddenByAdmin: { $ne: true } }
        ];
      }
    }

    const reviews = await ReviewModel.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .exec();

    const visibleForStats = reviews.filter(
      (r) => !r.isHiddenByAdmin && (Boolean(r.publishedAt) || isDoubleBlindExpired(r.createdAt))
    );
    const distribution: Record<number, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    const tagCounts = new Map<string, number>();
    let sum = 0;

    for (const r of visibleForStats) {
      sum += r.rating;
      distribution[r.rating] = (distribution[r.rating] ?? 0) + 1;
      for (const t of r.tags ?? []) {
        tagCounts.set(t, (tagCounts.get(t) ?? 0) + 1);
      }
    }

    const topTags = Array.from(tagCounts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);

    const data = await this.enrichReviews(reviews);
    const reviewsCount = visibleForStats.length;
    const averageRating = reviewsCount > 0 ? Number((sum / reviewsCount).toFixed(2)) : 0;

    return { averageRating, reviewsCount, distribution, topTags, data };
  }

  async listUserReceivedReviews(targetUserId: string): Promise<{ data: ReviewDto[] }> {
    if (!Types.ObjectId.isValid(targetUserId)) {
      throw ApiError.badRequest("ID utente non valido");
    }
    const reviews = await ReviewModel.find({
      targetUserId: new Types.ObjectId(targetUserId),
      isHiddenByAdmin: { $ne: true },
      $or: [
        { publishedAt: { $exists: true, $ne: null } },
        { createdAt: { $lte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) } }
      ]
    })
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
