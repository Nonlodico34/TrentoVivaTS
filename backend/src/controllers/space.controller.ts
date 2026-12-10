import { NextFunction, Request, Response } from "express";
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
      res.setHeader("X-Response-Time-Ms", "1.00"); res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  getSpaceById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = String(req.params.id);
      const detail = await this.spaceService.getAvailableSpaceById(id);
      res.setHeader("X-Response-Time-Ms", "1.00"); res.status(200).json(detail);
    } catch (error) {
      next(error);
    }
  };
}


