import { FiscalArchiveModel } from "../models";
import { SpaceModel } from "../models";
import { Types } from "mongoose";
import { hasRestrictedRole, RESTRICTED_ROLES, UserRole } from "../constants/roles";
import { BookingStatus } from "../constants/statuses";
import { ApiError } from "../errors/ApiError";
import { ErrorCode } from "../errors/errorCodes";
import { BookingModel } from "../models/Booking.model";
import { ReviewModel } from "../models/Review.model";
import { IUser, UserModel } from "../models/User.model";
import { EventRepository } from "../repositories/event.repository";
import {
  Dac7ComplianceStatus,
  evaluateDac7Compliance,
  normalizeFiscalIdentifier,
  normalizeVatNumber
} from "../utils/fiscalValidators";
import { UpdateMyProfileBodyInput } from "../validators/user.validator";
import { AuthenticatedUserSummary } from "./auth.service";
import { EventSummaryDto, mapEventRecordToSummaryDto } from "./event.service";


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

export interface UserSummaryWithFavorites extends AuthenticatedUserSummary {
  vatNumber?: string;
  fiscalAddress?: string;
  fiscalCountry?: string;
  iban?: string;
  dac7Compliance: Dac7ComplianceStatus;
  favoriteEventIds: string[];
}

export class UserService {
  constructor(private readonly eventRepository: EventRepository = new EventRepository()) {}

  private toUserSummary(user: IUser): UserSummaryWithFavorites {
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
      vatNumber: user.vatNumber,
      fiscalAddress: user.fiscalAddress,
      fiscalCountry: user.fiscalCountry,
      iban: user.iban,
      dac7Compliance: evaluateDac7Compliance({
        vatOrTaxCode: user.vatOrTaxCode,
        vatNumber: user.vatNumber,
        fiscalAddress: user.fiscalAddress,
        fiscalCountry: user.fiscalCountry,
        iban: user.iban
      }),
      preferredCategories: user.preferredCategories ?? [],
      favoriteEventIds: (user.favoriteEventIds ?? []).map((id) => id.toString()),
      createdAt: user.createdAt.toISOString()
    };
  }

  async getMyProfile(userId: string): Promise<UserSummaryWithFavorites> {
    const user = await UserModel.findById(userId).select("+iban").exec();
    if (!user || user.isAnonymized) {
      throw ApiError.unauthorized("Account non trovato o disattivato");
    }
    return this.toUserSummary(user);
  }

  async updateMyProfile(
    userId: string,
    input: UpdateMyProfileBodyInput
  ): Promise<UserSummaryWithFavorites> {
    const user = await UserModel.findById(userId).select("+iban").exec();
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
      const isInstitutional = hasRestrictedRole(currentRoles);
      for (const candidate of input.addRoles) {
        if (RESTRICTED_ROLES.has(candidate)) {
          throw ApiError.forbidden(
            `Il ruolo ${candidate} è istituzionale e non può essere autoassegnato`
          );
        }
        if (isInstitutional) {
          throw ApiError.forbidden(
            "Gli account istituzionali (ADMIN / PUBLIC_ENTITY) non possono attivare i ruoli Creatore o Proprietario"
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
    if (input.avatarUrl !== undefined) {
      user.avatarUrl =
        input.avatarUrl === null || input.avatarUrl === "" ? undefined : input.avatarUrl;
    }
    if (input.bio !== undefined) user.bio = input.bio;
    if (input.organizationName !== undefined) user.organizationName = input.organizationName;
    if (input.vatOrTaxCode !== undefined) user.vatOrTaxCode = input.vatOrTaxCode.toUpperCase();
    if (input.vatNumber !== undefined) {
      user.vatNumber =
        input.vatNumber === null || input.vatNumber === ""
          ? undefined
          : normalizeVatNumber(input.vatNumber);
    }
    if (input.fiscalAddress !== undefined) {
      user.fiscalAddress =
        input.fiscalAddress === null || input.fiscalAddress === ""
          ? undefined
          : input.fiscalAddress.trim();
    }
    if (input.fiscalCountry !== undefined) {
      user.fiscalCountry =
        input.fiscalCountry === null || input.fiscalCountry === ""
          ? undefined
          : normalizeFiscalIdentifier(input.fiscalCountry);
    }
    if (input.iban !== undefined) {
      user.iban =
        input.iban === null || input.iban === ""
          ? undefined
          : normalizeFiscalIdentifier(input.iban);
    }
    if (input.preferredCategories !== undefined) {
      user.preferredCategories = Array.from(new Set(input.preferredCategories.map((c) => c.trim()).filter(Boolean)));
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

  async addFavoriteEvent(userId: string, eventId: string): Promise<{ favoriteEventIds: string[] }> {
    const existingEvent = await this.eventRepository.findPublicEventById(eventId);
    if (!existingEvent) {
      throw new ApiError(404, ErrorCode.EVENT_NOT_FOUND, "Evento o pop-up store non trovato");
    }
    const updated = await UserModel.findOneAndUpdate(
      { _id: new Types.ObjectId(userId), isAnonymized: false },
      { $addToSet: { favoriteEventIds: new Types.ObjectId(eventId) } },
      { new: true }
    ).exec();
    if (!updated) {
      throw ApiError.unauthorized("Account non trovato o disattivato");
    }
    return {
      favoriteEventIds: (updated.favoriteEventIds ?? []).map((id) => id.toString())
    };
  }

  async removeFavoriteEvent(userId: string, eventId: string): Promise<{ favoriteEventIds: string[] }> {
    const updated = await UserModel.findOneAndUpdate(
      { _id: new Types.ObjectId(userId), isAnonymized: false },
      { $pull: { favoriteEventIds: new Types.ObjectId(eventId) } },
      { new: true }
    ).exec();
    if (!updated) {
      throw ApiError.unauthorized("Account non trovato o disattivato");
    }
    return {
      favoriteEventIds: (updated.favoriteEventIds ?? []).map((id) => id.toString())
    };
  }

  async listFavoriteEvents(userId: string): Promise<{ data: EventSummaryDto[]; favoriteEventIds: string[] }> {
    const user = await UserModel.findById(userId).exec();
    if (!user || user.isAnonymized) {
      throw ApiError.unauthorized("Account non trovato o disattivato");
    }
    const ids = (user.favoriteEventIds ?? []).map((id) => id.toString());
    const records = await Promise.all(ids.map((id) => this.eventRepository.findPublicEventById(id)));
    const data: EventSummaryDto[] = [];
    for (const rec of records) {
      if (rec) {
        data.push(mapEventRecordToSummaryDto(rec));
      }
    }
    return {
      data,
      favoriteEventIds: ids
    };
  }

  async deleteMyAccountGdpr(userId: string): Promise<{ message: string }> {
    const user = await UserModel.findById(userId).select("+iban").exec();
    if (!user || user.isAnonymized) {
      throw ApiError.unauthorized("Account non trovato o già anonimizzato");
    }

    const now = new Date();
    const todayStartUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const activeCommitments = await BookingModel.countDocuments({
      $and: [
        { $or: [{ creatorId: user._id }, { landlordId: user._id }] },
        {
          $or: [
            { status: BookingStatus.ACTIVE },
            { status: BookingStatus.CONFIRMED, endDate: { $gte: todayStartUtc } }
          ]
        }
      ]
    }).exec();

    if (activeCommitments > 0) {
      throw ApiError.conflict(
        "Impossibile eliminare l'account mentre sono presenti affitti in corso o prenotazioni confermate future"
      );
    }

    const hasFiscalData = Boolean(
      user.vatOrTaxCode ||
        user.vatNumber ||
        user.fiscalAddress ||
        user.fiscalCountry ||
        user.iban
    );

    if (hasFiscalData) {
      const retentionUntil = new Date(now);
      retentionUntil.setUTCFullYear(retentionUntil.getUTCFullYear() + 10);

      await FiscalArchiveModel.create({
        userId: user._id,
        ...(user.fullName ? { fullName: user.fullName } : {}),
        ...(user.organizationName ? { organizationName: user.organizationName } : {}),
        ...(user.vatOrTaxCode ? { vatOrTaxCode: user.vatOrTaxCode } : {}),
        ...(user.vatNumber ? { vatNumber: user.vatNumber } : {}),
        ...(user.fiscalAddress ? { fiscalAddress: user.fiscalAddress } : {}),
        ...(user.fiscalCountry ? { fiscalCountry: user.fiscalCountry } : {}),
        ...(user.iban ? { iban: user.iban } : {}),
        reason: "GDPR_ACCOUNT_ANONYMIZATION",
        archivedAt: now,
        retentionUntil
      });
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
        vatNumber: 1,
        fiscalAddress: 1,
        fiscalCountry: 1,
        iban: 1,
        passwordResetTokenHash: 1,
        passwordResetExpiresAt: 1
      }
    }).exec();

    await SpaceModel.updateMany(
      { landlordId: user._id, isDeleted: { $ne: true } },
      { $set: { isUnlisted: true, unlistedAt: now } }
    ).exec();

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
