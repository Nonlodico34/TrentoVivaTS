import { Types } from "mongoose";
import { UserRole } from "../constants/roles";
import { BookingStatus } from "../constants/statuses";
import { ApiError } from "../errors/ApiError";
import { BookingModel } from "../models/Booking.model";
import { ReviewModel } from "../models/Review.model";
import { IUser, UserModel } from "../models/User.model";
import { UpdateMyProfileBodyInput } from "../validators/user.validator";
import { AuthenticatedUserSummary } from "./auth.service";

const RESTRICTED_ROLES: ReadonlySet<UserRole> = new Set([
  UserRole.ADMIN,
  UserRole.PUBLIC_ENTITY
]);

export interface PublicUserProfile {
  id: string;
  displayName: string;
  role: UserRole;
  roles: UserRole[];
  avatarUrl?: string;
  bio?: string;
  organizationName?: string;
  averageRating: number;
  reviewsCount: number;
  isAnonymized: boolean;
  memberSince: string;
}

export class UserService {
  private toUserSummary(user: IUser): AuthenticatedUserSummary {
    const rawRoles = Array.isArray(user.roles) ? user.roles : [];
    const effectiveRoles = Array.from(new Set<UserRole>([user.role, ...rawRoles]));
    return {
      id: user._id.toString(),
      email: user.email,
      fullName: user.fullName,
      role: user.role,
      roles: effectiveRoles,
      phone: user.phone,
      avatarUrl: user.avatarUrl,
      bio: user.bio,
      organizationName: user.organizationName,
      vatOrTaxCode: user.vatOrTaxCode,
      preferredCategories: user.preferredCategories ?? [],
      createdAt: user.createdAt.toISOString()
    };
  }

  async getMyProfile(userId: string): Promise<AuthenticatedUserSummary> {
    const user = await UserModel.findById(userId).exec();
    if (!user || user.isAnonymized) {
      throw ApiError.unauthorized("Account non trovato o disattivato");
    }
    return this.toUserSummary(user);
  }

  async updateMyProfile(
    userId: string,
    input: UpdateMyProfileBodyInput
  ): Promise<AuthenticatedUserSummary> {
    const user = await UserModel.findById(userId).exec();
    if (!user || user.isAnonymized) {
      throw ApiError.unauthorized("Account non trovato o disattivato");
    }

    const nextPhone = input.phone !== undefined ? input.phone : user.phone;
    const nextOrg =
      input.organizationName !== undefined ? input.organizationName : user.organizationName;
    const nextVat =
      input.vatOrTaxCode !== undefined
        ? input.vatOrTaxCode.toUpperCase()
        : user.vatOrTaxCode;

    const currentRoles = Array.from(
      new Set<UserRole>([user.role, ...(Array.isArray(user.roles) ? user.roles : [])])
    );

    if (Array.isArray(input.addRoles)) {
      for (const candidate of input.addRoles) {
        if (RESTRICTED_ROLES.has(candidate)) {
          throw ApiError.forbidden(
            `Il ruolo ${candidate} è istituzionale e non può essere autoassegnato`
          );
        }
        if (candidate === UserRole.LANDLORD && (!nextPhone || !nextVat)) {
          throw ApiError.badRequest(
            "Per attivare il ruolo Proprietario (LANDLORD) sono obbligatori telefono e Codice Fiscale / Partita IVA"
          );
        }
        if (candidate === UserRole.CREATOR && !nextOrg && !nextVat) {
          throw ApiError.badRequest(
            "Per attivare il ruolo Creatore (CREATOR) sono obbligatori nome attività/organizzazione o Partita IVA / Codice Fiscale"
          );
        }
        if (!currentRoles.includes(candidate)) {
          currentRoles.push(candidate);
        }
      }
    }

    if (input.fullName !== undefined) user.fullName = input.fullName;
    if (input.phone !== undefined) user.phone = input.phone;
    if (input.avatarUrl !== undefined) user.avatarUrl = input.avatarUrl;
    if (input.bio !== undefined) user.bio = input.bio;
    if (input.organizationName !== undefined) user.organizationName = input.organizationName;
    if (input.vatOrTaxCode !== undefined) user.vatOrTaxCode = input.vatOrTaxCode.toUpperCase();
    if (input.preferredCategories !== undefined) {
      user.preferredCategories = input.preferredCategories;
    }

    user.roles = currentRoles;
    if (user.role === UserRole.CITIZEN) {
      const firstOperational = currentRoles.find(
        (r) => r === UserRole.CREATOR || r === UserRole.LANDLORD
      );
      if (firstOperational) {
        user.role = firstOperational;
      }
    }

    await user.save();
    return this.toUserSummary(user);
  }

  async deleteMyAccountGdpr(userId: string): Promise<{ message: string }> {
    const user = await UserModel.findById(userId).exec();
    if (!user || user.isAnonymized) {
      throw ApiError.unauthorized("Account non trovato o già anonimizzato");
    }

    const now = new Date();
    const activeCommitments = await BookingModel.countDocuments({
      $or: [{ creatorId: user._id }, { landlordId: user._id }],
      status: BookingStatus.CONFIRMED,
      endDate: { $gte: now }
    }).exec();

    if (activeCommitments > 0) {
      throw ApiError.conflict(
        "Impossibile eliminare l'account mentre sono presenti prenotazioni confermate attive o future"
      );
    }

    await UserModel.findByIdAndUpdate(user._id, {
      $set: {
        email: `deleted_${user._id.toString()}@anonymized.trentoviva.local`,
        fullName: "Utente Anonimizzato",
        preferredCategories: [],
        favoriteEventIds: [],
        isAnonymized: true,
        anonymizedAt: now
      },
      $unset: {
        passwordHash: 1,
        googleId: 1,
        phone: 1,
        avatarUrl: 1,
        bio: 1,
        organizationName: 1,
        vatOrTaxCode: 1,
        passwordResetTokenHash: 1,
        passwordResetExpiresAt: 1
      }
    }).exec();

    return {
      message: "Account eliminato e dati personali anonimizzati secondo GDPR"
    };
  }

  async getPublicProfile(userId: string): Promise<PublicUserProfile> {
    if (!Types.ObjectId.isValid(userId)) {
      throw ApiError.badRequest("ID utente non valido");
    }

    const user = await UserModel.findById(userId).exec();
    if (!user) {
      throw ApiError.notFound("Profilo utente non trovato");
    }

    const ratingStats = await ReviewModel.aggregate<{
      avgRating: number;
      count: number;
    }>([
      { $match: { targetUserId: user._id } },
      {
        $group: {
          _id: "$targetUserId",
          avgRating: { $avg: "$rating" },
          count: { $sum: 1 }
        }
      }
    ]).exec();

    const reviewsCount = ratingStats[0]?.count ?? 0;
    const averageRating =
      reviewsCount > 0 ? Number(ratingStats[0].avgRating.toFixed(2)) : 0;

    const rawRoles = Array.isArray(user.roles) ? user.roles : [];
    const effectiveRoles = Array.from(new Set<UserRole>([user.role, ...rawRoles]));

    return {
      id: user._id.toString(),
      displayName: user.isAnonymized
        ? "Utente Anonimizzato"
        : user.organizationName || user.fullName,
      role: user.role,
      roles: effectiveRoles,
      ...(user.avatarUrl && !user.isAnonymized ? { avatarUrl: user.avatarUrl } : {}),
      ...(user.bio && !user.isAnonymized ? { bio: user.bio } : {}),
      ...(user.organizationName && !user.isAnonymized
        ? { organizationName: user.organizationName }
        : {}),
      averageRating,
      reviewsCount,
      isAnonymized: user.isAnonymized,
      memberSince: user.createdAt.toISOString()
    };
  }
}