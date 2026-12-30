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
