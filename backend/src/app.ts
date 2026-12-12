import cors from "cors";
import express, { Request, Response } from "express";
import helmet from "helmet";
import { getDatabaseStatus } from "./config/database";
import { mountSwaggerDocs } from "./config/swagger";
import { globalErrorHandler, notFoundHandler } from "./middlewares/globalErrorHandler";
import { createAuthRouter } from "./routes/auth.routes";
import { createEventRouter } from "./routes/event.routes";
import { createLandlordSpaceRouter } from "./routes/landlordSpace.routes";
import { createSpaceRouter } from "./routes/space.routes";
import { createUserRouter } from "./routes/user.routes";

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json({ limit: "2mb" }));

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
  app.use("/api/v1/spaces", createSpaceRouter());
  app.use("/api/v1/events", createEventRouter());

  mountSwaggerDocs(app);

  app.use(notFoundHandler);
  app.use(globalErrorHandler);

  return app;
}
