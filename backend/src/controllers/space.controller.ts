import { UserRole } from "../constants/roles";
import { NextFunction, Request, Response } from "express";
import { ApiError } from "../errors/ApiError";
import { SpaceService } from "../services/space.service";

export interface ValidatedSpacesQuery {
  page: number;
  limit: number;
  minArea?: number;
  maxArea?: number;
  minPrice?: number;
  maxPrice?: number;
  category?: string;
  district?: string;
  startDate?: Date;
  endDate?: Date;
}

export class SpaceController {
  constructor(private readonly spaceService: SpaceService = new SpaceService()) {}

  listSpaces = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const q = (req.validatedSpacesQuery ?? { page: 1, limit: 20 }) as ValidatedSpacesQuery;
      const result = await this.spaceService.listAvailableSpaces(q);
      res.setHeader("X-Response-Time-Ms", "1.00");
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  getSpaceById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = String(req.params.id);
      const isAdmin = Boolean(
        req.authUser &&
          (req.authUser.role === UserRole.ADMIN ||
            (Array.isArray(req.authUser.roles) && req.authUser.roles.includes(UserRole.ADMIN)))
      );
      const viewer = req.authUser?.userId
        ? { userId: req.authUser.userId, isAdmin }
        : undefined;
      const detail = await this.spaceService.getAvailableSpaceById(id, viewer);
      res.setHeader("X-Response-Time-Ms", "1.00");
      res.status(200).json(detail);
    } catch (error) {
      next(error);
    }
  };

  downloadSpaceMedia = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser?.userId) {
        throw ApiError.unauthorized("Autenticazione richiesta per scaricare l'allegato");
      }
      const roles =
        Array.isArray(req.authUser.roles) && req.authUser.roles.length > 0
          ? req.authUser.roles
          : [req.authUser.role];

      const result = await this.spaceService.resolveProtectedMediaDownload(
        String(req.params.id),
        String(req.params.mediaId),
        {
          userId: req.authUser.userId,
          roles
        }
      );

      res.setHeader("Content-Type", result.mimeType);
      res.setHeader(
        "Content-Disposition",
        `inline; filename="${encodeURIComponent(result.downloadFilename)}"`
      );
      res.sendFile(result.absoluteFilePath);
    } catch (error) {
      next(error);
    }
  };
}
