import { NextFunction, Request, Response } from "express";
import { UserRole } from "../constants/roles";
import { ApiError } from "../errors/ApiError";

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const authUser = req.authUser;
    if (!authUser) {
      next(ApiError.unauthorized("Autenticazione richiesta"));
      return;
    }

    const userRoles =
      Array.isArray(authUser.roles) && authUser.roles.length > 0
        ? authUser.roles
        : [authUser.role];

    const hasPermission = userRoles.some((r) => allowedRoles.includes(r));
    if (!hasPermission) {
      next(
        ApiError.forbidden(
          `Accesso negato: richiesto uno dei ruoli [${allowedRoles.join(", ")}]`
        )
      );
      return;
    }

    next();
  };
}