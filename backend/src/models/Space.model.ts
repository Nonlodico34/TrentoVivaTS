import mongoose, { Document, Schema, Types } from "mongoose";
import { SpaceStatus } from "../constants/statuses";

export interface ISpaceMedia {
  url: string;
  mimeType: string;
  sizeBytes: number;
  kind: "PHOTO" | "FLOORPLAN";
  caption?: string;
}

export interface IUnavailablePeriod {
  startDate: Date;
  endDate: Date;
  reason?: string;
}

export interface IGeoPoint {
  type: "Point";
  coordinates: [number, number]; // [longitude, latitude]
}

export interface ISpace extends Document {
  _id: Types.ObjectId;
  landlordId: Types.ObjectId;
  title: string;
  description: string;
  category: string;
  address: string;
  district: string;
  location: IGeoPoint;
  areaSqm: number;
  dailyRateEur: number;
  amenities: string[];
  media: ISpaceMedia[];
  status: SpaceStatus;
  rejectionReason?: string;
  validatedBy?: Types.ObjectId;
  validatedAt?: Date;
  unavailablePeriods: IUnavailablePeriod[];
  averageRating: number;
  reviewsCount: number;
  createdAt: Date;
  updatedAt: Date;
}

const spaceMediaSchema = new Schema<ISpaceMedia>(
  {
    url: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true, trim: true },
    sizeBytes: { type: Number, required: true, min: 1 },
    kind: { type: String, enum: ["PHOTO", "FLOORPLAN"], required: true, default: "PHOTO" },
    caption: { type: String, trim: true, maxlength: 140 }
  },
  { _id: false }
);

const unavailablePeriodSchema = new Schema<IUnavailablePeriod>(
  {
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    reason: { type: String, trim: true, maxlength: 200 }
  },
  { _id: false }
);

const spaceSchema = new Schema<ISpace>(
  {
    landlordId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 4,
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
    address: {
      type: String,
      required: true,
      trim: true
    },
    district: {
      type: String,
      required: true,
      trim: true,
      default: "Centro Storico"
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
    areaSqm: {
      type: Number,
      required: true,
      min: 5
    },
    dailyRateEur: {
      type: Number,
      required: true,
      min: 1
    },
    amenities: {
      type: [String],
      default: []
    },
    media: {
      type: [spaceMediaSchema],
      default: []
    },
    status: {
      type: String,
      enum: Object.values(SpaceStatus),
      required: true,
      default: SpaceStatus.PENDING_VALIDATION
    },
    rejectionReason: {
      type: String,
      trim: true,
      maxlength: 500
    },
    validatedBy: {
      type: Schema.Types.ObjectId,
      ref: "User"
    },
    validatedAt: {
      type: Date
    },
    unavailablePeriods: {
      type: [unavailablePeriodSchema],
      default: []
    },
    averageRating: {
      type: Number,
      default: 0,
      min: 0,
      max: 5
    },
    reviewsCount: {
      type: Number,
      default: 0,
      min: 0
    }
  },
  {
    timestamps: true
  }
);

spaceSchema.path("media").validate(function (mediaList: ISpaceMedia[]) {
  if (!Array.isArray(mediaList)) return true;
  const photos = mediaList.filter((m) => m.kind === "PHOTO");
  if (photos.length > 5) return false;
  return mediaList.every((m) => m.sizeBytes <= 2 * 1024 * 1024);
}, "Massimo 5 foto consentite e dimensione massima 2MB per singolo file (AC-US02-02)");

spaceSchema.index({ location: "2dsphere" });
spaceSchema.index({ status: 1, category: 1, dailyRateEur: 1 });
spaceSchema.index({ landlordId: 1, status: 1 });

export const SpaceModel = mongoose.model<ISpace>("Space", spaceSchema);

