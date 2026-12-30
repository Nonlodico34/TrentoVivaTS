import { Router } from "express";
import { UserRole } from "../constants/roles";
import { AdminModerationController } from "../controllers/adminModeration.controller";
import { authenticateJwt } from "../middlewares/authenticateJwt";
import { requireRole } from "../middlewares/requireRole";
import { validateRequest } from "../middlewares/validateRequest";
import {
  deleteModerationBodySchema,
  moderationIdParamsSchema,
  updateEventModerationVisibilitySchema,
  updateSpaceModerationStatusSchema
} from "../validators/adminModeration.validator";

export function createAdminModerationRouter(
  controller: AdminModerationController = new AdminModerationController()
): Router {
  const router = Router();

  router.use(authenticateJwt, requireRole(UserRole.ADMIN));

  router.get("/overview", controller.getOverview);

  router.get("/reviews", controller.listReviews);
  router.delete(
    "/reviews/:id",
    validateRequest({ params: moderationIdParamsSchema, body: deleteModerationBodySchema }),
    controller.deleteReview
  );
  router.patch(
    "/reviews/:id/restore",
    validateRequest({ params: moderationIdParamsSchema, body: deleteModerationBodySchema }),
    controller.restoreReview
  );

  router.get("/spaces", controller.listSpaces);
  router.patch(
    "/spaces/:id/status",
    validateRequest({ params: moderationIdParamsSchema, body: updateSpaceModerationStatusSchema }),
    controller.updateSpaceStatus
  );

  router.get("/events", controller.listEvents);
  router.patch(
    "/events/:id/visibility",
    validateRequest({ params: moderationIdParamsSchema, body: updateEventModerationVisibilitySchema }),
    controller.updateEventVisibility
  );
  router.delete(
    "/events/:id",
    validateRequest({ params: moderationIdParamsSchema, body: deleteModerationBodySchema }),
    controller.deleteEvent
  );

  router.get("/users", controller.listUsers);
  router.get("/bookings", controller.listBookings);

  return router;
}