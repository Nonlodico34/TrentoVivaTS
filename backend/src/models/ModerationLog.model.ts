import mongoose, { Document, Schema, Types } from "mongoose";

export type ModerationActionType =
  | "DELETE_REVIEW" | "RESTORE_REVIEW"
  | "SUSPEND_SPACE"
  | "RESTORE_SPACE"
  | "HIDE_EVENT"
  | "PUBLISH_EVENT"
  | "DELETE_EVENT";

export type ModerationTargetType = "REVIEW" | "SPACE" | "EVENT";

export interface IModerationLog extends Document {
  _id: Types.ObjectId;
  adminId: Types.ObjectId;
  action: ModerationActionType;
  targetType: ModerationTargetType;
  targetId: Types.ObjectId;
  targetLabel: string;
  affectedUserIds: Types.ObjectId[];
  reason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const moderationLogSchema = new Schema<IModerationLog>(
  {
    adminId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    action: {
      type: String,
      enum: [
        "DELETE_REVIEW", "RESTORE_REVIEW",
        "SUSPEND_SPACE",
        "RESTORE_SPACE",
        "HIDE_EVENT",
        "PUBLISH_EVENT",
        "DELETE_EVENT"
      ],
      required: true
    },
    targetType: {
      type: String,
      enum: ["REVIEW", "SPACE", "EVENT"],
      required: true
    },
    targetId: {
      type: Schema.Types.ObjectId,
      required: true
    },
    targetLabel: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200
    },
    affectedUserIds: {
      type: [{ type: Schema.Types.ObjectId, ref: "User" }],
      default: []
    },
    reason: {
      type: String,
      trim: true,
      maxlength: 500
    }
  },
  {
    timestamps: true
  }
);

moderationLogSchema.index({ createdAt: -1 });
moderationLogSchema.index({ targetType: 1, targetId: 1 });

export const ModerationLogModel = mongoose.model<IModerationLog>(
  "ModerationLog",
  moderationLogSchema
);