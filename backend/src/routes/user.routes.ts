import { Router } from "express";
import { ReviewController } from "../controllers/review.controller";
import { UserController } from "../controllers/user.controller";
import { authenticateJwt } from "../middlewares/authenticateJwt";
import { validateRequest } from "../middlewares/validateRequest";
import {
  favoriteEventIdParamsSchema,
  publicUserIdParamsSchema,
  updateMyProfileBodySchema
} from "../validators/user.validator";

export function createUserRouter(): Router {
  const router = Router();
  const controller = new UserController();
  const reviewController = new ReviewController();

  router.get("/me", authenticateJwt, controller.getMe);
  router.patch(
    "/me",
    authenticateJwt,
    validateRequest({ body: updateMyProfileBodySchema }),
    controller.updateMe
  );
  router.delete("/me", authenticateJwt, controller.deleteMe);

  router.get("/me/favorites", authenticateJwt, controller.listMyFavorites);
  router.post(
    "/me/favorites/:eventId",
    authenticateJwt,
    validateRequest({ params: favoriteEventIdParamsSchema }),
    controller.addMyFavorite
  );
  router.delete(
    "/me/favorites/:eventId",
    authenticateJwt,
    validateRequest({ params: favoriteEventIdParamsSchema }),
    controller.removeMyFavorite
  );

  router.get(
    "/:id/public",
    validateRequest({ params: publicUserIdParamsSchema }),
    controller.getPublicProfile
  );

  router.get(
    "/:id/reviews",
    validateRequest({ params: publicUserIdParamsSchema }),
    reviewController.listUserReviews
  );

  return router;
}
