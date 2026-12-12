import { z } from "zod";

export const adminSpaceIdParamsSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, "id locale non valido")
});

export const rejectAdminSpaceSchema = z.object({
  rejectionReason: z
    .string()
    .trim()
    .min(5, "La motivazione del rifiuto è obbligatoria (minimo 5 caratteri)")
    .max(500, "La motivazione del rifiuto non può superare 500 caratteri")
});
