import { NextFunction, Request, Response } from "express";
import { ApiError } from "../errors/ApiError";
import { ErrorCode } from "../errors/errorCodes";

export function notFoundHandler(req: Request, _res: Response, next: NextFunction): void {
  next(ApiError.notFound(`Endpoint non trovato: ${req.method} ${req.originalUrl}`));
}

export function globalErrorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const timestamp = new Date().toISOString();
  const path = req.originalUrl;

  if (err instanceof ApiError) {
    res.status(err.statusCode).json({
      statusCode: err.statusCode,
      code: err.code,
      message: err.message,
      ...(err.details ? { details: err.details } : {}),
      timestamp,
      path
    });
    return;
  }

  const isDev = (process.env.NODE_ENV ?? "development") !== "production";
  const message =
    isDev && err instanceof Error
      ? err.message
      : "Errore interno del server";

  res.status(500).json({
    statusCode: 500,
    code: ErrorCode.INTERNAL_SERVER_ERROR,
    message,
    timestamp,
    path
  });
}
