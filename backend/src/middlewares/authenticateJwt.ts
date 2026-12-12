import { NextFunction, Request, Response } from "express";
import { UserRole } from "../constants/roles";
import { ApiError } from "../errors/ApiError";
import { UserModel } from "../models/User.model";
import { verifyJwtToken } from "../utils/cryptoAuth";

function extractBearerToken(req: Request): string | null {
  const header = req.header("authorization");
  if (!header) {
    return null;
  }
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

async function resolveAuthenticatedUser(token: string) {
  const claims = verifyJwtToken(token, "access");
  const user = await UserModel.findById(claims.sub).exec();
  if (!user || user.isAnonymized) {
    throw ApiError.unauthorized("Account non valido o disattivato");
  }
  const rawRoles = Array.isArray(user.roles) ? user.roles : [];
  const effectiveRoles = Array.from(new Set<UserRole>([user.role, ...rawRoles]));

  return {
    userId: user._id.toString(),
    email: user.email,
    role: user.role,
    roles: effectiveRoles as UserRole[],
    isSimulated: false
  };
}

export async function authenticateJwt(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      next(ApiError.unauthorized("Token Bearer di autenticazione mancante"));
      return;
    }
    req.authUser = await resolveAuthenticatedUser(token);
    next();
  } catch (error) {
    next(error);
  }
}

export async function optionalJwt(
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const token = extractBearerToken(req);
    if (!token) {
      next();
      return;
    }
    req.authUser = await resolveAuthenticatedUser(token);
    next();
  } catch (error) {
    next(error);
  }
}