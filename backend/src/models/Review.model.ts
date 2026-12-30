import mongoose, { Document, Schema, Types } from "mongoose";

export interface ILandlordReply {
  comment: string;
  repliedAt: Date;
}

export interface IReview extends Document {
  _id: Types.ObjectId;
  bookingId: Types.ObjectId;
  spaceId: Types.ObjectId;
  authorId: Types.ObjectId;
  targetUserId: Types.ObjectId;
  direction: "CREATOR_TO_SPACE" | "LANDLORD_TO_CREATOR";
  rating: number;
  comment: string;
  tags: string[];
  publishedAt?: Date;
  landlordReply?: ILandlordReply;
  isHiddenByAdmin: boolean;
  hiddenAt?: Date;
  hiddenReason?: string;
  createdAt: Date;
  updatedAt: Date;
}

const landlordReplySchema = new Schema<ILandlordReply>(
  {
    comment: { type: String, required: true, trim: true, maxlength: 500 },
    repliedAt: { type: Date, required: true, default: () => new Date() }
  },
  { _id: false }
);

const reviewSchema = new Schema<IReview>(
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
    authorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    targetUserId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    direction: {
      type: String,
      enum: ["CREATOR_TO_SPACE", "LANDLORD_TO_CREATOR"],
      required: true
    },
    rating: {
      type: Number,
      required: true,
      min: 1,
      max: 5
    },
    comment: {
      type: String,
      default: "",
      trim: true,
      maxlength: 1000
    },
    tags: {
      type: [String],
      default: []
    },
    publishedAt: {
      type: Date,
      required: false
    },
    landlordReply: {
      type: landlordReplySchema,
      required: false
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

reviewSchema.index({ bookingId: 1, authorId: 1 }, { unique: true });
reviewSchema.index({ spaceId: 1, createdAt: -1 });
reviewSchema.index({ targetUserId: 1, createdAt: -1 });

export const ReviewModel = mongoose.model<IReview>("Review", reviewSchema);
