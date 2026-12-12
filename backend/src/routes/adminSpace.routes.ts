import { Router } from "express";
import { UserRole } from "../constants/roles";
import { AdminSpaceController } from "../controllers/adminSpace.controller";
import { authenticateJwt } from "../middlewares/authenticateJwt";
import { requireRole } from "../middlewares/requireRole";
import { validateRequest } from "../middlewares/validateRequest";
import {
  adminSpaceIdParamsSchema,
  rejectAdminSpaceSchema
} from "../validators/adminSpace.validator";

export function createAdminSpaceRouter(
  controller: AdminSpaceController = new AdminSpaceController()
): Router {
  const router = Router();

  router.use(authenticateJwt, requireRole(UserRole.ADMIN));

  router.get("/pending", controller.listPendingSpaces);

  router.get(
    "/:id",
    validateRequest({ params: adminSpaceIdParamsSchema }),
    controller.getSpaceById
  );

  router.post(
    "/:id/approve",
    validateRequest({ params: adminSpaceIdParamsSchema }),
    controller.approveSpace
  );

  router.post(
    "/:id/reject",
    validateRequest({ params: adminSpaceIdParamsSchema, body: rejectAdminSpaceSchema }),
    controller.rejectSpace
  );

  return router;
}
