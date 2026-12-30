import { NextFunction, Request, Response } from "express";
import { Types } from "mongoose";
import { BookingStatus, SpaceStatus } from "../constants/statuses";
import { ApiError } from "../errors/ApiError";
import { ErrorCode } from "../errors/errorCodes";
import {
  BookingModel,
  EventModel,
  ModerationActionType,
  ModerationLogModel,
  ModerationTargetType,
  ReviewModel,
  SpaceModel,
  UserModel
} from "../models";
import { NotificationService } from "../services/notification.service";

const notificationService = new NotificationService();

function toTrimmedQuery(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

function extractReason(req: Request): string | undefined {
  const fromBody = (req.body as { reason?: unknown } | undefined)?.reason;
  if (typeof fromBody === "string" && fromBody.trim().length > 0) {
    return fromBody.trim().slice(0, 500);
  }
  const fromQuery = req.query.reason;
  if (typeof fromQuery === "string" && fromQuery.trim().length > 0) {
    return fromQuery.trim().slice(0, 500);
  }
  return undefined;
}

function formatModerationMessage(base: string, reason?: string): string {
  return reason ? `${base}: ${reason}` : `${base}.`;
}

function escapeRegex(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function recalculateSpaceRating(spaceId: Types.ObjectId): Promise<void> {
  const stats = await ReviewModel.aggregate<{ avgRating: number; count: number }>([
    {
      $match: {
        spaceId,
        direction: "CREATOR_TO_SPACE",
        isHiddenByAdmin: { $ne: true }
      }
    },
    { $group: { _id: null, avgRating: { $avg: "$rating" }, count: { $sum: 1 } } }
  ]).exec();

  const reviewsCount = stats[0]?.count ?? 0;
  const averageRating = reviewsCount > 0 ? Number(stats[0].avgRating.toFixed(2)) : 0;
  await SpaceModel.findByIdAndUpdate(spaceId, { $set: { averageRating, reviewsCount } }).exec();
}

async function recordModerationLog(params: {
  adminUserId?: string;
  action: ModerationActionType;
  targetType: ModerationTargetType;
  targetId: Types.ObjectId;
  targetLabel: string;
  affectedUserIds: Types.ObjectId[];
  reason?: string;
}): Promise<void> {
  if (!params.adminUserId || !Types.ObjectId.isValid(params.adminUserId)) {
    return;
  }

  const uniqueAffected = Array.from(
    new Set(params.affectedUserIds.map((id) => id.toString()))
  ).map((id) => new Types.ObjectId(id));

  await ModerationLogModel.create({
    adminId: new Types.ObjectId(params.adminUserId),
    action: params.action,
    targetType: params.targetType,
    targetId: params.targetId,
    targetLabel: params.targetLabel.slice(0, 200),
    affectedUserIds: uniqueAffected,
    ...(params.reason ? { reason: params.reason } : {})
  });
}

export class AdminModerationController {
  getOverview = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const [
        usersTotal,
        usersAnonymized,
        spacesTotal,
        spacesPending,
        spacesSuspended,
        eventsTotal,
        eventsHidden,
        reviewsTotal,
        bookingsTotal,
        bookingsActive
      ] = await Promise.all([
        UserModel.countDocuments({}).exec(),
        UserModel.countDocuments({ isAnonymized: true }).exec(),
        SpaceModel.countDocuments({ isDeleted: { $ne: true } }).exec(),
        SpaceModel.countDocuments({
          isDeleted: { $ne: true },
          status: SpaceStatus.PENDING_VALIDATION
        }).exec(),
        SpaceModel.countDocuments({
          isDeleted: { $ne: true },
          $or: [{ isHiddenByAdmin: true }, { status: SpaceStatus.SUSPENDED }]
        }).exec(),
        EventModel.countDocuments({}).exec(),
        EventModel.countDocuments({
          $or: [{ isHiddenByAdmin: true }, { isPublished: false }]
        }).exec(),
        ReviewModel.countDocuments({}).exec(),
        BookingModel.countDocuments({}).exec(),
        BookingModel.countDocuments({
          status: { $in: [BookingStatus.CONFIRMED, BookingStatus.ACTIVE] }
        }).exec()
      ]);

      res.status(200).json({
        usersTotal,
        usersAnonymized,
        spacesTotal,
        spacesPending,
        spacesSuspended,
        eventsTotal,
        eventsHidden,
        reviewsTotal,
        bookingsTotal,
        bookingsActive
      });
    } catch (error) {
      next(error);
    }
  };

  listReviews = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const q = toTrimmedQuery(req.query.q);
      const direction = toTrimmedQuery(req.query.direction);
      const filter: Record<string, unknown> = {};

      if (direction === "CREATOR_TO_SPACE" || direction === "LANDLORD_TO_CREATOR") {
        filter.direction = direction;
      }

      const reviews = await ReviewModel.find(filter)
        .sort({ createdAt: -1 })
        .limit(200)
        .populate("authorId", "fullName email")
        .populate("targetUserId", "fullName email")
        .populate("spaceId", "title district")
        .lean()
        .exec();

      const mapped = reviews.map((r) => {
        const author = r.authorId as unknown as { _id?: Types.ObjectId; fullName?: string; email?: string } | null;
        const target = r.targetUserId as unknown as { _id?: Types.ObjectId; fullName?: string; email?: string } | null;
        const space = r.spaceId as unknown as { _id?: Types.ObjectId; title?: string; district?: string } | null;
        return {
          id: r._id.toString(),
          bookingId: r.bookingId.toString(),
          spaceId: space?._id?.toString() ?? String(r.spaceId),
          spaceTitle: space?.title ?? "Locale rimosso",
          spaceDistrict: space?.district ?? "",
          authorId: author?._id?.toString() ?? String(r.authorId),
          authorName: author?.fullName ?? "Utente",
          authorEmail: author?.email ?? "",
          targetUserId: target?._id?.toString() ?? String(r.targetUserId),
          targetName: target?.fullName ?? "Utente",
          direction: r.direction,
          rating: r.rating,
          comment: r.comment,
          tags: r.tags ?? [],
          isHiddenByAdmin: Boolean(r.isHiddenByAdmin),
          hiddenReason: r.hiddenReason ?? null,
          landlordReply: r.landlordReply
            ? {
                comment: r.landlordReply.comment,
                repliedAt: r.landlordReply.repliedAt.toISOString()
              }
            : null,
          createdAt: r.createdAt.toISOString()
        };
      });

      const data = q
        ? mapped.filter((item) => {
            const needle = q.toLowerCase();
            return (
              item.spaceTitle.toLowerCase().includes(needle) ||
              item.authorName.toLowerCase().includes(needle) ||
              item.targetName.toLowerCase().includes(needle) ||
              item.comment.toLowerCase().includes(needle)
            );
          })
        : mapped;

      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  };

  // Eliminazione logica unificata per recensioni (Nascondi)
  deleteReview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = String(req.params.id);
      const reason = extractReason(req);

      const review = await ReviewModel.findById(id).exec();
      if (!review) {
        next(new ApiError(404, ErrorCode.NOT_FOUND, "Recensione non trovata"));
        return;
      }

      review.isHiddenByAdmin = true;
      review.hiddenAt = new Date();
      review.hiddenReason = reason;
      await review.save();

      if (review.direction === "CREATOR_TO_SPACE") {
        await recalculateSpaceRating(review.spaceId);
      }

      const space = await SpaceModel.findById(review.spaceId).select("title").lean().exec();
      const targetLabel = space?.title ? `Recensione su "${space.title}"` : "Recensione";
      const affectedUserIds = [review.authorId];

      await Promise.all([
        recordModerationLog({
          adminUserId: req.authUser?.userId,
          action: "DELETE_REVIEW",
          targetType: "REVIEW",
          targetId: review._id,
          targetLabel,
          affectedUserIds,
          reason
        }),
        notificationService.notifyUsersOfModeration({
          recipientUserIds: affectedUserIds,
          title: "La tua recensione è stata sospesa",
          message: formatModerationMessage(
            space?.title
              ? `La tua recensione per "${space.title}" è stata sospesa da un amministratore`
              : "La tua recensione è stata sospesa da un amministratore",
            reason
          ),
          relatedEntityType: "REVIEW",
          relatedEntityId: review._id,
          actionUrl: `/spaces/${review.spaceId.toString()}#review-${review._id.toString()}`
        })
      ]);

      res.status(200).json({
        id: review._id.toString(),
        isHiddenByAdmin: true,
        hiddenReason: review.hiddenReason ?? null
      });
    } catch (error) {
      next(error);
    }
  };

  // Ripristino recensione sospesa
  restoreReview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = String(req.params.id);
      const reason = extractReason(req);

      const review = await ReviewModel.findById(id).exec();
      if (!review) {
        next(new ApiError(404, ErrorCode.NOT_FOUND, "Recensione non trovata"));
        return;
      }

      review.isHiddenByAdmin = false;
      review.hiddenAt = undefined;
      review.hiddenReason = undefined;
      await review.save();

      if (review.direction === "CREATOR_TO_SPACE") {
        await recalculateSpaceRating(review.spaceId);
      }

      const space = await SpaceModel.findById(review.spaceId).select("title").lean().exec();
      const targetLabel = space?.title ? `Recensione su "${space.title}"` : "Recensione";
      const affectedUserIds = [review.authorId];

      await recordModerationLog({
        adminUserId: req.authUser?.userId,
        action: "RESTORE_REVIEW",
        targetType: "REVIEW",
        targetId: review._id,
        targetLabel,
        affectedUserIds,
        reason
      });

      await notificationService.notifyUsersOfModeration({
        recipientUserIds: affectedUserIds,
        title: "La tua recensione è stata ripristinata",
        message: formatModerationMessage(
          space?.title
            ? `La tua recensione per "${space.title}" è stata ripristinata da un amministratore`
            : "La tua recensione è stata ripristinata da un amministratore",
          reason
        ),
        relatedEntityType: "REVIEW",
        relatedEntityId: review._id,
        actionUrl: `/spaces/${review.spaceId.toString()}#review-${review._id.toString()}`
      });

      res.status(200).json({
        id: review._id.toString(),
        isHiddenByAdmin: false,
        hiddenReason: null
      });
    } catch (error) {
      next(error);
    }
  };

  listSpaces = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const q = toTrimmedQuery(req.query.q);
      const status = toTrimmedQuery(req.query.status);
      const filter: Record<string, unknown> = { isDeleted: { $ne: true } };

      if (status && Object.values(SpaceStatus).includes(status as SpaceStatus)) {
        filter.status = status;
      }
      if (q) {
        const rx = new RegExp(escapeRegex(q), "i");
        filter.$or = [{ title: rx }, { address: rx }, { district: rx }, { category: rx }];
      }

      const spaces = await SpaceModel.find(filter)
        .sort({ createdAt: -1 })
        .limit(200)
        .populate("landlordId", "fullName email")
        .lean()
        .exec();

      const data = spaces.map((s) => {
        const landlord = s.landlordId as unknown as { _id?: Types.ObjectId; fullName?: string; email?: string } | null;
        return {
          id: s._id.toString(),
          title: s.title,
          category: s.category,
          address: s.address,
          district: s.district,
          dailyRateEur: s.dailyRateEur,
          areaSqm: s.areaSqm,
          status: s.status,
          isUnlisted: Boolean(s.isUnlisted),
          isHiddenByAdmin: Boolean(s.isHiddenByAdmin),
          hiddenReason: s.hiddenReason ?? null,
          averageRating: s.averageRating ?? 0,
          reviewsCount: s.reviewsCount ?? 0,
          landlordName: landlord?.fullName ?? "Locatario",
          landlordEmail: landlord?.email ?? "",
          createdAt: s.createdAt.toISOString()
        };
      });

      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  };

  updateSpaceStatus = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = String(req.params.id);
      const { status } = req.body as { status: SpaceStatus.FREE | SpaceStatus.SUSPENDED };
      const reason = extractReason(req);

      const space = await SpaceModel.findOne({ _id: id, isDeleted: { $ne: true } }).exec();
      if (!space) {
        next(new ApiError(404, ErrorCode.SPACE_NOT_FOUND, "Locale non trovato"));
        return;
      }

      if (space.status === SpaceStatus.PENDING_VALIDATION) {
        next(
          ApiError.badRequest(
            "I locali in attesa di validazione vanno approvati o rifiutati dalla sezione Validazione Locali."
          )
        );
        return;
      }

      const isHidden = status === SpaceStatus.SUSPENDED;
      space.status = status;
      space.isHiddenByAdmin = isHidden;
      space.hiddenAt = isHidden ? new Date() : undefined;
      space.hiddenReason = isHidden ? reason : undefined;
      await space.save();

      const affectedUserIds = [space.landlordId];

      await Promise.all([
        recordModerationLog({
          adminUserId: req.authUser?.userId,
          action: isHidden ? "SUSPEND_SPACE" : "RESTORE_SPACE",
          targetType: "SPACE",
          targetId: space._id,
          targetLabel: space.title,
          affectedUserIds,
          reason
        }),
        notificationService.notifyUsersOfModeration({
          recipientUserIds: affectedUserIds,
          title: isHidden
            ? "Il tuo locale è stato sospeso"
            : "Il tuo locale è stato ripristinato",
          message: formatModerationMessage(
            isHidden
              ? `Il tuo locale "${space.title}" è stato sospeso dal catalogo pubblico da un amministratore`
              : `Il tuo locale "${space.title}" è stato ripristinato nel catalogo pubblico da un amministratore`,
            reason
          ),
          relatedEntityType: "SPACE",
          relatedEntityId: space._id,
          actionUrl: `/spaces/${space._id.toString()}`
        })
      ]);

      res.status(200).json({
        id: space._id.toString(),
        status: space.status,
        isHiddenByAdmin: isHidden,
        hiddenReason: space.hiddenReason ?? null
      });
    } catch (error) {
      next(error);
    }
  };

  listEvents = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const q = toTrimmedQuery(req.query.q);
      const sourceType = toTrimmedQuery(req.query.sourceType);
      const filter: Record<string, unknown> = {};

      if (sourceType === "ADMIN_CUSTOM" || sourceType === "POPUP_BOOKING") {
        filter.sourceType = sourceType;
      }
      if (q) {
        const rx = new RegExp(escapeRegex(q), "i");
        filter.$or = [{ title: rx }, { address: rx }, { district: rx }, { category: rx }];
      }

      const events = await EventModel.find(filter)
        .sort({ startDate: -1 })
        .limit(200)
        .populate("creatorId", "fullName email")
        .lean()
        .exec();

      const data = events.map((ev) => {
        const creator = ev.creatorId as unknown as { fullName?: string; email?: string } | null;
        return {
          id: ev._id.toString(),
          sourceType: ev.sourceType ?? "POPUP_BOOKING",
          title: ev.title,
          category: ev.category,
          address: ev.address,
          district: ev.district,
          organizerName: ev.organizerName || creator?.fullName || "Organizzatore",
          startDate: ev.startDate.toISOString().slice(0, 10),
          endDate: ev.endDate.toISOString().slice(0, 10),
          openingHours: ev.openingHours,
          isPublished: ev.isPublished,
          isHiddenByAdmin: Boolean(ev.isHiddenByAdmin || !ev.isPublished),
          hiddenReason: ev.hiddenReason ?? null,
          coverImageUrl: ev.coverImageUrl ?? null
        };
      });

      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  };

  // Unificato: Nascondi / Ripristina logico per eventi
  updateEventVisibility = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = String(req.params.id);
      const { isPublished } = req.body as { isPublished: boolean };
      const reason = extractReason(req);
      const isHidden = !isPublished;

      const event = await EventModel.findByIdAndUpdate(
        id,
        isHidden
          ? {
              $set: {
                isPublished: false,
                isHiddenByAdmin: true,
                hiddenAt: new Date(),
                ...(reason ? { hiddenReason: reason } : {})
              },
              ...(!reason ? { $unset: { hiddenReason: "" } } : {})
            }
          : {
              $set: {
                isPublished: true,
                isHiddenByAdmin: false
              },
              $unset: { hiddenAt: "", hiddenReason: "" }
            },
        { new: true }
      ).exec();

      if (!event) {
        next(new ApiError(404, ErrorCode.EVENT_NOT_FOUND, "Evento non trovato"));
        return;
      }

      const affectedUserIds = event.creatorId ? [event.creatorId] : [];

      await Promise.all([
        recordModerationLog({
          adminUserId: req.authUser?.userId,
          action: isHidden ? "HIDE_EVENT" : "PUBLISH_EVENT",
          targetType: "EVENT",
          targetId: event._id,
          targetLabel: event.title,
          affectedUserIds,
          reason
        }),
        notificationService.notifyUsersOfModeration({
          recipientUserIds: affectedUserIds,
          title: isHidden
            ? "Il tuo evento è stato sospeso"
            : "Il tuo evento è stato ripristinato",
          message: formatModerationMessage(
            isHidden
              ? `Il tuo evento "${event.title}" è stato sospeso dal calendario pubblico da un amministratore`
              : `Il tuo evento "${event.title}" è stato ripristinato nel calendario pubblico da un amministratore`,
            reason
          ),
          relatedEntityType: "EVENT",
          relatedEntityId: event._id,
          actionUrl: `/events/${event._id.toString()}`
        })
      ]);

      res.status(200).json({
        id: event._id.toString(),
        isPublished: event.isPublished,
        isHiddenByAdmin: Boolean(event.isHiddenByAdmin),
        hiddenReason: event.hiddenReason ?? null
      });
    } catch (error) {
      next(error);
    }
  };

  // DELETE eventi -> ora esegue eliminazione logica (Nascondi)
  deleteEvent = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    req.body = { ...(req.body as Record<string, unknown>), isPublished: false };
    await this.updateEventVisibility(req, res, next);
  };

  listUsers = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const q = toTrimmedQuery(req.query.q);
      const role = toTrimmedQuery(req.query.role);
      const filter: Record<string, unknown> = {};

      if (role) {
        filter.$or = [{ role }, { roles: role }];
      }
      if (q) {
        const rx = new RegExp(escapeRegex(q), "i");
        const searchClause = [{ fullName: rx }, { email: rx }, { organizationName: rx }];
        if (filter.$or) {
          filter.$and = [{ $or: filter.$or }, { $or: searchClause }];
          delete filter.$or;
        } else {
          filter.$or = searchClause;
        }
      }

      const users = await UserModel.find(filter)
        .select("fullName email role roles organizationName isAnonymized anonymizedAt createdAt")
        .sort({ createdAt: -1 })
        .limit(200)
        .lean()
        .exec();

      const data = users.map((u) => ({
        id: u._id.toString(),
        fullName: u.fullName,
        email: u.email,
        role: u.role,
        roles: u.roles ?? [u.role],
        organizationName: u.organizationName ?? null,
        isAnonymized: Boolean(u.isAnonymized),
        createdAt: u.createdAt.toISOString()
      }));

      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  };

  listBookings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const q = toTrimmedQuery(req.query.q);
      const status = toTrimmedQuery(req.query.status);
      const filter: Record<string, unknown> = {};

      if (status && Object.values(BookingStatus).includes(status as BookingStatus)) {
        filter.status = status;
      }

      const bookings = await BookingModel.find(filter)
        .sort({ createdAt: -1 })
        .limit(200)
        .populate("spaceId", "title district")
        .populate("creatorId", "fullName email")
        .populate("landlordId", "fullName email")
        .lean()
        .exec();

      const mapped = bookings.map((b) => {
        const space = b.spaceId as unknown as { _id?: Types.ObjectId; title?: string; district?: string } | null;
        const creator = b.creatorId as unknown as { fullName?: string; email?: string } | null;
        const landlord = b.landlordId as unknown as { fullName?: string; email?: string } | null;
        return {
          id: b._id.toString(),
          spaceId: space?._id?.toString() ?? String(b.spaceId),
          spaceTitle: space?.title ?? "Locale",
          spaceDistrict: space?.district ?? "",
          creatorName: creator?.fullName ?? "Creator",
          creatorEmail: creator?.email ?? "",
          landlordName: landlord?.fullName ?? "Locatario",
          landlordEmail: landlord?.email ?? "",
          startDate: b.startDate.toISOString().slice(0, 10),
          endDate: b.endDate.toISOString().slice(0, 10),
          totalAmountEur: b.fees?.totalChargedToCreatorEur ?? 0,
          status: b.status,
          paymentStatus: b.payment?.status ?? "PENDING",
          createdAt: b.createdAt.toISOString()
        };
      });

      const data = q
        ? mapped.filter((item) => {
            const needle = q.toLowerCase();
            return (
              item.spaceTitle.toLowerCase().includes(needle) ||
              item.creatorName.toLowerCase().includes(needle) ||
              item.landlordName.toLowerCase().includes(needle)
            );
          })
        : mapped;

      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  };
}