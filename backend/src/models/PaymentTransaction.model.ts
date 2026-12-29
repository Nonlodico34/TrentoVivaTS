import mongoose, { Document, Schema, Types } from "mongoose";
import { PaymentStatus } from "../constants/statuses";

export interface IPaymentTransactionFees {
  baseRentEur: number;
  creatorFeeEur: number;
  landlordFeeEur: number;
  totalChargedToCreatorEur: number;
  netPayoutToLandlordEur: number;
  platformRevenueEur: number;
}

export interface IPaymentTransaction extends Document {
  _id: Types.ObjectId;
  bookingId: Types.ObjectId;
  creatorId: Types.ObjectId;
  landlordId: Types.ObjectId;
  spaceId: Types.ObjectId;
  provider: string;
  idempotencyKey?: string;
  externalSessionId?: string;
  externalPaymentIntentId?: string;
  receiptId?: string;
  status: PaymentStatus;
  failureReason?: string;
  fees: IPaymentTransactionFees;
  processedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const txFeesSchema = new Schema<IPaymentTransactionFees>(
  {
    baseRentEur: { type: Number, required: true, min: 0 },
    creatorFeeEur: { type: Number, required: true, min: 0 },
    landlordFeeEur: { type: Number, required: true, min: 0 },
    totalChargedToCreatorEur: { type: Number, required: true, min: 0 },
    netPayoutToLandlordEur: { type: Number, required: true, min: 0 },
    platformRevenueEur: { type: Number, required: true, min: 0 }
  },
  { _id: false }
);

const paymentTransactionSchema = new Schema<IPaymentTransaction>(
  {
    bookingId: {
      type: Schema.Types.ObjectId,
      ref: "Booking",
      required: true
    },
    creatorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    landlordId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    spaceId: {
      type: Schema.Types.ObjectId,
      ref: "Space",
      required: true
    },
    provider: {
      type: String,
      required: true,
      default: "SIMULATED_PCI_GATEWAY"
    },
    idempotencyKey: {
      type: String,
      trim: true,
      maxlength: 100
    },
    externalSessionId: {
      type: String,
      trim: true,
      maxlength: 255
    },
    externalPaymentIntentId: {
      type: String,
      trim: true,
      maxlength: 255
    },
    receiptId: {
      type: String,
      trim: true
    },
    status: {
      type: String,
      enum: Object.values(PaymentStatus),
      required: true
    },
    failureReason: {
      type: String,
      trim: true,
      maxlength: 500
    },
    fees: {
      type: txFeesSchema,
      required: true
    },
    processedAt: {
      type: Date
    }
  },
  {
    timestamps: true
  }
);

paymentTransactionSchema.index({ bookingId: 1, createdAt: -1 });
paymentTransactionSchema.index({ externalSessionId: 1 });
paymentTransactionSchema.index(
  { bookingId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: {
      idempotencyKey: { $type: "string" },
      status: PaymentStatus.PAID
    }
  }
);
paymentTransactionSchema.index(
  { receiptId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      receiptId: { $type: "string" },
      status: PaymentStatus.PAID
    }
  }
);

export const PaymentTransactionModel = mongoose.model<IPaymentTransaction>(
  "PaymentTransaction",
  paymentTransactionSchema
);
