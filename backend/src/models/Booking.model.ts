import mongoose, { Document, Schema, Types } from "mongoose";
import { MAX_BOOKING_DAYS, MIN_BOOKING_DAYS } from "../constants/fees";
import { BookingStatus, PaymentStatus } from "../constants/statuses";

export interface IFeeBreakdown {
  baseRentEur: number;
  creatorFeeEur: number;
  landlordFeeEur: number;
  totalChargedToCreatorEur: number;
  netPayoutToLandlordEur: number;
}

export interface IPaymentRecord {
  status: PaymentStatus;
  receiptId?: string;
  provider: string;
  paidAt?: Date;
}

export interface IBooking extends Document {
  _id: Types.ObjectId;
  spaceId: Types.ObjectId;
  creatorId: Types.ObjectId;
  landlordId: Types.ObjectId;
  startDate: Date;
  endDate: Date;
  durationDays: number;
  fees: IFeeBreakdown;
  payment: IPaymentRecord;
  status: BookingStatus;
  transienceReason?: string;
  cancellationReason?: string;
  cancelledAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const feeBreakdownSchema = new Schema<IFeeBreakdown>(
  {
    baseRentEur: { type: Number, required: true, min: 0 },
    creatorFeeEur: { type: Number, required: true, min: 0 },
    landlordFeeEur: { type: Number, required: true, min: 0 },
    totalChargedToCreatorEur: { type: Number, required: true, min: 0 },
    netPayoutToLandlordEur: { type: Number, required: true, min: 0 }
  },
  { _id: false }
);

const paymentRecordSchema = new Schema<IPaymentRecord>(
  {
    status: {
      type: String,
      enum: Object.values(PaymentStatus),
      required: true,
      default: PaymentStatus.PENDING
    },
    receiptId: { type: String, trim: true },
    provider: { type: String, required: true, default: "SIMULATED_PCI_GATEWAY" },
    paidAt: { type: Date }
  },
  { _id: false }
);

const bookingSchema = new Schema<IBooking>(
  {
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
    landlordId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true
    },
    startDate: {
      type: Date,
      required: true
    },
    endDate: {
      type: Date,
      required: true
    },
    durationDays: {
      type: Number,
      required: true,
      min: MIN_BOOKING_DAYS,
      max: MAX_BOOKING_DAYS
    },
    fees: {
      type: feeBreakdownSchema,
      required: true
    },
    payment: {
      type: paymentRecordSchema,
      required: true,
      default: () => ({ status: PaymentStatus.PENDING, provider: "SIMULATED_PCI_GATEWAY" })
    },
    status: {
      type: String,
      enum: Object.values(BookingStatus),
      required: true,
      default: BookingStatus.PENDING_PAYMENT
    },
    transienceReason: {
      type: String,
      trim: true,
      maxlength: 500
    },
    cancellationReason: {
      type: String,
      trim: true,
      maxlength: 500
    },
    cancelledAt: {
      type: Date
    }
  },
  {
    timestamps: true
  }
);

bookingSchema.pre("validate", function (next) {
  if (this.startDate && this.endDate && this.endDate < this.startDate) {
    return next(new Error("La data di fine prenotazione deve essere successiva o uguale alla data di inizio"));
  }
  return next();
});

bookingSchema.index({ spaceId: 1, status: 1, startDate: 1, endDate: 1 });
bookingSchema.index({ creatorId: 1, createdAt: -1 });
bookingSchema.index({ landlordId: 1, createdAt: -1 });
bookingSchema.index({ creatorId: 1, landlordId: 1, status: 1, startDate: 1, endDate: 1 });

export const BookingModel = mongoose.model<IBooking>("Booking", bookingSchema);

