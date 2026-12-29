import { Router } from "express";
import { UserRole } from "../constants/roles";
import { PaymentController } from "../controllers/payment.controller";
import { authenticateJwt } from "../middlewares/authenticateJwt";
import { requireRole } from "../middlewares/requireRole";
import { validateRequest } from "../middlewares/validateRequest";
import {
  bookingTransactionsParamsSchema,
  checkoutPaymentBodySchema
} from "../validators/payment.validator";

export function createPaymentRouter(
  controller: PaymentController = new PaymentController()
): Router {
  const router = Router();

  router.post(
    "/checkout",
    authenticateJwt,
    requireRole(UserRole.CREATOR),
    validateRequest({ body: checkoutPaymentBodySchema }),
    controller.checkout
  );

  router.get(
    "/bookings/:bookingId/transactions",
    authenticateJwt,
    requireRole(UserRole.CREATOR, UserRole.LANDLORD, UserRole.ADMIN),
    validateRequest({ params: bookingTransactionsParamsSchema }),
    controller.listByBooking
  );

  return router;
}
