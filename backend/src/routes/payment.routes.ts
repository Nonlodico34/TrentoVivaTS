import { Router } from "express";
import { UserRole } from "../constants/roles";
import { PaymentController } from "../controllers/payment.controller";
import { authenticateJwt } from "../middlewares/authenticateJwt";
import { requireRole } from "../middlewares/requireRole";
import { validateRequest } from "../middlewares/validateRequest";
import { checkoutPaymentBodySchema } from "../validators/payment.validator";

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

  return router;
}
