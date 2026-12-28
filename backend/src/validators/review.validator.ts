import { z } from "zod";

export const createBookingReviewBodySchema = z
  .object({
    rating: z.number().int().min(1, "Il voto minimo è 1").max(5, "Il voto massimo è 5"),
    comment: z.string().trim().max(1000).optional().default(""),
    tags: z.array(z.string().trim().min(1).max(40)).max(6).optional().default([])
  })
  .superRefine((data, ctx) => {
    if (data.rating <= 2 && data.comment.trim().length < 2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["comment"],
        message: "Per valutazioni da 1 o 2 stelle è richiesto un breve commento."
      });
    }
  });

export const replyReviewBodySchema = z.object({
  comment: z.string().trim().min(2, "La risposta è troppo breve").max(500)
});

export type CreateBookingReviewBodyInput = z.infer<typeof createBookingReviewBodySchema>;
export type ReplyReviewBodyInput = z.infer<typeof replyReviewBodySchema>;
