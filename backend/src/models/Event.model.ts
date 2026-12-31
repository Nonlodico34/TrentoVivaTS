import mongoose, { Document, Schema, Types } from "mongoose";
import { IGeoPoint } from "./Space.model";

export type EventSourceType = "POPUP_BOOKING" | "ADMIN_CUSTOM";

export interface IEvent extends Document {
  _id: Types.ObjectId;
  sourceType: EventSourceType;
  bookingId?: Types.ObjectId;
  spaceId?: Types.ObjectId;
  creatorId?: Types.ObjectId;
  createdByAdminId?: Types.ObjectId;
  organizerName?: string;
  venueName?: string;
  title: string;
  description: string;
  category: string;
  openingHours: string;
  coverImageUrl?: string;
  imageUrls?: string[];
  address: string;
  district: string;
  location: IGeoPoint;
  startDate: Date;
  endDate: Date;
  isPublished: boolean;
  isHiddenByAdmin: boolean;
  hiddenAt?: Date;
  hiddenReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const eventSchema = new Schema<IEvent>(
  {
    sourceType: {
      type: String,
      enum: ["POPUP_BOOKING", "ADMIN_CUSTOM"],
      default: "POPUP_BOOKING",
      required: true
    },
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: "Booking",
      required: function (this: IEvent) {
        return this.sourceType !== "ADMIN_CUSTOM";
      }
    },
    spaceId: {
      type: Schema.Types.ObjectId,
      ref: "Space",
      required: function (this: IEvent) {
        return this.sourceType !== "ADMIN_CUSTOM";
      }
    },
    creatorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: function (this: IEvent) {
        return this.sourceType !== "ADMIN_CUSTOM";
      }
    },
    createdByAdminId: {
      type: Schema.Types.ObjectId,
      ref: "User"
    },
    organizerName: {
      type: String,
      trim: true,
      maxlength: 140
    },
    venueName: {
      type: String,
      trim: true,
      maxlength: 140
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 140
    },
    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 2000
    },
    category: {
      type: String,
      required: true,
      trim: true
    },
    openingHours: {
      type: String,
      required: true,
      trim: true,
      default: "10:00 - 19:00"
    },
    coverImageUrl: {
      type: String,
      trim: true
    },
    imageUrls: {
      type: [String],
      default: [],
      validate: {
        validator: (arr: string[]) => Array.isArray(arr) && arr.length <= 5,
        message: "Massimo 5 immagini consentite per evento"
      }
    },
    address: {
      type: String,
      required: true,
      trim: true
    },
    district: {
      type: String,
      required: true,
      trim: true
    },
    location: {
      type: {
        type: String,
        enum: ["Point"],
        required: true,
        default: "Point"
      },
      coordinates: {
        type: [Number],
        required: true
      }
    },
    startDate: {
      type: Date,
      required: true
    },
    endDate: {
      type: Date,
      required: true
    },
    isPublished: {
      type: Boolean,
      default: true
    },
    isHiddenByAdmin: {
      type: Boolean,
      default: false
    },
    hiddenAt: {
      type: Date
    },
    hiddenReason: {
      type: String,
      trim: true,
      maxlength: 500
    }
  },
  {
    timestamps: true
  }
);

eventSchema.index(
  { bookingId: 1 },
  {
    unique: true,
    partialFilterExpression: { bookingId: { $exists: true, $type: "objectId" } }
  }
);
eventSchema.index({ location: "2dsphere" });
eventSchema.index({ isPublished: 1, startDate: 1, endDate: 1 });
eventSchema.index({ category: 1, isPublished: 1 });
eventSchema.index({ sourceType: 1, startDate: 1 });

export const EventModel = mongoose.model<IEvent>("Event", eventSchema);