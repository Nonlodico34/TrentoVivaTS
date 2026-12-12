import { NextFunction, Request, Response } from "express";
import { ApiError } from "../errors/ApiError";
import { SpaceService } from "../services/space.service";

function getAuthenticatedAdminId(req: Request): string {
  const userId = req.authUser?.userId;
  if (!userId) {
    throw ApiError.unauthorized("Autenticazione amministratore richiesta");
  }
  return userId;
}

export class AdminSpaceController {
  constructor(private readonly spaceService: SpaceService = new SpaceService()) {}

  listPendingSpaces = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const data = await this.spaceService.listPendingSpacesForAdmin();
      res.status(200).json({ data });
    } catch (error) {
      next(error);
    }
  };

  getSpaceById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const detail = await this.spaceService.getSpaceByIdForAdmin(String(req.params.id));
      res.status(200).json(detail);
    } catch (error) {
      next(error);
    }
  };

  approveSpace = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const adminUserId = getAuthenticatedAdminId(req);
      const updated = await this.spaceService.approveSpaceForAdmin(
        String(req.params.id),
        adminUserId
      );
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  };

  rejectSpace = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const adminUserId = getAuthenticatedAdminId(req);
      const body = req.body as { rejectionReason: string };
      const updated = await this.spaceService.rejectSpaceForAdmin(
        String(req.params.id),
        adminUserId,
        body.rejectionReason
      );
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  };
}
