import { NextFunction, Request, Response, Router } from "express";
import { z, ZodError } from "zod";
import { EventController } from "../controllers/event.controller";
import { ApiError } from "../errors/ApiError";
import { optionalJwt } from "../middlewares/authenticateJwt";
import { validateRequest } from "../middlewares/validateRequest";
import { EventSearchCriteria } from "../repositories/event.repository";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      validatedEventsQuery?: EventSearchCriteria;
    }
  }
}

const isoDateOnlyRegex = /^\d{4}-\d{2}-\d{2}$/;

function parseStrictIsoDate(raw: string): Date | null {
  if (!isoDateOnlyRegex.test(raw)) {
    return null;
  }
  const parsed = new Date(`${raw}T00:00:00.000Z`);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  if (parsed.toISOString().slice(0, 10) !== raw) {
    return null;
  }
  return parsed;
}

const optionalBooleanParam = z.preprocess((val) => {
  if (val === undefined || val === null || val === "") {
    return undefined;
  }
  if (typeof val === "boolean") {
    return val;
  }
  if (typeof val === "string") {
    const normalized = val.trim().toLowerCase();
    if (normalized === "true") return true;
    if (normalized === "false") return false;
  }
  return val;
}, z.boolean({ invalid_type_error: "Il parametro deve essere booleano (true/false)" }).optional());

const listEventsQuerySchema = z.object({
  page: z.preprocess(
    (val) => (val === undefined || val === null || val === "" ? 1 : Number(val)),
    z.number().int("page deve essere un intero").min(1, "page deve essere >= 1")
  ),
  limit: z.preprocess(
    (val) => (val === undefined || val === null || val === "" ? 20 : Number(val)),
    z
      .number()
      .int("limit deve essere un intero")
      .min(1, "limit deve essere >= 1")
      .max(100, "limit massimo consentito: 100")
  ),
  category: z.string().trim().min(1, "category non può essere vuota").optional(),
  district: z.string().trim().min(1, "district non può essere vuoto").optional(),
  date: z
    .string()
    .trim()
    .refine((v) => parseStrictIsoDate(v) !== null, {
      message: "date deve essere una data valida YYYY-MM-DD"
    })
    .optional(),
  todayOnly: optionalBooleanParam,
  includePast: optionalBooleanParam
});

const eventIdParamsSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, "id deve essere un ObjectId MongoDB valido")
});

function validateListEventsQuery(req: Request, _res: Response, next: NextFunction): void {
  try {
    const parsed = listEventsQuerySchema.parse(req.query);
    req.validatedEventsQuery = {
      page: parsed.page,
      limit: parsed.limit,
      ...(parsed.category ? { category: parsed.category } : {}),
      ...(parsed.district ? { district: parsed.district } : {}),
      ...(parsed.date ? { date: parseStrictIsoDate(parsed.date)! } : {}),
      ...(parsed.todayOnly !== undefined ? { todayOnly: parsed.todayOnly } : {}),
      ...(parsed.includePast !== undefined ? { includePast: parsed.includePast } : {})
    };
    next();
  } catch (error) {
    if (error instanceof ZodError) {
      next(
        ApiError.badRequest(
          "Parametri della richiesta non validi",
          error.issues.map((i) => ({
            field: i.path.join(".") || "query",
            message: i.message
          }))
        )
      );
      return;
    }
    next(error);
  }
}

export function createEventRouter(
  controller: EventController = new EventController()
): Router {
  const router = Router();

  router.get("/", validateListEventsQuery, controller.listEvents);
  router.get("/recommended", optionalJwt, controller.getRecommendedEvents);
  router.get(
    "/:id",
    optionalJwt,
    validateRequest({ params: eventIdParamsSchema }),
    controller.getEventById
  );

  return router;
}
