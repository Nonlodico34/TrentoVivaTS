import { Router } from "express";
import { UserController } from "../controllers/user.controller";
import { authenticateJwt } from "../middlewares/authenticateJwt";
import { validateRequest } from "../middlewares/validateRequest";
import {
  publicUserIdParamsSchema,
  updateMyProfileBodySchema
} from "../validators/user.validator";

export function createUserRouter(): Router {
  const router = Router();
  const controller = new UserController();

  router.get("/me", authenticateJwt, controller.getMe);
  router.patch(
    "/me",
    authenticateJwt,
    validateRequest({ body: updateMyProfileBodySchema }),
    controller.updateMe
  );
  router.delete("/me", authenticateJwt, controller.deleteMe);

  router.get(
    "/:id/public",
    validateRequest({ params: publicUserIdParamsSchema }),
    controller.getPublicProfile
  );

  return router;
}