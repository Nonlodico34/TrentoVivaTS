import { z } from "zod";

export const createPopupBodySchema = z.object({
  title: z.string().trim().min(3, "Titolo minimo 3 caratteri").max(140, "Titolo massimo 140 caratteri"),
  description: z.string().trim().min(10, "Descrizione minimo 10 caratteri").max(2000, "Descrizione massimo 2000 caratteri"),
  category: z.string().trim().min(2, "Categoria obbligatoria").max(80),
  openingHours: z.string().trim().min(3, "Orari apertura obbligatori").max(120),
  coverImageUrl: z.string().trim().max(500).optional(),
  imageUrls: z.array(z.string().trim().min(1).max(500)).max(5, "Massimo 5 immagini consentite").optional()
});

export const updatePopupBodySchema = z.object({
  title: z.string().trim().min(3).max(140).optional(),
  description: z.string().trim().min(10).max(2000).optional(),
  category: z.string().trim().min(2).max(80).optional(),
  openingHours: z.string().trim().min(3).max(120).optional(),
  coverImageUrl: z.string().trim().max(500).optional(),
  imageUrls: z.array(z.string().trim().min(1).max(500)).max(5, "Massimo 5 immagini consentite").optional(),
  isPublished: z.boolean().optional()
}).refine((data) => Object.keys(data).length > 0, {
  message: "Specifica almeno un campo da aggiornare"
});

export type CreatePopupInput = z.infer<typeof createPopupBodySchema>;
export type UpdatePopupInput = z.infer<typeof updatePopupBodySchema>;
