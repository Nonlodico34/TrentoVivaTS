import { NextFunction, Request, Response } from "express";
import { ApiError } from "../errors/ApiError";
import { PaymentService } from "../services/payment.service";

export class PaymentController {
  constructor(private readonly paymentService: PaymentService = new PaymentService()) {}

  checkout = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.authUser?.userId;
      if (!userId) {
        throw ApiError.unauthorized();
      }
      const result = await this.paymentService.checkoutSimulatedPayment(userId, req.body);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  listByBooking = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.authUser?.userId;
      const roles = req.authUser?.roles;
      if (!userId || !roles) {
        throw ApiError.unauthorized();
      }
      const bookingId = String(req.params.bookingId ?? "");
      const result = await this.paymentService.listTransactionsForBooking(bookingId, {
        userId,
        roles
      });
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };
}
