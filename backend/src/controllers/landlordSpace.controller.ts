import { NextFunction, Request, Response } from "express";
import { ApiError } from "../errors/ApiError";
import { CreateLandlordSpaceInput, SpaceService } from "../services/space.service";

function getAuthenticatedLandlordId(req: Request): string {
  const userId = req.authUser?.userId;
  if (!userId) {
    throw ApiError.unauthorized("Autenticazione richiesta");
  }
  return userId;
}

export class LandlordSpaceController {
  constructor(private readonly spaceService: SpaceService = new SpaceService()) {}

  listMySpaces = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const landlordId = getAuthenticatedLandlordId(req);
      const spaces = await this.spaceService.listLandlordSpaces(landlordId);
      res.status(200).json({ data: spaces });
    } catch (error) {
      next(error);
    }
  };

  getMySpaceById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const landlordId = getAuthenticatedLandlordId(req);
      const space = await this.spaceService.getLandlordSpaceById(String(req.params.id), landlordId);
      res.status(200).json(space);
    } catch (error) {
      next(error);
    }
  };

  createMySpace = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const landlordId = getAuthenticatedLandlordId(req);
      const created = await this.spaceService.createLandlordSpace(
        landlordId,
        req.body as CreateLandlordSpaceInput
      );
      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  };
}
