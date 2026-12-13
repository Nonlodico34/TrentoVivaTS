import { NextFunction, Request, Response } from "express";
import { ApiError } from "../errors/ApiError";
import { BookingService } from "../services/booking.service";

export class BookingController {
  constructor(private readonly bookingService: BookingService = new BookingService()) {}

  createBooking = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.authUser?.userId;
      if (!userId) {
        throw ApiError.unauthorized();
      }
      const created = await this.bookingService.createBookingRequest(userId, req.body);
      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  };

  listMyBookings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.authUser?.userId;
      if (!userId) {
        throw ApiError.unauthorized();
      }
      const items = await this.bookingService.listCreatorBookings(userId);
      res.status(200).json({ data: items });
    } catch (error) {
      next(error);
    }
  };

  getBookingById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser?.userId) {
        throw ApiError.unauthorized();
      }
      const bookingId = String(req.params.id);
      const item = await this.bookingService.getBookingByIdForUser(bookingId, {
        userId: req.authUser.userId,
        roles: req.authUser.roles ?? [req.authUser.role]
      });
      res.status(200).json(item);
    } catch (error) {
      next(error);
    }
  };

  cancelBooking = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.authUser?.userId;
      if (!userId) {
        throw ApiError.unauthorized();
      }
      const bookingId = String(req.params.id);
      const reason = typeof req.body?.reason === "string" ? req.body.reason : undefined;
      const updated = await this.bookingService.cancelBookingForUser(
        bookingId,
        { userId },
        reason
      );
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  };

  listLandlordBookings = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      const userId = req.authUser?.userId;
      if (!userId) {
        throw ApiError.unauthorized();
      }
      const items = await this.bookingService.listLandlordBookings(userId);
      res.status(200).json({ data: items });
    } catch (error) {
      next(error);
    }
  };
}
