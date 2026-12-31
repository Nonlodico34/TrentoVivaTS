import { Router } from "express";
import { UserRole } from "../constants/roles";
import { LandlordSpaceController } from "../controllers/landlordSpace.controller";
import { authenticateJwt } from "../middlewares/authenticateJwt";
import { requireRole } from "../middlewares/requireRole";
import { handleSpaceMediaUpload } from "../middlewares/spaceMediaUpload";
import { validateRequest } from "../middlewares/validateRequest";
import {
  createLandlordSpaceSchema,
  geocodeAddressSchema,
  landlordMediaParamsSchema,
  landlordSpaceIdParamsSchema,
  reorderSpacePhotosSchema,
  setUnavailablePeriodsSchema,
  updateLandlordSpaceSchema
} from "../validators/landlordSpace.validator";

export function createLandlordSpaceRouter(
  controller: LandlordSpaceController = new LandlordSpaceController()
): Router {
  const router = Router();

  router.use(authenticateJwt, requireRole(UserRole.LANDLORD));

  router.get("/", controller.listMySpaces);
  router.post(
    "/geocode",
    validateRequest({ body: geocodeAddressSchema }),
    controller.geocodeAddress
  );
  router.post("/", validateRequest({ body: createLandlordSpaceSchema }), controller.createMySpace);

  router.get(
    "/:id",
    validateRequest({ params: landlordSpaceIdParamsSchema }),
    controller.getMySpaceById
  );

  router.patch(
    "/:id",
    validateRequest({ params: landlordSpaceIdParamsSchema, body: updateLandlordSpaceSchema }),
    controller.updateMySpace
  );

  router.patch(
    "/:id/suspend",
    validateRequest({ params: landlordSpaceIdParamsSchema }),
    controller.suspendMySpace
  );

  router.patch(
    "/:id/reactivate",
    validateRequest({ params: landlordSpaceIdParamsSchema }),
    controller.reactivateMySpace
  );

  router.put(
    "/:id/unavailable-periods",
    validateRequest({ params: landlordSpaceIdParamsSchema, body: setUnavailablePeriodsSchema }),
    controller.setMySpaceUnavailablePeriods
  );

  router.delete(
    "/:id",
    validateRequest({ params: landlordSpaceIdParamsSchema }),
    controller.deleteMySpace
  );

  router.post(
    "/:id/media",
    validateRequest({ params: landlordSpaceIdParamsSchema }),
    handleSpaceMediaUpload,
    controller.uploadMySpaceMedia
  );

  router.patch(
    "/:id/media/reorder",
    validateRequest({ params: landlordSpaceIdParamsSchema, body: reorderSpacePhotosSchema }),
    controller.reorderMySpacePhotos
  );

  router.delete(
    "/:id/media/:mediaId",
    validateRequest({ params: landlordMediaParamsSchema }),
    controller.deleteMySpaceMedia
  );

  return router;
}
