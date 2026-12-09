import mongoose, { Document, Schema, Types } from "mongoose";

export interface IContract extends Document {
  _id: Types.ObjectId;
  bookingId: Types.ObjectId;
  contractNumber: string;
  renderedHtml: string;
  otpCodeHash?: string;
  otpExpiresAt?: Date;
  otpAttempts: number;
  isSigned: boolean;
  signedAt?: Date;
  signerIp?: string;
  createdAt: Date;
  updatedAt: Date;
}

const contractSchema = new Schema<IContract>(
  {
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: "Booking",
      required: true
    },
    contractNumber: {
      type: String,
      required: true,
      trim: true
    },
    renderedHtml: {
      type: String,
      required: true
    },
    otpCodeHash: {
      type: String,
      select: false
    },
    otpExpiresAt: {
      type: Date
    },
    otpAttempts: {
      type: Number,
      default: 0,
      min: 0
    },
    isSigned: {
      type: Boolean,
      default: false
    },
    signedAt: {
      type: Date
    },
    signerIp: {
      type: String,
      trim: true
    }
  },
  {
    timestamps: true
  }
);

contractSchema.index({ bookingId: 1 }, { unique: true });
contractSchema.index({ contractNumber: 1 }, { unique: true });

export const ContractModel = mongoose.model<IContract>("Contract", contractSchema);

