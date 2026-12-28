import { env } from "../config/env";
import { ApiError } from "../errors/ApiError";
import { ErrorCode } from "../errors/errorCodes";

export interface VerifiedGoogleIdentity {
  googleSub: string;
  email: string;
  emailVerified: boolean;
  fullName: string;
  avatarUrl?: string;
}

interface GoogleTokenInfoResponse {
  sub?: string;
  email?: string;
  email_verified?: string | boolean;
  name?: string;
  picture?: string;
  aud?: string;
  iss?: string;
  exp?: string | number;
}

export type GoogleTokenVerifierFn = (idToken: string) => Promise<VerifiedGoogleIdentity>;

function sanitizeAvatarUrl(raw?: string): string | undefined {
  if (!raw) {
    return undefined;
  }
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 2048) {
    return undefined;
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? trimmed : undefined;
  } catch {
    return undefined;
  }
}

const VALID_GOOGLE_ISSUERS = new Set([
  "accounts.google.com",
  "https://accounts.google.com"
]);

export async function defaultVerifyGoogleIdToken(
  idToken: string
): Promise<VerifiedGoogleIdentity> {
  const trimmed = idToken.trim();
  if (!trimmed) {
    throw ApiError.unauthorized("ID token Google mancante");
  }

  const configuredClientId = (process.env.GOOGLE_CLIENT_ID ?? env.googleClientId ?? "").trim();
  if (!configuredClientId) {
    throw new ApiError(
      503,
      ErrorCode.INTERNAL_SERVER_ERROR,
      "Google OAuth non configurato sul server (GOOGLE_CLIENT_ID mancante)"
    );
  }

  let response: Response;
  try {
    response = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(trimmed)}`
    );
  } catch {
    throw ApiError.unauthorized("Impossibile verificare l'ID token Google");
  }

  if (!response.ok) {
    throw ApiError.unauthorized("ID token Google non valido o scaduto");
  }

  const data = (await response.json()) as GoogleTokenInfoResponse;
  const isVerified = data.email_verified === true || data.email_verified === "true";

  if (!data.sub || !data.email || !isVerified) {
    throw ApiError.unauthorized("Profilo Google incompleto o email non verificata");
  }

  if (!data.aud || data.aud !== configuredClientId) {
    throw ApiError.unauthorized("Audience del token Google non corrispondente");
  }

  if (data.iss && !VALID_GOOGLE_ISSUERS.has(data.iss)) {
    throw ApiError.unauthorized("Issuer del token Google non valido");
  }

  if (data.exp !== undefined) {
    const expSeconds = Number(data.exp);
    if (Number.isFinite(expSeconds) && expSeconds * 1000 <= Date.now()) {
      throw ApiError.unauthorized("ID token Google scaduto");
    }
  }

  return {
    googleSub: data.sub,
    email: data.email.trim().toLowerCase(),
    emailVerified: true,
    fullName:
      data.name && data.name.trim().length >= 2
        ? data.name.trim()
        : data.email.split("@")[0],
    avatarUrl: sanitizeAvatarUrl(data.picture)
  };
}
