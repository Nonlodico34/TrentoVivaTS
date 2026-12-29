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
  signedByUserId?: Types.ObjectId;
  signerIp?: string;
  integrityHash?: string;
  createdAt: Date;
  updatedAt: Date;
}

const IMMUTABLE_AFTER_SIGN_FIELDS = [
  "isSigned",
  "signedAt",
  "signedByUserId",
  "signerIp",
  "integrityHash",
  "renderedHtml"
] as const;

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
    signedByUserId: {
      type: Schema.Types.ObjectId,
      ref: "User"
    },
    signerIp: {
      type: String,
      trim: true
    },
    integrityHash: {
      type: String,
      trim: true,
      lowercase: true,
      match: /^[0-9a-f]{64}$/
    }
  },
  {
    timestamps: true
  }
);

contractSchema.index({ bookingId: 1 }, { unique: true });
contractSchema.index({ contractNumber: 1 }, { unique: true });

contractSchema.post("init", function (doc) {
  doc.$locals.persistedAsSigned = doc.isSigned === true;
});

contractSchema.post("save", function (doc) {
  if (doc.isSigned === true) {
    doc.$locals.persistedAsSigned = true;
  }
});

contractSchema.pre("save", function (next) {
  if (!this.isNew && this.$locals.persistedAsSigned === true) {
    const modified = IMMUTABLE_AFTER_SIGN_FIELDS.filter((field) => this.isModified(field));
    if (modified.length > 0) {
      return next(
        new Error(
          `Impossibile modificare i campi di audit dopo la firma del contratto: ${modified.join(", ")}`
        )
      );
    }
  }
  next();
});

export const ContractModel = mongoose.model<IContract>("Contract", contractSchema);