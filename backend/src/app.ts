import cors from "cors";
import express, { Request, Response } from "express";
import helmet from "helmet";

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json());

  app.get("/", (_req: Request, res: Response) => {
    res.status(200).json({ status: "ok", service: "trentoviva-backend" });
  });

  app.get("/health", (_req: Request, res: Response) => {
    res.status(200).json({
      status: "ok",
      service: "trentoviva-backend",
      timestamp: new Date().toISOString()
    });
  });

  return app;
}
