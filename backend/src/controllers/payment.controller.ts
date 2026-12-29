import { NextFunction, Request, Response } from "express";
import { ApiError } from "../errors/ApiError";
import { PaymentService } from "../services/payment.service";

export class PaymentController {
  constructor(private readonly paymentService: PaymentService = new PaymentService()) {}

  getConfig = (_req: Request, res: Response, next: NextFunction): void => {
    try {
      const config = this.paymentService.getPaymentConfig();
      res.status(200).json(config);
    } catch (error) {
      next(error);
    }
  };

  createStripeSession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.authUser?.userId;
      if (!userId) {
        throw ApiError.unauthorized();
      }
      const result = await this.paymentService.createStripeCheckoutSession(userId, req.body);
      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  };

  confirmStripeSession = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const userId = req.authUser?.userId;
      if (!userId) {
        throw ApiError.unauthorized();
      }
      const result = await this.paymentService.confirmStripeSession(userId, req.body);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  stripeWebhook = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!Buffer.isBuffer(req.body)) {
        throw ApiError.badRequest("Raw body mancante per la verifica del webhook Stripe");
      }
      const signature = req.header("stripe-signature");
      const result = await this.paymentService.handleStripeWebhook(req.body, signature);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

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
