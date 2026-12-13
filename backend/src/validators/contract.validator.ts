import { z } from "zod";

export const acceptContractBodySchema = z
  .object({
    accepted: z.boolean().optional().default(true),
    rejectionReason: z
      .string()
      .trim()
      .max(500, "La motivazione del rifiuto non può superare 500 caratteri")
      .optional()
  })
  .default({ accepted: true });

export const downloadFormatQuerySchema = z.object({
  format: z.enum(["pdf", "html"]).optional().default("pdf")
});
