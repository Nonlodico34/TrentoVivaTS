import mongoose, { Document, Schema, Types } from "mongoose";

export type NotificationType =
  | "SPACE_SUBMITTED"
  | "SPACE_APPROVED"
  | "SPACE_REJECTED"
  | "BOOKING_CREATED"
  | "BOOKING_CONTRACT_SIGNED"
  | "BOOKING_CONFIRMED"
  | "BOOKING_CANCELLED"
  | "POPUP_PUBLISHED"
  | "REVIEW_RECEIVED"
  | "REVIEW_REPLY"
  | "SYSTEM";

export type NotificationRelatedEntityType = "SPACE" | "BOOKING" | "USER" | "EVENT" | "REVIEW";

export interface INotification extends Document {
  _id: Types.ObjectId;
  recipientUserId: Types.ObjectId;
  type: NotificationType;
  title: string;
  message: string;
  relatedEntityType?: NotificationRelatedEntityType;
  relatedEntityId?: Types.ObjectId;
  actionUrl?: string;
  isRead: boolean;
  readAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    recipientUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    type: {
      type: String,
      enum: ["SPACE_SUBMITTED", "SPACE_APPROVED", "SPACE_REJECTED", "BOOKING_CREATED", "BOOKING_CONTRACT_SIGNED", "BOOKING_CONFIRMED", "BOOKING_CANCELLED", "POPUP_PUBLISHED", "REVIEW_RECEIVED", "REVIEW_REPLY", "SYSTEM"],
      required: true,
      default: "SYSTEM"
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 160
    },
    message: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000
    },
    relatedEntityType: {
      type: String,
      enum: ["SPACE", "BOOKING", "USER", "EVENT", "REVIEW"]
    },
    relatedEntityId: {
      type: Schema.Types.ObjectId
    },
    actionUrl: {
      type: String,
      trim: true,
      maxlength: 300
    },
    isRead: {
      type: Boolean,
      required: true,
      default: false
    },
    readAt: {
      type: Date
    }
  },
  {
    timestamps: true
  }
);

notificationSchema.index({ recipientUserId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ recipientUserId: 1, createdAt: -1 });

export const NotificationModel = mongoose.model<INotification>(
  "Notification",
  notificationSchema
);
