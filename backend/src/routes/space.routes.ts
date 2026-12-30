import { ReviewController } from "../controllers/review.controller";
import { NextFunction, Request, Response, Router } from "express";
import { z, ZodError } from "zod";
import { SpaceController, ValidatedSpacesQuery } from "../controllers/space.controller";
import { ApiError } from "../errors/ApiError";
import { authenticateJwt, optionalJwt } from "../middlewares/authenticateJwt";
import { requireCreatorCatalogAccess } from "../middlewares/creatorCatalogGuard";
import { validateRequest } from "../middlewares/validateRequest";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      validatedSpacesQuery?: ValidatedSpacesQuery;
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

const optionalNonNegativeNumber = z.preprocess((val) => {
  if (val === undefined || val === null || val === "") {
    return undefined;
  }
  return Number(val);
}, z.number().finite().min(0, "Il valore deve essere >= 0").optional());

const listSpacesQuerySchema = z
  .object({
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
    minArea: optionalNonNegativeNumber,
    maxArea: optionalNonNegativeNumber,
    minPrice: optionalNonNegativeNumber,
    maxPrice: optionalNonNegativeNumber,
    category: z.string().trim().min(1, "category non può essere vuota").optional(),
    district: z.string().trim().min(1, "district non può essere vuoto").optional(),
    startDate: z
      .string()
      .trim()
      .refine((v) => parseStrictIsoDate(v) !== null, {
        message: "startDate deve essere una data valida YYYY-MM-DD"
      })
      .optional(),
    endDate: z
      .string()
      .trim()
      .refine((v) => parseStrictIsoDate(v) !== null, {
        message: "endDate deve essere una data valida YYYY-MM-DD"
      })
      .optional()
  })
  .superRefine((data, ctx) => {
    if (
      data.minArea !== undefined &&
      data.maxArea !== undefined &&
      data.minArea > data.maxArea
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["minArea"],
        message: "minArea non può essere maggiore di maxArea"
      });
    }

    if (
      data.minPrice !== undefined &&
      data.maxPrice !== undefined &&
      data.minPrice > data.maxPrice
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["minPrice"],
        message: "minPrice non può essere maggiore di maxPrice"
      });
    }

    if (data.startDate && data.endDate) {
      const start = parseStrictIsoDate(data.startDate)!;
      const end = parseStrictIsoDate(data.endDate)!;
      if (start.getTime() > end.getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["startDate"],
          message: "startDate non può essere successiva a endDate"
        });
      }
    }
  });

const spaceIdParamsSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, "id deve essere un ObjectId MongoDB valido")
});

const spaceMediaDownloadParamsSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, "id deve essere un ObjectId MongoDB valido"),
  mediaId: z.string().regex(/^[0-9a-fA-F]{24}$/, "mediaId deve essere un ObjectId MongoDB valido")
});

function validateListSpacesQuery(req: Request, _res: Response, next: NextFunction): void {
  try {
    const parsed = listSpacesQuerySchema.parse(req.query);
    req.validatedSpacesQuery = {
      page: parsed.page,
      limit: parsed.limit,
      ...(parsed.minArea !== undefined ? { minArea: parsed.minArea } : {}),
      ...(parsed.maxArea !== undefined ? { maxArea: parsed.maxArea } : {}),
      ...(parsed.minPrice !== undefined ? { minPrice: parsed.minPrice } : {}),
      ...(parsed.maxPrice !== undefined ? { maxPrice: parsed.maxPrice } : {}),
      ...(parsed.category ? { category: parsed.category } : {}),
      ...(parsed.district ? { district: parsed.district } : {}),
      ...(parsed.startDate ? { startDate: parseStrictIsoDate(parsed.startDate)! } : {}),
      ...(parsed.endDate ? { endDate: parseStrictIsoDate(parsed.endDate)! } : {})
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

export function createSpaceRouter(
  controller: SpaceController = new SpaceController()
): Router {
  const router = Router();

  // Download protetto (documentazione tecnica riservata a Proprietario owner e Admin)
  router.get(
    "/:id/media/:mediaId/download",
    authenticateJwt,
    validateRequest({ params: spaceMediaDownloadParamsSchema }),
    controller.downloadSpaceMedia
  );

  router.get(
    "/",
    optionalJwt,
    requireCreatorCatalogAccess,
    validateListSpacesQuery,
    controller.listSpaces
  );

  router.get(
    "/:id",
    optionalJwt,
    optionalJwt,
    requireCreatorCatalogAccess,
    validateRequest({ params: spaceIdParamsSchema }),
    controller.getSpaceById
  );

    const reviewController = new ReviewController();
  router.get("/:id/reviews", optionalJwt, reviewController.listSpaceReviews);
  return router;
}

