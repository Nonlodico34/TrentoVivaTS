import { Router } from "express";
import { UserRole } from "../constants/roles";
import { BookingController } from "../controllers/booking.controller";
import { authenticateJwt } from "../middlewares/authenticateJwt";
import { requireRole } from "../middlewares/requireRole";
import { validateRequest } from "../middlewares/validateRequest";
import {
  bookingIdParamsSchema,
  cancelBookingBodySchema,
  createBookingBodySchema
} from "../validators/booking.validator";

export function createBookingRouter(
  controller: BookingController = new BookingController()
): Router {
  const router = Router();

  router.post(
    "/",
    authenticateJwt,
    requireRole(UserRole.CREATOR),
    validateRequest({ body: createBookingBodySchema }),
    controller.createBooking
  );

  router.get(
    "/my",
    authenticateJwt,
    requireRole(UserRole.CREATOR),
    controller.listMyBookings
  );

  router.get(
    "/:id",
    authenticateJwt,
    validateRequest({ params: bookingIdParamsSchema }),
    controller.getBookingById
  );

  router.post(
    "/:id/cancel",
    authenticateJwt,
    validateRequest({ params: bookingIdParamsSchema, body: cancelBookingBodySchema }),
    controller.cancelBooking
  );

  return router;
}
