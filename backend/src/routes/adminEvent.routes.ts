import { Router } from "express";
import { UserRole } from "../constants/roles";
import { AdminEventController } from "../controllers/adminEvent.controller";
import { authenticateJwt } from "../middlewares/authenticateJwt";
import { handleEventCoverUpload } from "../middlewares/eventMediaUpload";
import { requireRole } from "../middlewares/requireRole";
import { validateRequest } from "../middlewares/validateRequest";
import {
  adminEventIdParamsSchema,
  createAdminEventBodySchema,
  updateAdminEventBodySchema
} from "../validators/adminEvent.validator";

export function createAdminEventRouter(
  controller: AdminEventController = new AdminEventController()
): Router {
  const router = Router();

  router.use(authenticateJwt, requireRole(UserRole.ADMIN));

  router.get("/", controller.listCustomEvents);
  router.post(
    "/",
    validateRequest({ body: createAdminEventBodySchema }),
    controller.createCustomEvent
  );
  router.patch(
    "/:id",
    validateRequest({ params: adminEventIdParamsSchema, body: updateAdminEventBodySchema }),
    controller.updateCustomEvent
  );
  router.post(
    "/:id/cover",
    validateRequest({ params: adminEventIdParamsSchema }),
    handleEventCoverUpload,
    controller.uploadCustomEventCover
  );
  router.delete(
    "/:id/cover",
    validateRequest({ params: adminEventIdParamsSchema }),
    controller.deleteCustomEventCover
  );
  router.delete(
    "/:id",
    validateRequest({ params: adminEventIdParamsSchema }),
    controller.deleteCustomEvent
  );

  return router;
}