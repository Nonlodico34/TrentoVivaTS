import { Router } from "express";
import { AuthController } from "../controllers/auth.controller";
import { validateRequest } from "../middlewares/validateRequest";
import {
  forgotPasswordBodySchema,
  googleAuthBodySchema,
  loginBodySchema,
  refreshBodySchema,
  registerBodySchema,
  resetPasswordBodySchema
} from "../validators/auth.validator";

export function createAuthRouter(): Router {
  const router = Router();
  const controller = new AuthController();

  router.post(
    "/register",
    validateRequest({ body: registerBodySchema }),
    controller.register
  );

  router.post(
    "/login",
    validateRequest({ body: loginBodySchema }),
    controller.login
  );

  router.post(
    "/google",
    validateRequest({ body: googleAuthBodySchema }),
    controller.googleLogin
  );

  router.post(
    "/refresh",
    validateRequest({ body: refreshBodySchema }),
    controller.refresh
  );

  router.post(
    "/forgot-password",
    validateRequest({ body: forgotPasswordBodySchema }),
    controller.forgotPassword
  );

  router.post(
    "/reset-password",
    validateRequest({ body: resetPasswordBodySchema }),
    controller.resetPassword
  );

  return router;
}