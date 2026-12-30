import { NextFunction, Request, Response } from "express";
import { UserRole } from "../constants/roles";
import { ApiError } from "../errors/ApiError";

export interface AuthenticatedContext {
  userId?: string;
  email?: string;
  role: UserRole;
  roles?: UserRole[];
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      authUser?: AuthenticatedContext;
    }
  }
}

function hasCreatorOrAdminRole(ctx?: AuthenticatedContext): boolean {
  if (!ctx) {
    return false;
  }
  if (ctx.role === UserRole.CREATOR || ctx.role === UserRole.ADMIN) {
    return true;
  }
  return (
    Array.isArray(ctx.roles) &&
    (ctx.roles.includes(UserRole.CREATOR) || ctx.roles.includes(UserRole.ADMIN))
  );
}

/**
 * Controllo accessi per il catalogo locali sfitti (RF-04, D1 V1.6):
 * - Verifica l'utente autenticato tramite JWT (`req.authUser` popolato da `optionalJwt`),
 *   supportando anche utenti con ruoli cumulabili (`CREATOR` + `LANDLORD`).
 */
export function requireCreatorCatalogAccess(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (hasCreatorOrAdminRole(req.authUser)) {
    next();
    return;
  }

  next(
    ApiError.forbidden(
      "Accesso al catalogo locali sfitti riservato agli utenti con ruolo CREATOR o ADMIN"
    )
  );
}
