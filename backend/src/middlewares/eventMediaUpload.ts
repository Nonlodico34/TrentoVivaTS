import { NextFunction, Request, Response } from "express";
import multer from "multer";
import { ApiError } from "../errors/ApiError";

export const MAX_EVENT_COVER_BYTES = 5 * 1024 * 1024; // 5 MB

const storage = multer.memoryStorage();

const uploadSingleCover = multer({
  storage,
  limits: {
    fileSize: MAX_EVENT_COVER_BYTES,
    files: 1
  }
}).single("file");

export function handleEventCoverUpload(req: Request, res: Response, next: NextFunction): void {
  uploadSingleCover(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        next(
          ApiError.badRequest("L'immagine supera la dimensione massima consentita di 5 MB", [
            { field: "file", message: "Dimensione massima consentita: 5 MB" }
          ])
        );
        return;
      }
      next(
        ApiError.badRequest(`Errore caricamento immagine: ${err.message}`, [
          { field: "file", message: err.message }
        ])
      );
      return;
    }
    next(err);
  });
}