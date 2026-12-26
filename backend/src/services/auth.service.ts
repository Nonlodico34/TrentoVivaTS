import { env } from "../config/env";
import { UserRole } from "../constants/roles";
import { ApiError } from "../errors/ApiError";
import { IUser } from "../models/User.model";
import { UserRepository } from "../repositories/user.repository";
import {
  generateOneTimeResetToken,
  hashPassword,
  hashResetToken,
  signJwtToken,
  verifyJwtToken,
  verifyPassword
} from "../utils/cryptoAuth";
import {
  defaultVerifyGoogleIdToken,
  GoogleTokenVerifierFn
} from "../utils/googleTokenVerifier";
import {
  ForgotPasswordBodyInput,
  GoogleAuthBodyInput,
  LoginBodyInput,
  RefreshBodyInput,
  RegisterBodyInput,
  ResetPasswordBodyInput
} from "../validators/auth.validator";

const RESTRICTED_ROLES: ReadonlySet<UserRole> = new Set([
  UserRole.ADMIN,
  UserRole.PUBLIC_ENTITY
]);

export interface AuthenticatedUserSummary {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  roles: UserRole[];
  phone?: string;
  avatarUrl?: string;
  bio?: string;
  organizationName?: string;
  vatOrTaxCode?: string;
  preferredCategories: string[];
  createdAt: string;
}

export interface AuthSessionResponse {
  user: AuthenticatedUserSummary;
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
  isNewUser?: boolean;
}

export interface ForgotPasswordResponse {
  message: string;
  resetTokenPreview?: string;
}

export class AuthService {
  constructor(
    private readonly userRepository: UserRepository = new UserRepository(),
    private readonly verifyGoogleToken: GoogleTokenVerifierFn = defaultVerifyGoogleIdToken
  ) {}

  private resolveRegistrationRoles(input: {
    role?: UserRole;
    roles?: UserRole[];
  }): {
    primaryRole: UserRole;
    roles: UserRole[];
  } {
    const requestedRoles: UserRole[] = [];
    if (input.role) {
      requestedRoles.push(input.role);
    }
    if (Array.isArray(input.roles)) {
      requestedRoles.push(...input.roles);
    }

    for (const candidate of requestedRoles) {
      if (RESTRICTED_ROLES.has(candidate)) {
        throw ApiError.forbidden(
          `Il ruolo ${candidate} è istituzionale e non può essere autoassegnato`
        );
      }
    }

    const operationalRoles = Array.from(
      new Set<UserRole>(requestedRoles.filter((r) => r !== UserRole.CITIZEN))
    );

    const primaryRole: UserRole =
      operationalRoles.length > 0 ? operationalRoles[0] : UserRole.CITIZEN;

    const roles = Array.from(new Set<UserRole>([UserRole.CITIZEN, ...operationalRoles]));

    return { primaryRole, roles };
  }

  private toUserSummary(user: IUser): AuthenticatedUserSummary {
    const effectiveRoles =
      Array.isArray(user.roles) && user.roles.length > 0 ? user.roles : [user.role];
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

  private buildSession(user: IUser): AuthSessionResponse {
    const summary = this.toUserSummary(user);
    const accessToken = signJwtToken(
      {
        sub: summary.id,
        email: summary.email,
        role: summary.role,
        roles: summary.roles,
        tokenType: "access"
      },
      env.jwtExpiresIn
    );
    const refreshToken = signJwtToken(
      {
        sub: summary.id,
        email: summary.email,
        role: summary.role,
        roles: summary.roles,
        tokenType: "refresh"
      },
      "7d"
    );

    return {
      user: summary,
      accessToken,
      refreshToken,
      expiresIn: env.jwtExpiresIn
    };
  }

  async register(input: RegisterBodyInput): Promise<AuthSessionResponse> {
    const { primaryRole, roles } = this.resolveRegistrationRoles(input);
    const normalizedEmail = input.email.trim().toLowerCase();

    const existing = await this.userRepository.findByEmail(normalizedEmail, false);
    if (existing) {
      throw ApiError.conflict("Indirizzo email già registrato nel sistema");
    }

    const passwordHash = await hashPassword(input.password);
    const created = await this.userRepository.createUser({
      email: normalizedEmail,
      passwordHash,
      fullName: input.fullName.trim(),
      role: primaryRole,
      roles,
      phone: input.phone?.trim(),
      organizationName: input.organizationName?.trim(),
      vatOrTaxCode: input.vatOrTaxCode?.trim().toUpperCase(),
      preferredCategories: input.preferredCategories ?? []
    });

    return { ...this.buildSession(created), isNewUser: true };
  }

  async login(input: LoginBodyInput): Promise<AuthSessionResponse> {
    const user = await this.userRepository.findByEmail(input.email, true);
    if (!user || user.isAnonymized || !user.passwordHash) {
      throw ApiError.unauthorized("Credenziali non valide");
    }

    const isMatch = await verifyPassword(input.password, user.passwordHash);
    if (!isMatch) {
      throw ApiError.unauthorized("Credenziali non valide");
    }

    return this.buildSession(user);
  }

  async loginWithGoogle(input: GoogleAuthBodyInput): Promise<AuthSessionResponse> {
    const { primaryRole, roles } = this.resolveRegistrationRoles(input);
    const googleProfile = await this.verifyGoogleToken(input.idToken);

    let user = await this.userRepository.findByGoogleId(googleProfile.googleSub);
    if (!user) {
      user = await this.userRepository.findByEmail(googleProfile.email, false);
    }

    if (user) {
      if (user.isAnonymized) {
        throw ApiError.unauthorized("Account non più attivo");
      }
      if (!user.googleId) {
        const linked = await this.userRepository.linkGoogleIdentity(
          user._id,
          googleProfile.googleSub,
          user.avatarUrl ?? googleProfile.avatarUrl
        );
        if (linked) {
          user = linked;
        }
      }
      return { ...this.buildSession(user), isNewUser: false };
    }

    const created = await this.userRepository.createUser({
      email: googleProfile.email,
      googleId: googleProfile.googleSub,
      fullName: googleProfile.fullName,
      avatarUrl: googleProfile.avatarUrl,
      role: primaryRole,
      roles
    });

    return { ...this.buildSession(created), isNewUser: true };
  }

  async refresh(input: RefreshBodyInput): Promise<AuthSessionResponse> {
    const claims = verifyJwtToken(input.refreshToken, "refresh");
    const user = await this.userRepository.findById(claims.sub);
    if (!user || user.isAnonymized) {
      throw ApiError.unauthorized("Sessione non più valida");
    }
    return this.buildSession(user);
  }

  async forgotPassword(input: ForgotPasswordBodyInput): Promise<ForgotPasswordResponse> {
    const neutralMessage =
      "Se l'indirizzo email è registrato, riceverai le istruzioni per reimpostare la password.";
    const user = await this.userRepository.findByEmail(input.email, false);

    if (!user || user.isAnonymized) {
      return { message: neutralMessage };
    }

    const { plainToken, tokenHash } = generateOneTimeResetToken();
    const expiresAt = new Date(Date.now() + 30 * 60 * 1000);
    await this.userRepository.setPasswordResetToken(user._id, tokenHash, expiresAt);

    if (env.nodeEnv !== "production") {
      return {
        message: neutralMessage,
        resetTokenPreview: plainToken
      };
    }

    return { message: neutralMessage };
  }

  async resetPassword(input: ResetPasswordBodyInput): Promise<{ message: string }> {
    const tokenHash = hashResetToken(input.token);
    const user = await this.userRepository.findActiveByValidResetTokenHash(tokenHash, new Date());
    if (!user) {
      throw ApiError.badRequest("Token di ripristino non valido o scaduto");
    }

    const newPasswordHash = await hashPassword(input.newPassword);
    await this.userRepository.updatePasswordAndClearResetToken(user._id, newPasswordHash);

    return { message: "Password aggiornata con successo" };
  }
}
