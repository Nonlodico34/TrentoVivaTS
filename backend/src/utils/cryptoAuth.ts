import crypto from "node:crypto";
import { env } from "../config/env";
import { UserRole } from "../constants/roles";
import { ApiError } from "../errors/ApiError";

const SCRYPT_KEYLEN = 64;

export async function hashPassword(plainPassword: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(plainPassword, salt, SCRYPT_KEYLEN, (err, key) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(key);
    });
  });
  return `scrypt$${salt}$${derived.toString("hex")}`;
}

export async function verifyPassword(plainPassword: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split("$");
  if (parts.length !== 3 || parts[0] !== "scrypt") {
    return false;
  }
  const [, salt, expectedHex] = parts;
  const expectedBuf = Buffer.from(expectedHex, "hex");
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(plainPassword, salt, expectedBuf.length, (err, key) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(key);
    });
  });
  if (derived.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(derived, expectedBuf);
}

export interface JwtClaims {
  sub: string;
  email: string;
  role: UserRole;
  roles: UserRole[];
  tokenType: "access" | "refresh";
  iat: number;
  exp: number;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function base64UrlDecode(input: string): string {
  const padded = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + "=".repeat(padLen), "base64").toString("utf8");
}

function parseDurationToSeconds(raw: string, fallbackSeconds: number): number {
  const trimmed = raw.trim();
  const match = /^(\d+)([smhd])$/i.exec(trimmed);
  if (!match) {
    const num = Number(trimmed);
    return Number.isFinite(num) && num > 0 ? num : fallbackSeconds;
  }
  const value = Number(match[1]);
  const unit = match[2].toLowerCase();
  const multipliers: Record<string, number> = {
    s: 1,
    m: 60,
    h: 3600,
    d: 86400
  };
  return value * (multipliers[unit] ?? 1);
}

export function signJwtToken(
  payload: Omit<JwtClaims, "iat" | "exp">,
  expiresInRaw?: string
): string {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const defaultTtl = payload.tokenType === "refresh" ? 7 * 86400 : 86400;
  const ttlSeconds = parseDurationToSeconds(
    expiresInRaw ?? (payload.tokenType === "refresh" ? "7d" : env.jwtExpiresIn),
    defaultTtl
  );

  const headerPart = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const claims: JwtClaims = {
    ...payload,
    iat: nowSeconds,
    exp: nowSeconds + ttlSeconds
  };
  const payloadPart = base64UrlEncode(JSON.stringify(claims));
  const unsigned = `${headerPart}.${payloadPart}`;
  const signature = crypto
    .createHmac("sha256", env.jwtSecret)
    .update(unsigned)
    .digest();
  return `${unsigned}.${base64UrlEncode(signature)}`;
}

export function verifyJwtToken(token: string, expectedType?: "access" | "refresh"): JwtClaims {
  const segments = token.split(".");
  if (segments.length !== 3) {
    throw ApiError.unauthorized("Token JWT malformato");
  }
  const [headerPart, payloadPart, signaturePart] = segments;
  const unsigned = `${headerPart}.${payloadPart}`;
  const expectedSig = base64UrlEncode(
    crypto.createHmac("sha256", env.jwtSecret).update(unsigned).digest()
  );

  const sigBuf = Buffer.from(signaturePart);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    throw ApiError.unauthorized("Firma del token JWT non valida");
  }

  let claims: JwtClaims;
  try {
    claims = JSON.parse(base64UrlDecode(payloadPart)) as JwtClaims;
  } catch {
    throw ApiError.unauthorized("Payload JWT non valido");
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  if (typeof claims.exp !== "number" || claims.exp <= nowSeconds) {
    throw ApiError.unauthorized("Token JWT scaduto");
  }
  if (expectedType && claims.tokenType !== expectedType) {
    throw ApiError.unauthorized("Tipologia di token JWT non valida");
  }
  return claims;
}

export function generateOneTimeResetToken(): { plainToken: string; tokenHash: string } {
  const plainToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashResetToken(plainToken);
  return { plainToken, tokenHash };
}

export function hashResetToken(plainToken: string): string {
  return crypto.createHash("sha256").update(plainToken).digest("hex");
}