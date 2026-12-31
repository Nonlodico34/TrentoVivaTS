import { z } from "zod";

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

export const municipalityDashboardQuerySchema = z.object({
  from: z.string().regex(isoDateRegex, "Formato data from non valido (YYYY-MM-DD)").optional(),
  to: z.string().regex(isoDateRegex, "Formato data to non valido (YYYY-MM-DD)").optional(),
  district: z.string().trim().min(1).max(100).optional(),
  category: z.string().trim().min(1).max(100).optional()
});

export const municipalityExportQuerySchema = municipalityDashboardQuerySchema.extend({
  format: z.enum(["csv", "json"]).optional().default("csv")
});

export type MunicipalityDashboardQueryInput = z.infer<typeof municipalityDashboardQuerySchema>;
export type MunicipalityExportQueryInput = z.infer<typeof municipalityExportQuerySchema>;