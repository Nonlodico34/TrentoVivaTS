import { NextFunction, Request, Response } from "express";
import { ApiError } from "../errors/ApiError";
import { NotificationService } from "../services/notification.service";

function getAuthenticatedUserId(req: Request): string {
  const userId = req.authUser?.userId;
  if (!userId) {
    throw ApiError.unauthorized("Autenticazione richiesta");
  }
  return userId;
}

export class NotificationController {
  constructor(private readonly notificationService: NotificationService = new NotificationService()) {}

  listMyNotifications = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const userId = getAuthenticatedUserId(req);
      const result = await this.notificationService.listUserNotifications(userId);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  markOneAsRead = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = getAuthenticatedUserId(req);
      const updated = await this.notificationService.markNotificationAsRead(
        String(req.params.id),
        userId
      );
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  };

  markAllAsRead = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = getAuthenticatedUserId(req);
      const result = await this.notificationService.markAllNotificationsAsRead(userId);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };
}
