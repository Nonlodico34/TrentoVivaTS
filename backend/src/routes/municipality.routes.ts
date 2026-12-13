import { Router } from "express";
import { UserRole } from "../constants/roles";
import { AnalyticsController } from "../controllers/analytics.controller";
import { authenticateJwt } from "../middlewares/authenticateJwt";
import { requireRole } from "../middlewares/requireRole";
import { validateRequest } from "../middlewares/validateRequest";
import {
  municipalityDashboardQuerySchema,
  municipalityExportQuerySchema
} from "../validators/analytics.validator";

export function createMunicipalityRouter(
  controller: AnalyticsController = new AnalyticsController()
): Router {
  const router = Router();

  router.get(
    "/dashboard",
    authenticateJwt,
    requireRole(UserRole.PUBLIC_ENTITY, UserRole.ADMIN),
    validateRequest({ query: municipalityDashboardQuerySchema }),
    controller.getDashboard
  );

  router.get(
    "/dashboard/export",
    authenticateJwt,
    requireRole(UserRole.PUBLIC_ENTITY, UserRole.ADMIN),
    validateRequest({ query: municipalityExportQuerySchema }),
    controller.exportDashboard
  );

  return router;
}
