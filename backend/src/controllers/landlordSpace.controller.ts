import { NextFunction, Request, Response } from "express";
import { z } from "zod";
import { ApiError } from "../errors/ApiError";
import {
  CreateLandlordSpaceInput,
  SpaceService,
  UnavailablePeriodInputItem,
  UpdateLandlordSpaceInput
} from "../services/space.service";

function getAuthenticatedLandlordId(req: Request): string {
  const userId = req.authUser?.userId;
  if (!userId) {
    throw ApiError.unauthorized("Autenticazione richiesta");
  }
  return userId;
}

const uploadMediaFieldsSchema = z.object({
  kind: z.enum(["PHOTO", "FLOORPLAN", "TECHNICAL_DOC"]),
  caption: z.string().trim().max(140).optional()
});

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

  geocodeAddress = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { address, district } = req.body as { address: string; district?: string };
      const result = await this.spaceService.geocodeAddress(address, district);
      res.status(200).json({
        location: result.location,
        displayName: result.displayName,
        resolvedAddress: result.resolvedAddress
      });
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

  updateMySpace = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const landlordId = getAuthenticatedLandlordId(req);
      const updated = await this.spaceService.updateLandlordSpace(
        String(req.params.id),
        landlordId,
        req.body as UpdateLandlordSpaceInput
      );
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  };

  suspendMySpace = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const landlordId = getAuthenticatedLandlordId(req);
      const updated = await this.spaceService.suspendLandlordSpace(
        String(req.params.id),
        landlordId
      );
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  };

  reactivateMySpace = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const landlordId = getAuthenticatedLandlordId(req);
      const updated = await this.spaceService.reactivateLandlordSpace(
        String(req.params.id),
        landlordId
      );
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  };

  deleteMySpace = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const landlordId = getAuthenticatedLandlordId(req);
      await this.spaceService.deleteLandlordSpace(String(req.params.id), landlordId);
      res.status(200).json({ message: "Locale eliminato con successo" });
    } catch (error) {
      next(error);
    }
  };

  setMySpaceUnavailablePeriods = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const landlordId = getAuthenticatedLandlordId(req);
      const body = req.body as { unavailablePeriods: UnavailablePeriodInputItem[] };
      const updated = await this.spaceService.setLandlordSpaceUnavailablePeriods(
        String(req.params.id),
        landlordId,
        body.unavailablePeriods
      );
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  };

  uploadMySpaceMedia = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const landlordId = getAuthenticatedLandlordId(req);
      const parsedFields = uploadMediaFieldsSchema.safeParse(req.body);
      if (!parsedFields.success) {
        throw ApiError.badRequest(
          "Specifica una tipologia allegato valida (PHOTO, FLOORPLAN, TECHNICAL_DOC)",
          parsedFields.error.issues.map((i) => ({
            field: i.path.join(".") || "kind",
            message: i.message
          }))
        );
      }

      if (!req.file) {
        throw ApiError.badRequest("File allegato obbligatorio nel campo multipart 'file'", [
          { field: "file", message: "Nessun file ricevuto" }
        ]);
      }

      const updated = await this.spaceService.uploadSpaceMedia(String(req.params.id), landlordId, {
        kind: parsedFields.data.kind,
        ...(parsedFields.data.caption ? { caption: parsedFields.data.caption } : {}),
        file: {
          originalname: req.file.originalname,
          mimetype: req.file.mimetype,
          size: req.file.size,
          buffer: req.file.buffer
        }
      });

      res.status(201).json(updated);
    } catch (error) {
      next(error);
    }
  };

  reorderMySpacePhotos = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const landlordId = getAuthenticatedLandlordId(req);
      const { mediaIds } = req.body as { mediaIds: string[] };
      const updated = await this.spaceService.reorderSpacePhotos(
        String(req.params.id),
        mediaIds,
        landlordId
      );
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  };

  deleteMySpaceMedia = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const landlordId = getAuthenticatedLandlordId(req);
      const updated = await this.spaceService.deleteSpaceMedia(
        String(req.params.id),
        String(req.params.mediaId),
        landlordId
      );
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  };
}
