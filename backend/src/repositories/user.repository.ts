import { Types } from "mongoose";
import { UserRole } from "../constants/roles";
import { IUser, UserModel } from "../models/User.model";

export interface CreateUserInput {
  email: string;
  passwordHash?: string;
  googleId?: string;
  fullName: string;
  role: UserRole;
  roles: UserRole[];
  phone?: string;
  organizationName?: string;
  vatOrTaxCode?: string;
  preferredCategories?: string[];
}

export class UserRepository {
  async findByEmail(email: string, includeSecrets = false): Promise<IUser | null> {
    const normalized = email.trim().toLowerCase();
    const query = UserModel.findOne({ email: normalized });
    if (includeSecrets) {
      query.select("+passwordHash +passwordResetTokenHash +passwordResetExpiresAt");
    }
    return query.exec();
  }

  async findById(id: string | Types.ObjectId): Promise<IUser | null> {
    if (!Types.ObjectId.isValid(id)) {
      return null;
    }
    return UserModel.findById(id).exec();
  }

  async createUser(input: CreateUserInput): Promise<IUser> {
    const created = await UserModel.create(input);
    return created;
  }

  async setPasswordResetToken(
    userId: Types.ObjectId,
    tokenHash: string,
    expiresAt: Date
  ): Promise<void> {
    await UserModel.findByIdAndUpdate(userId, {
      $set: {
        passwordResetTokenHash: tokenHash,
        passwordResetExpiresAt: expiresAt
      }
    }).exec();
  }

  async findActiveByValidResetTokenHash(tokenHash: string, now: Date): Promise<IUser | null> {
    return UserModel.findOne({
      passwordResetTokenHash: tokenHash,
      passwordResetExpiresAt: { $gt: now },
      isAnonymized: false
    })
      .select("+passwordHash +passwordResetTokenHash +passwordResetExpiresAt")
      .exec();
  }

  async updatePasswordAndClearResetToken(
    userId: Types.ObjectId,
    newPasswordHash: string
  ): Promise<void> {
    await UserModel.findByIdAndUpdate(userId, {
      $set: { passwordHash: newPasswordHash },
      $unset: { passwordResetTokenHash: 1, passwordResetExpiresAt: 1 }
    }).exec();
  }
}