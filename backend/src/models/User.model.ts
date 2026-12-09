import mongoose, { Document, Schema, Types } from "mongoose";
import { ALL_USER_ROLES, UserRole } from "../constants/roles";

export interface IUser extends Document {
  _id: Types.ObjectId;
  email: string;
  passwordHash?: string;
  googleId?: string;
  fullName: string;
  role: UserRole;
  phone?: string;
  avatarUrl?: string;
  bio?: string;
  organizationName?: string;
  vatOrTaxCode?: string;
  preferredCategories: string[];
  favoriteEventIds: Types.ObjectId[];
  isAnonymized: boolean;
  anonymizedAt?: Date;
  passwordResetTokenHash?: string;
  passwordResetExpiresAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true
    },
    passwordHash: {
      type: String,
      select: false
    },
    googleId: {
      type: String,
      sparse: true
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 120
    },
    role: {
      type: String,
      enum: ALL_USER_ROLES,
      required: true,
      default: UserRole.CITIZEN
    },
    phone: {
      type: String,
      trim: true
    },
    avatarUrl: {
      type: String,
      trim: true
    },
    bio: {
      type: String,
      maxlength: 500
    },
    organizationName: {
      type: String,
      trim: true,
      maxlength: 150
    },
    vatOrTaxCode: {
      type: String,
      trim: true,
      uppercase: true
    },
    preferredCategories: {
      type: [String],
      default: []
    },
    favoriteEventIds: {
      type: [{ type: Schema.Types.ObjectId, ref: "Event" }],
      default: []
    },
    isAnonymized: {
      type: Boolean,
      default: false
    },
    anonymizedAt: {
      type: Date
    },
    passwordResetTokenHash: {
      type: String,
      select: false
    },
    passwordResetExpiresAt: {
      type: Date,
      select: false
    }
  },
  {
    timestamps: true
  }
);

userSchema.index({ email: 1 }, { unique: true });
userSchema.index({ role: 1 });

export const UserModel = mongoose.model<IUser>("User", userSchema);

