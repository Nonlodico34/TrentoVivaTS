import cors from "cors";
import express, { Request, Response } from "express";
import helmet from "helmet";
import path from "node:path";
import { getDatabaseStatus } from "./config/database";
import { env } from "./config/env";
import { mountSwaggerDocs } from "./config/swagger";
import { globalErrorHandler, notFoundHandler } from "./middlewares/globalErrorHandler";
import { createAdminEventRouter } from "./routes/adminEvent.routes";
import { createAdminModerationRouter } from "./routes/adminModeration.routes";
import { createAdminSpaceRouter } from "./routes/adminSpace.routes";
import { createAuthRouter } from "./routes/auth.routes";
import { createBookingRouter } from "./routes/booking.routes";
import { createEventRouter } from "./routes/event.routes";
import { createLandlordBookingRouter } from "./routes/landlordBooking.routes";
import { createLandlordSpaceRouter } from "./routes/landlordSpace.routes";
import { createMunicipalityRouter } from "./routes/municipality.routes";
import { createNotificationRouter } from "./routes/notification.routes";
import { createPaymentRouter } from "./routes/payment.routes";
import { createSpaceRouter } from "./routes/space.routes";
import { createUserRouter } from "./routes/user.routes";

export function createApp() {
  const app = express();

  app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
  const allowedOrigins = env.corsOrigin
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);
  app.use(cors(allowedOrigins.length > 0 ? { origin: allowedOrigins } : undefined));
  // Il webhook Stripe richiede il body raw non parsato per verificare la firma HMAC (RNF-07)
  app.use("/api/v1/payments/webhook", express.raw({ type: "application/json", limit: "2mb" }));
  app.use(express.json({ limit: "2mb" }));

  // Espone pubblicamente solo le immagini caricate; i PDF tecnici restano accessibili solo tramite endpoint autenticato
  const uploadsRoot = path.resolve(__dirname, "../uploads");
  app.use("/uploads", (req, res, next) => {
    if (!/\.(jpg|jpeg|png|webp)$/i.test(req.path)) {
      res.status(403).json({
        statusCode: 403,
        code: "FORBIDDEN",
        message: "Accesso diretto non consentito per questa tipologia di file",
        timestamp: new Date().toISOString(),
        path: req.originalUrl
      });
      return;
    }
    next();
  }, express.static(uploadsRoot));

  app.get("/", (_req: Request, res: Response) => {
    res.status(200).json({ status: "ok", service: "trentoviva-backend" });
  });

  app.get("/health", (_req: Request, res: Response) => {
    res.status(200).json({
      status: "ok",
      service: "trentoviva-backend",
      database: getDatabaseStatus(),
      timestamp: new Date().toISOString()
    });
  });

  app.use("/api/v1/auth", createAuthRouter());
  app.use("/api/v1/users", createUserRouter());
  app.use("/api/v1/landlord/spaces", createLandlordSpaceRouter());
  app.use("/api/v1/landlord/bookings", createLandlordBookingRouter());
  app.use("/api/v1/admin/spaces", createAdminSpaceRouter());
  app.use("/api/v1/admin/events", createAdminEventRouter());
  app.use("/api/v1/admin/moderation", createAdminModerationRouter());
  app.use("/api/v1/notifications", createNotificationRouter());
  app.use("/api/v1/spaces", createSpaceRouter());
  app.use("/api/v1/events", createEventRouter());
  app.use("/api/v1/bookings", createBookingRouter());
  app.use("/api/v1/payments", createPaymentRouter());
  app.use("/api/v1/municipality", createMunicipalityRouter());

  mountSwaggerDocs(app);

  app.use(notFoundHandler);
  app.use(globalErrorHandler);

  return app;
}
