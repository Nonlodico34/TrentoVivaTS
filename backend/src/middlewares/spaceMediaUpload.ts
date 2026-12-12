import { NextFunction, Request, Response } from "express";
import multer from "multer";
import { ApiError } from "../errors/ApiError";

export const MAX_SPACE_MEDIA_BYTES = 2 * 1024 * 1024; // 2MB (AC-US02-02)

const storage = multer.memoryStorage();

const uploadSingle = multer({
  storage,
  limits: {
    fileSize: MAX_SPACE_MEDIA_BYTES,
    files: 1
  }
}).single("file");

export function handleSpaceMediaUpload(req: Request, res: Response, next: NextFunction): void {
  uploadSingle(req, res, (err: unknown) => {
    if (!err) {
      next();
      return;
    }
    if (err instanceof multer.MulterError) {
      if (err.code === "LIMIT_FILE_SIZE") {
        next(
          ApiError.badRequest("Il file supera la dimensione massima consentita di 2MB", [
            { field: "file", message: "Dimensione massima consentita: 2MB" }
          ])
        );
        return;
      }
      next(
        ApiError.badRequest(`Errore caricamento file: ${err.message}`, [
          { field: "file", message: err.message }
        ])
      );
      return;
    }
    next(err);
  });
}
