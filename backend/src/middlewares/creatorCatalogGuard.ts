import { NextFunction, Request, Response } from "express";
import { UserRole } from "../constants/roles";
import { ApiError } from "../errors/ApiError";

export interface AuthenticatedContext {
  userId?: string;
  email?: string;
  role: UserRole;
  roles?: UserRole[];
  isSimulated?: boolean;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      authUser?: AuthenticatedContext;
    }
  }
}

function hasCreatorRole(ctx?: AuthenticatedContext): boolean {
  if (!ctx) {
    return false;
  }
  if (ctx.role === UserRole.CREATOR) {
    return true;
  }
  return Array.isArray(ctx.roles) && ctx.roles.includes(UserRole.CREATOR);
}

/**
 * Controllo accessi per il catalogo locali sfitti (RF-04, D1 V1.6):
 * - Verifica prima l'utente autenticato tramite JWT (`req.authUser` popolato da `optionalJwt`),
 *   supportando anche utenti con ruoli cumulabili (`CREATOR` + `LANDLORD`).
 * - Mantiene il fallback dev/test `X-Dev-Role: CREATOR` esclusivamente quando `NODE_ENV !== "production"`.
 */
export function requireCreatorCatalogAccess(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (hasCreatorRole(req.authUser)) {
    next();
    return;
  }

  const isProduction = process.env.NODE_ENV === "production";
  if (!isProduction && !req.authUser) {
    const devRoleHeader = req.header("x-dev-role")?.trim().toUpperCase();
    if (devRoleHeader === UserRole.CREATOR) {
      req.authUser = {
        role: UserRole.CREATOR,
        roles: [UserRole.CREATOR],
        isSimulated: true
      };
      next();
      return;
    }
  }

  next(
    ApiError.forbidden(
      "Accesso al catalogo locali sfitti riservato esclusivamente agli utenti con ruolo CREATOR"
    )
  );
}