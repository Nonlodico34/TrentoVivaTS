import mongoose, { Document, Schema, Types } from "mongoose";
import { IGeoPoint } from "./Space.model";

export interface IEvent extends Document {
  _id: Types.ObjectId;
  bookingId: Types.ObjectId;
  spaceId: Types.ObjectId;
  creatorId: Types.ObjectId;
  title: string;
  description: string;
  category: string;
  openingHours: string;
  coverImageUrl?: string;
  address: string;
  district: string;
  location: IGeoPoint;
  startDate: Date;
  endDate: Date;
  isPublished: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const eventSchema = new Schema<IEvent>(
  {
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: "Booking",
      required: true
    },
    spaceId: {
      type: Schema.Types.ObjectId,
      ref: "Space",
      required: true
    },
    creatorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true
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
    }
  },
  {
    timestamps: true
  }
);

export const EventModel = mongoose.model<IEvent>("Event", eventSchema);
