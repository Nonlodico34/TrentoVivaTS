import { NextFunction, Request, Response } from "express";
import { ApiError } from "../errors/ApiError";
import {
  CreateAdminCustomEventInput,
  EventService,
  UpdateAdminCustomEventInput
} from "../services/event.service";

export class AdminEventController {
  constructor(private readonly eventService: EventService = new EventService()) {}

  listCustomEvents = async (_req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.eventService.listAdminCustomEvents();
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  createCustomEvent = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const adminId = req.authUser?.userId;
      if (!adminId) {
        next(ApiError.unauthorized("Autenticazione richiesta"));
        return;
      }
      const created = await this.eventService.createAdminCustomEvent(
        adminId,
        req.body as CreateAdminCustomEventInput
      );
      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  };

  updateCustomEvent = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = String(req.params.id);
      const updated = await this.eventService.updateAdminCustomEvent(
        id,
        req.body as UpdateAdminCustomEventInput
      );
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  };

  uploadCustomEventCover = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = String(req.params.id);
      const file = req.file;
      if (!file) {
        next(
          ApiError.badRequest("Seleziona un'immagine (JPG, PNG o WEBP) da caricare", [
            { field: "file", message: "File mancante" }
          ])
        );
        return;
      }
      const updated = await this.eventService.uploadAdminCustomEventCover(id, {
        originalname: file.originalname,
        mimetype: file.mimetype,
        size: file.size,
        buffer: file.buffer
      });
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  };

  deleteCustomEventCover = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = String(req.params.id);
      const updated = await this.eventService.deleteAdminCustomEventCover(id);
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  };

  uploadCustomEventImage = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = String(req.params.id);
      const file = req.file;
      if (!file) {
        next(ApiError.badRequest("Seleziona un'immagine (JPG, PNG o WEBP) da caricare", [{ field: "file", message: "File mancante" }]));
        return;
      }
      const updated = await this.eventService.uploadAdminCustomEventImage(id, {
        originalname: file.originalname,
        mimetype: file.mimetype,
        size: file.size,
        buffer: file.buffer
      });
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  };

  deleteCustomEventImage = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = String(req.params.id);
      const { imageUrl } = req.body as { imageUrl: string };
      const updated = await this.eventService.deleteAdminCustomEventImage(id, imageUrl);
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  };

  reorderCustomEventImages = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = String(req.params.id);
      const { imageUrls } = req.body as { imageUrls: string[] };
      const updated = await this.eventService.reorderAdminCustomEventImages(id, imageUrls);
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  };

  deleteCustomEvent = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = String(req.params.id);
      await this.eventService.deleteAdminCustomEvent(id);
      res.status(204).send();
    } catch (error) {
      next(error);
    }
  };
}