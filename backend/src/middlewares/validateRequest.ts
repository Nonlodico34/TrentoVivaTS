import { NextFunction, Request, Response } from "express";
import { ZodError, ZodSchema } from "zod";
import { ApiError } from "../errors/ApiError";
import { ErrorDetail } from "../errors/errorCodes";

export interface RequestValidationSchemas {
  body?: ZodSchema;
  query?: ZodSchema;
  params?: ZodSchema;
}

function mapZodIssues(err: ZodError): ErrorDetail[] {
  return err.issues.map((issue) => ({
    field: issue.path.join(".") || "root",
    message: issue.message
  }));
}

export function validateRequest(schemas: RequestValidationSchemas) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    try {
      if (schemas.params) {
        req.params = schemas.params.parse(req.params) as Record<string, string>;
      }
      if (schemas.query) {
        req.query = schemas.query.parse(req.query) as Request["query"];
      }
      if (schemas.body) {
        req.body = schemas.body.parse(req.body);
      }
      next();
    } catch (error) {
      if (error instanceof ZodError) {
        next(ApiError.badRequest("Parametri della richiesta non validi", mapZodIssues(error)));
        return;
      }
      next(error);
    }
  };
}
