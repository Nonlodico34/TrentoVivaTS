import mongoose, { Document, Schema, Types } from "mongoose";
import { SpaceStatus } from "../constants/statuses";

export type SpaceMediaKind = "PHOTO" | "FLOORPLAN" | "TECHNICAL_DOC";

export interface ISpaceMedia {
  _id?: Types.ObjectId;
  url: string;
  mimeType: string;
  sizeBytes: number;
  kind: SpaceMediaKind;
  originalName?: string;
  caption?: string;
}

export interface IUnavailablePeriod {
  _id?: Types.ObjectId;
  startDate: Date;
  endDate: Date;
  reason?: string;
}

export interface IGeoPoint {
  type: "Point";
  coordinates: [number, number]; // [longitude, latitude]
}

export interface ISpaceContractDetails {
  cadastralData?: string;
  intendedUse?: string;
  setupHours?: string;
  openingHours?: string;
  handoverHours?: string;
  securityDepositEur: number;
  rcInsuranceRequired: boolean;
  rcInsuranceMinCoverageEur?: number;
  utilitiesIncluded: boolean;
  cancellationPenaltyPolicy?: string;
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
  contractDetails: ISpaceContractDetails;
  media: ISpaceMedia[];
  status: SpaceStatus;
  rejectionReason?: string;
  validatedBy?: Types.ObjectId;
  validatedAt?: Date;
  unavailablePeriods: IUnavailablePeriod[];
  averageRating: number;
  reviewsCount: number;
  isDeleted: boolean;
  deletedAt?: Date;
  isUnlisted: boolean;
  unlistedAt?: Date;
  isHiddenByAdmin: boolean;
  hiddenAt?: Date;
  hiddenReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const spaceMediaSchema = new Schema<ISpaceMedia>(
  {
    url: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true, trim: true },
    sizeBytes: { type: Number, required: true, min: 1 },
    kind: {
      type: String,
      enum: ["PHOTO", "FLOORPLAN", "TECHNICAL_DOC"],
      required: true,
      default: "PHOTO"
    },
    originalName: { type: String, trim: true, maxlength: 200 },
    caption: { type: String, trim: true, maxlength: 140 }
  },
  { _id: true }
);

const spaceContractDetailsSchema = new Schema<ISpaceContractDetails>(
  {
    cadastralData: { type: String, trim: true, maxlength: 200 },
    intendedUse: { type: String, trim: true, maxlength: 150 },
    setupHours: { type: String, trim: true, maxlength: 120 },
    openingHours: { type: String, trim: true, maxlength: 120 },
    handoverHours: { type: String, trim: true, maxlength: 120 },
    securityDepositEur: { type: Number, required: true, default: 0, min: 0, max: 100000 },
    rcInsuranceRequired: { type: Boolean, required: true, default: false },
    rcInsuranceMinCoverageEur: { type: Number, min: 0, max: 10000000 },
    utilitiesIncluded: { type: Boolean, required: true, default: true },
    cancellationPenaltyPolicy: { type: String, trim: true, maxlength: 500 }
  },
  { _id: false }
);

const unavailablePeriodSchema = new Schema<IUnavailablePeriod>(
  {
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    reason: { type: String, trim: true, maxlength: 200 }
  },
  { _id: true }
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
    contractDetails: {
      type: spaceContractDetailsSchema,
      required: true,
      default: () => ({
        securityDepositEur: 0,
        rcInsuranceRequired: false,
        utilitiesIncluded: true
      })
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
    },
    isDeleted: {
      type: Boolean,
      default: false
    },
    deletedAt: {
      type: Date
    },
    isUnlisted: {
      type: Boolean,
      default: false
    },
    unlistedAt: {
      type: Date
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

spaceSchema.path("media").validate(function (mediaList: ISpaceMedia[]) {
  if (!Array.isArray(mediaList)) return true;
  const photos = mediaList.filter((m) => m.kind === "PHOTO");
  const floorplans = mediaList.filter((m) => m.kind === "FLOORPLAN");
  const techDocs = mediaList.filter((m) => m.kind === "TECHNICAL_DOC");
  if (photos.length > 5 || floorplans.length > 5 || techDocs.length > 5) return false;
  return mediaList.every((m) => m.sizeBytes <= 2 * 1024 * 1024);
}, "Massimo 5 foto/planimetrie/documenti consentiti e dimensione massima 2MB per singolo file (AC-US02-02)");

spaceSchema.index({ location: "2dsphere" });
spaceSchema.index({ status: 1, isDeleted: 1, category: 1, dailyRateEur: 1 });
spaceSchema.index({ landlordId: 1, isDeleted: 1, status: 1 });

export const SpaceModel = mongoose.model<ISpace>("Space", spaceSchema);
