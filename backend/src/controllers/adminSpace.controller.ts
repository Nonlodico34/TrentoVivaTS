import { NextFunction, Request, Response } from "express";
import { SpaceService } from "../services/space.service";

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
}
