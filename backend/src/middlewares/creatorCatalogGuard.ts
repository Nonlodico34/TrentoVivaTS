import { NextFunction, Request, Response } from "express";
import { UserRole } from "../constants/roles";
import { ApiError } from "../errors/ApiError";

export interface AuthenticatedContext {
  userId?: string;
  role: UserRole;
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

/**
 * Controllo accessi per il catalogo locali sfitti (RF-04, D1 V1.6):
 * - A regime (Sprint 2+): richiede utente autenticato con ruolo CREATOR.
 * - Nello Sprint 1 (dev/test): ammette identità CREATOR simulata via header `X-Dev-Role: CREATOR`
 *   ESCLUSIVAMENTE quando NODE_ENV !== "production".
 * - In produzione senza auth reale: nega per default (403 FORBIDDEN).
 */
export function requireCreatorCatalogAccess(
  req: Request,
  _res: Response,
  next: NextFunction
): void {
  if (req.authUser?.role === UserRole.CREATOR) {
    next();
    return;
  }

  const isProduction = process.env.NODE_ENV === "production";
  if (!isProduction) {
    const devRoleHeader = req.header("x-dev-role")?.trim().toUpperCase();
    if (devRoleHeader === UserRole.CREATOR) {
      req.authUser = {
        role: UserRole.CREATOR,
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
