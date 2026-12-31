import { Types } from "mongoose";
import { UserRole } from "../constants/roles";
import { ApiError } from "../errors/ApiError";
import { ErrorCode } from "../errors/errorCodes";
import {
  INotification,
  NotificationModel,
  NotificationRelatedEntityType,
  NotificationType,
  UserModel
} from "../models";

export interface NotificationDto {
  id: string;
  recipientUserId: string;
  type: NotificationType;
  title: string;
  message: string;
  relatedEntityType?: NotificationRelatedEntityType;
  relatedEntityId?: string;
  actionUrl?: string;
  isRead: boolean;
  readAt?: string;
  createdAt: string;
}

export interface UserNotificationsResponseDto {
  data: NotificationDto[];
  unreadCount: number;
}

function mapNotificationDto(doc: INotification): NotificationDto {
  return {
    id: doc._id.toString(),
    recipientUserId: doc.recipientUserId.toString(),
    type: doc.type,
    title: doc.title,
    message: doc.message,
    ...(doc.relatedEntityType ? { relatedEntityType: doc.relatedEntityType } : {}),
    ...(doc.relatedEntityId ? { relatedEntityId: doc.relatedEntityId.toString() } : {}),
    ...(doc.actionUrl ? { actionUrl: doc.actionUrl } : {}),
    isRead: doc.isRead,
    ...(doc.readAt ? { readAt: doc.readAt.toISOString() } : {}),
    createdAt: doc.createdAt.toISOString()
  };
}

export class NotificationService {
  async notifyAdminsOfSpaceSubmission(
    spaceId: Types.ObjectId,
    spaceTitle: string
  ): Promise<void> {
    const admins = await UserModel.find({
      isAnonymized: { $ne: true },
      $or: [{ role: UserRole.ADMIN }, { roles: UserRole.ADMIN }]
    })
      .select("_id")
      .lean()
      .exec();

    if (admins.length === 0) {
      return;
    }

    await NotificationModel.insertMany(
      admins.map((admin) => ({
        recipientUserId: admin._id,
        type: "SPACE_SUBMITTED" as NotificationType,
        title: "Nuovo locale da validare",
        message: `È stato inserito il nuovo locale "${spaceTitle}" in attesa di validazione tecnica.`,
        relatedEntityType: "SPACE" as NotificationRelatedEntityType,
        relatedEntityId: spaceId,
        isRead: false
      }))
    );
  }

  async notifyLandlordSpaceApproved(
    landlordId: Types.ObjectId,
    spaceId: Types.ObjectId,
    spaceTitle: string
  ): Promise<void> {
    await NotificationModel.create({
      recipientUserId: landlordId,
      type: "SPACE_APPROVED",
      title: "Locale approvato e pubblicato",
      message: `Il tuo locale "${spaceTitle}" è stato approvato ed è ora pubblicato nel catalogo pubblico.`,
      relatedEntityType: "SPACE",
      relatedEntityId: spaceId,
      isRead: false
    });
  }

  async notifyLandlordSpaceRejected(
    landlordId: Types.ObjectId,
    spaceId: Types.ObjectId,
    spaceTitle: string,
    rejectionReason: string
  ): Promise<void> {
    await NotificationModel.create({
      recipientUserId: landlordId,
      type: "SPACE_REJECTED",
      title: "Locale rifiutato in fase di validazione",
      message: `Il tuo locale "${spaceTitle}" non è stato approvato. Motivazione: ${rejectionReason}`,
      relatedEntityType: "SPACE",
      relatedEntityId: spaceId,
      isRead: false
    });
  }

  async notifyUsersOfModeration(params: {
    recipientUserIds: Types.ObjectId[];
    title: string;
    message: string;
    relatedEntityType?: NotificationRelatedEntityType;
    relatedEntityId?: Types.ObjectId;
    actionUrl?: string;
  }): Promise<void> {
    const uniqueIds = Array.from(
      new Set(params.recipientUserIds.map((id) => id.toString()))
    ).map((id) => new Types.ObjectId(id));

    if (uniqueIds.length === 0) {
      return;
    }

    await NotificationModel.insertMany(
      uniqueIds.map((recipientUserId) => ({
        recipientUserId,
        type: "SYSTEM" as NotificationType,
        title: params.title.slice(0, 160),
        message: params.message.slice(0, 1000),
        ...(params.relatedEntityType ? { relatedEntityType: params.relatedEntityType } : {}),
        ...(params.relatedEntityId ? { relatedEntityId: params.relatedEntityId } : {}),
        ...(params.actionUrl ? { actionUrl: params.actionUrl } : {}),
        isRead: false
      }))
    );
  }

  async notifyLandlordBookingCreated(params: {
    landlordId: Types.ObjectId;
    bookingId: Types.ObjectId;
    spaceTitle: string;
    startDate: Date;
    endDate: Date;
    creatorName?: string;
  }): Promise<void> {
    const startStr = params.startDate.toISOString().slice(0, 10);
    const endStr = params.endDate.toISOString().slice(0, 10);
    const who = params.creatorName ? ` da ${params.creatorName}` : "";
    await NotificationModel.create({
      recipientUserId: params.landlordId,
      type: "BOOKING_CREATED",
      title: "Nuova richiesta di prenotazione",
      message: `Nuova prenotazione per "${params.spaceTitle}"${who} dal ${startStr} al ${endStr}.`,
      relatedEntityType: "BOOKING",
      relatedEntityId: params.bookingId,
      actionUrl: "/landlord/dashboard",
      isRead: false
    });
  }

  async notifyLandlordContractSigned(params: {
    landlordId: Types.ObjectId;
    bookingId: Types.ObjectId;
    spaceTitle: string;
  }): Promise<void> {
    await NotificationModel.create({
      recipientUserId: params.landlordId,
      type: "BOOKING_CONTRACT_SIGNED",
      title: "Contratto firmato dal Creatore",
      message: `Il contratto per "${params.spaceTitle}" è stato firmato. In attesa del completamento del pagamento.`,
      relatedEntityType: "BOOKING",
      relatedEntityId: params.bookingId,
      actionUrl: "/landlord/dashboard",
      isRead: false
    });
  }

  async notifyBookingConfirmed(params: {
    creatorId: Types.ObjectId;
    landlordId: Types.ObjectId;
    bookingId: Types.ObjectId;
    spaceTitle: string;
    startDate: Date;
    endDate: Date;
  }): Promise<void> {
    const startStr = params.startDate.toISOString().slice(0, 10);
    const endStr = params.endDate.toISOString().slice(0, 10);
    await NotificationModel.insertMany([
      {
        recipientUserId: params.creatorId,
        type: "BOOKING_CONFIRMED" as NotificationType,
        title: "Prenotazione confermata e pagata",
        message: `La tua prenotazione per "${params.spaceTitle}" (${startStr} – ${endStr}) è confermata. Ora puoi pubblicare il tuo Pop-Up Store.`,
        relatedEntityType: "BOOKING" as NotificationRelatedEntityType,
        relatedEntityId: params.bookingId,
        actionUrl: "/creator/dashboard",
        isRead: false
      },
      {
        recipientUserId: params.landlordId,
        type: "BOOKING_CONFIRMED" as NotificationType,
        title: "Prenotazione confermata sul tuo locale",
        message: `Il pagamento per "${params.spaceTitle}" (${startStr} – ${endStr}) è stato completato. La prenotazione è confermata.`,
        relatedEntityType: "BOOKING" as NotificationRelatedEntityType,
        relatedEntityId: params.bookingId,
        actionUrl: "/landlord/dashboard",
        isRead: false
      }
    ]);
  }

  async notifyBookingCancelled(params: {
    recipientUserId: Types.ObjectId;
    recipientRole: "CREATOR" | "LANDLORD";
    cancelledByRole: "CREATOR" | "LANDLORD";
    bookingId: Types.ObjectId;
    spaceTitle: string;
    startDate: Date;
    endDate: Date;
    wasRefunded: boolean;
    reason?: string;
  }): Promise<void> {
    const startStr = params.startDate.toISOString().slice(0, 10);
    const endStr = params.endDate.toISOString().slice(0, 10);
    const actorLabel = params.cancelledByRole === "CREATOR" ? "dal Creatore" : "dal Proprietario";
    const refundNote = params.wasRefunded ? " Il pagamento è stato contrassegnato come rimborsato." : "";
    const reasonNote = params.reason ? ` Motivazione: ${params.reason}` : "";
    const actionUrl = params.recipientRole === "LANDLORD" ? "/landlord/dashboard" : "/creator/dashboard";

    await NotificationModel.create({
      recipientUserId: params.recipientUserId,
      type: "BOOKING_CANCELLED",
      title: "Prenotazione annullata",
      message: `La prenotazione per "${params.spaceTitle}" (${startStr} – ${endStr}) è stata annullata ${actorLabel}.${refundNote}${reasonNote}`.slice(0, 1000),
      relatedEntityType: "BOOKING",
      relatedEntityId: params.bookingId,
      actionUrl,
      isRead: false
    });
  }

  async notifyLandlordPopupPublished(params: {
    landlordId: Types.ObjectId;
    eventId: Types.ObjectId;
    popupTitle: string;
    spaceTitle: string;
  }): Promise<void> {
    await NotificationModel.create({
      recipientUserId: params.landlordId,
      type: "POPUP_PUBLISHED",
      title: "Pop-Up Store pubblicato nel tuo locale",
      message: `Il Pop-Up Store "${params.popupTitle}" è ora pubblico per il locale "${params.spaceTitle}".`,
      relatedEntityType: "EVENT",
      relatedEntityId: params.eventId,
      actionUrl: `/events/${params.eventId.toString()}`,
      isRead: false
    });
  }

  async notifyReviewSubmitted(params: {
    targetUserId: Types.ObjectId;
    authorUserId: Types.ObjectId;
    reviewId: Types.ObjectId;
    spaceId: Types.ObjectId;
    spaceTitle: string;
    isPublishedBoth: boolean;
  }): Promise<void> {
    if (params.isPublishedBoth) {
      await NotificationModel.insertMany([
        {
          recipientUserId: params.targetUserId,
          type: "REVIEW_RECEIVED" as NotificationType,
          title: "Recensioni pubblicate",
          message: `Entrambe le recensioni per "${params.spaceTitle}" sono state inviate e sono ora visibili pubblicamente.`,
          relatedEntityType: "REVIEW" as NotificationRelatedEntityType,
          relatedEntityId: params.reviewId,
          actionUrl: `/spaces/${params.spaceId.toString()}`,
          isRead: false
        },
        {
          recipientUserId: params.authorUserId,
          type: "REVIEW_RECEIVED" as NotificationType,
          title: "Recensioni pubblicate",
          message: `Entrambe le recensioni per "${params.spaceTitle}" sono ora visibili pubblicamente.`,
          relatedEntityType: "REVIEW" as NotificationRelatedEntityType,
          relatedEntityId: params.reviewId,
          actionUrl: `/spaces/${params.spaceId.toString()}`,
          isRead: false
        }
      ]);
      return;
    }

    await NotificationModel.create({
      recipientUserId: params.targetUserId,
      type: "REVIEW_RECEIVED",
      title: "Nuova recensione in attesa",
      message: `La controparte ha lasciato una recensione per "${params.spaceTitle}". Lascia anche la tua per sbloccarne subito la pubblicazione.`,
      relatedEntityType: "REVIEW",
      relatedEntityId: params.reviewId,
      actionUrl: `/spaces/${params.spaceId.toString()}`,
      isRead: false
    });
  }

  async notifyReviewReply(params: {
    creatorId: Types.ObjectId;
    reviewId: Types.ObjectId;
    spaceId: Types.ObjectId;
    spaceTitle: string;
  }): Promise<void> {
    await NotificationModel.create({
      recipientUserId: params.creatorId,
      type: "REVIEW_REPLY",
      title: "Risposta alla tua recensione",
      message: `Il Proprietario di "${params.spaceTitle}" ha risposto pubblicamente alla tua recensione.`,
      relatedEntityType: "REVIEW",
      relatedEntityId: params.reviewId,
      actionUrl: `/spaces/${params.spaceId.toString()}`,
      isRead: false
    });
  }

  async listUserNotifications(userId: string): Promise<UserNotificationsResponseDto> {
    if (!Types.ObjectId.isValid(userId)) {
      return { data: [], unreadCount: 0 };
    }

    const recipientObjectId = new Types.ObjectId(userId);
    const [notifications, unreadCount] = await Promise.all([
      NotificationModel.find({ recipientUserId: recipientObjectId })
        .sort({ createdAt: -1, _id: -1 })
        .limit(100)
        .exec(),
      NotificationModel.countDocuments({
        recipientUserId: recipientObjectId,
        isRead: false
      }).exec()
    ]);

    return {
      data: notifications.map(mapNotificationDto),
      unreadCount
    };
  }

  async markNotificationAsRead(
    notificationId: string,
    userId: string
  ): Promise<NotificationDto> {
    if (!Types.ObjectId.isValid(notificationId)) {
      throw ApiError.badRequest("id notifica non valido", [
        { field: "id", message: "id deve essere un ObjectId MongoDB valido" }
      ]);
    }

    const notification = await NotificationModel.findById(notificationId).exec();
    if (!notification) {
      throw new ApiError(404, ErrorCode.NOT_FOUND, "Notifica non trovata");
    }

    if (notification.recipientUserId.toString() !== userId) {
      throw ApiError.forbidden("Non sei autorizzato a modificare questa notifica");
    }

    if (!notification.isRead) {
      notification.isRead = true;
      notification.readAt = new Date();
      await notification.save();
    }

    return mapNotificationDto(notification);
  }

  async markAllNotificationsAsRead(userId: string): Promise<{ updatedCount: number; unreadCount: number }> {
    if (!Types.ObjectId.isValid(userId)) {
      return { updatedCount: 0, unreadCount: 0 };
    }

    const result = await NotificationModel.updateMany(
      {
        recipientUserId: new Types.ObjectId(userId),
        isRead: false
      },
      {
        $set: {
          isRead: true,
          readAt: new Date()
        }
      }
    ).exec();

    return {
      updatedCount: result.modifiedCount ?? 0,
      unreadCount: 0
    };
  }
}
