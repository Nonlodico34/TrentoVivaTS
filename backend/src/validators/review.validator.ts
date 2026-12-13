import { z } from "zod";

export const createBookingReviewBodySchema = z.object({
  rating: z.number().int().min(1, "Il voto minimo è 1").max(5, "Il voto massimo è 5"),
  comment: z.string().trim().min(2, "Il commento è obbligatorio").max(1000)
});

export type CreateBookingReviewBodyInput = z.infer<typeof createBookingReviewBodySchema>;
