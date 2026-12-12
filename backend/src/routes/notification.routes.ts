import { Router } from "express";
import { z } from "zod";
import { NotificationController } from "../controllers/notification.controller";
import { authenticateJwt } from "../middlewares/authenticateJwt";
import { validateRequest } from "../middlewares/validateRequest";

const notificationIdParamsSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, "id notifica non valido")
});

export function createNotificationRouter(
  controller: NotificationController = new NotificationController()
): Router {
  const router = Router();

  router.use(authenticateJwt);

  router.get("/", controller.listMyNotifications);
  router.patch("/read-all", controller.markAllAsRead);
  router.patch(
    "/:id/read",
    validateRequest({ params: notificationIdParamsSchema }),
    controller.markOneAsRead
  );

  return router;
}
