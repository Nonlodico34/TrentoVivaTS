import { NextFunction, Request, Response } from "express";
import { ApiError } from "../errors/ApiError";
import { PopupService } from "../services/popup.service";

export class PopupController {
  constructor(private readonly popupService: PopupService = new PopupService()) {}

  getPopup = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.authUser?.userId;
      if (!userId) throw ApiError.unauthorized();
      const result = await this.popupService.getPopupByBookingId(String(req.params.id), userId);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  createPopup = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.authUser?.userId;
      if (!userId) throw ApiError.unauthorized();
      const result = await this.popupService.createPopupForBooking(String(req.params.id), userId, req.body);
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  };

  updatePopup = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.authUser?.userId;
      if (!userId) throw ApiError.unauthorized();
      const result = await this.popupService.updatePopupForBooking(String(req.params.id), userId, req.body);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };
}
