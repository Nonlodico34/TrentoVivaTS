import { env } from "../config/env";
import { ApiError } from "../errors/ApiError";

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
}

export type GoogleTokenVerifierFn = (idToken: string) => Promise<VerifiedGoogleIdentity>;

function decodeBase64UrlJson(segment: string): Record<string, unknown> | null {
  try {
    const padded = segment.replace(/-/g, "+").replace(/_/g, "/");
    const padLen = (4 - (padded.length % 4)) % 4;
    const raw = Buffer.from(padded + "=".repeat(padLen), "base64").toString("utf8");
    const parsed = JSON.parse(raw) as unknown;
    return typeof parsed === "object" && parsed !== null
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export async function defaultVerifyGoogleIdToken(
  idToken: string
): Promise<VerifiedGoogleIdentity> {
  const trimmed = idToken.trim();
  if (!trimmed) {
    throw ApiError.unauthorized("ID token Google mancante");
  }

  // Supporto deterministico per ambienti non-production (es. token mock "google-mock:<base64url-json>")
  if (env.nodeEnv !== "production" && trimmed.startsWith("google-mock:")) {
    const encodedPayload = trimmed.slice("google-mock:".length);
    const payload = decodeBase64UrlJson(encodedPayload);
    if (!payload || typeof payload.sub !== "string" || typeof payload.email !== "string") {
      throw ApiError.unauthorized("ID token Google di test non valido");
    }
    const emailVerified = payload.email_verified !== false;
    if (!emailVerified) {
      throw ApiError.unauthorized("Email Google non verificata");
    }
    return {
      googleSub: payload.sub,
      email: payload.email.trim().toLowerCase(),
      emailVerified: true,
      fullName:
        typeof payload.name === "string" && payload.name.trim().length >= 2
          ? payload.name.trim()
          : payload.email.split("@")[0],
      avatarUrl: typeof payload.picture === "string" ? payload.picture : undefined
    };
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

  if (env.googleClientId && data.aud && data.aud !== env.googleClientId) {
    throw ApiError.unauthorized("Audience del token Google non corrispondente");
  }

  return {
    googleSub: data.sub,
    email: data.email.trim().toLowerCase(),
    emailVerified: true,
    fullName:
      data.name && data.name.trim().length >= 2
        ? data.name.trim()
        : data.email.split("@")[0],
    avatarUrl: data.picture
  };
}