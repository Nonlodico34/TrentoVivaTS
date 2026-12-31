import { Schema, model, type Document, type Types } from "mongoose";

export interface IFiscalArchive extends Document {
  userId: Types.ObjectId;
  fullName?: string;
  organizationName?: string;
  vatOrTaxCode?: string;
  vatNumber?: string;
  fiscalAddress?: string;
  fiscalCountry?: string;
  iban?: string;
  reason: "GDPR_ACCOUNT_ANONYMIZATION";
  archivedAt: Date;
  retentionUntil: Date;
  createdAt: Date;
  updatedAt: Date;
}

const fiscalArchiveSchema = new Schema<IFiscalArchive>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    fullName: {
      type: String,
      trim: true
    },
    organizationName: {
      type: String,
      trim: true
    },
    vatOrTaxCode: {
      type: String,
      trim: true,
      uppercase: true
    },
    vatNumber: {
      type: String,
      trim: true,
      uppercase: true
    },
    fiscalAddress: {
      type: String,
      trim: true
    },
    fiscalCountry: {
      type: String,
      trim: true,
      uppercase: true
    },
    iban: {
      type: String,
      trim: true,
      uppercase: true,
      select: false
    },
    reason: {
      type: String,
      enum: ["GDPR_ACCOUNT_ANONYMIZATION"],
      default: "GDPR_ACCOUNT_ANONYMIZATION",
      required: true
    },
    archivedAt: {
      type: Date,
      required: true,
      default: Date.now
    },
    retentionUntil: {
      type: Date,
      required: true,
      index: true
    }
  },
  {
    timestamps: true
  }
);

export const FiscalArchiveModel = model<IFiscalArchive>("FiscalArchive", fiscalArchiveSchema);