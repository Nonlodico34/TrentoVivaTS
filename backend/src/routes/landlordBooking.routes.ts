import { Router } from "express";
import { UserRole } from "../constants/roles";
import { BookingController } from "../controllers/booking.controller";
import { authenticateJwt } from "../middlewares/authenticateJwt";
import { requireRole } from "../middlewares/requireRole";

export function createLandlordBookingRouter(
  controller: BookingController = new BookingController()
): Router {
  const router = Router();

  router.use(authenticateJwt, requireRole(UserRole.LANDLORD));

  router.get("/", controller.listLandlordBookings);

  return router;
}
