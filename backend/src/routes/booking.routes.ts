import { Router } from "express";
import { UserRole } from "../constants/roles";
import { BookingController } from "../controllers/booking.controller";
import { ContractController } from "../controllers/contract.controller";
import { PopupController } from "../controllers/popup.controller";
import { ReviewController } from "../controllers/review.controller";
import { createPopupBodySchema, updatePopupBodySchema } from "../validators/popup.validator";
import { createBookingReviewBodySchema, replyReviewBodySchema } from "../validators/review.validator";
import { authenticateJwt } from "../middlewares/authenticateJwt";
import { requireRole } from "../middlewares/requireRole";
import { validateRequest } from "../middlewares/validateRequest";
import {
  bookingIdParamsSchema,
  cancelBookingBodySchema,
  createBookingBodySchema
} from "../validators/booking.validator";
import {
  acceptContractBodySchema,
  downloadFormatQuerySchema
} from "../validators/contract.validator";

export function createBookingRouter(
  controller: BookingController = new BookingController(),
  contractController: ContractController = new ContractController(),
  popupController: PopupController = new PopupController(),
  reviewController: ReviewController = new ReviewController()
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
    "/landlord",
    authenticateJwt,
    requireRole(UserRole.LANDLORD),
    controller.listLandlordBookings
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

  router.get(
    "/:id/contract",
    authenticateJwt,
    validateRequest({ params: bookingIdParamsSchema }),
    contractController.getContract
  );

  router.post(
    "/:id/accept",
    authenticateJwt,
    requireRole(UserRole.CREATOR),
    validateRequest({ params: bookingIdParamsSchema, body: acceptContractBodySchema }),
    contractController.acceptContract
  );

  router.get(
    "/:id/contract/download",
    authenticateJwt,
    validateRequest({ params: bookingIdParamsSchema, query: downloadFormatQuerySchema }),
    contractController.downloadContract
  );

  router.get(
    "/:id/receipt/download",
    authenticateJwt,
    validateRequest({ params: bookingIdParamsSchema, query: downloadFormatQuerySchema }),
    contractController.downloadReceipt
  );

  router.get(
    "/:id/tax-receipt.pdf",
    authenticateJwt,
    validateRequest({ params: bookingIdParamsSchema }),
    contractController.downloadTaxReceipt730
  );

  router.get(
    "/:id/handover-report.pdf",
    authenticateJwt,
    validateRequest({ params: bookingIdParamsSchema }),
    contractController.downloadHandoverReport
  );

  router.get(
    "/:id/reviews",
    authenticateJwt,
    validateRequest({ params: bookingIdParamsSchema }),
    reviewController.listBookingReviews
  );

  router.post(
    "/:id/reviews",
    authenticateJwt,
    validateRequest({ params: bookingIdParamsSchema, body: createBookingReviewBodySchema }),
    reviewController.createBookingReview
  );

  router.get("/:id/popup", authenticateJwt, requireRole(UserRole.CREATOR), validateRequest({ params: bookingIdParamsSchema }), popupController.getPopup);
  router.post("/:id/popup", authenticateJwt, requireRole(UserRole.CREATOR), validateRequest({ params: bookingIdParamsSchema, body: createPopupBodySchema }), popupController.createPopup);
  router.patch("/:id/popup", authenticateJwt, requireRole(UserRole.CREATOR), validateRequest({ params: bookingIdParamsSchema, body: updatePopupBodySchema }), popupController.updatePopup);

    router.patch(
    "/:id/reviews/:reviewId",
    authenticateJwt,
    validateRequest({ body: createBookingReviewBodySchema }),
    reviewController.updateBookingReview
  );
  router.post(
    "/:id/reviews/:reviewId/reply",
    authenticateJwt,
    validateRequest({ body: replyReviewBodySchema }),
    reviewController.replyToReview
  );
  return router;
}

