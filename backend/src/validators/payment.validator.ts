import { z } from "zod";

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const stripeSessionIdRegex = /^cs_[A-Za-z0-9_]+$/;
const forbiddenCardFields = [
  "cardNumber",
  "pan",
  "cvv",
  "cvc",
  "expiryDate",
  "expirationDate",
  "iban",
  "accountNumber"
];

function rejectForbiddenCardFields(val: Record<string, unknown>, ctx: z.RefinementCtx): void {
  for (const key of Object.keys(val)) {
    if (forbiddenCardFields.includes(key)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: [key],
        message: "I dati finanziari o di carte reali non sono ammessi (RNF-07)"
      });
    }
  }
}

export const checkoutPaymentBodySchema = z
  .object({
    bookingId: z.string().regex(objectIdRegex, "bookingId deve essere un ObjectId MongoDB valido"),
    simulatedOutcome: z.enum(["PAID", "FAILED", "TIMEOUT"]).optional().default("PAID"),
    idempotencyKey: z.string().trim().min(4).max(100).optional()
  })
  .strict()
  .superRefine(rejectForbiddenCardFields);

export const createStripeSessionBodySchema = z
  .object({
    bookingId: z.string().regex(objectIdRegex, "bookingId deve essere un ObjectId MongoDB valido"),
    idempotencyKey: z.string().trim().min(4).max(100).optional()
  })
  .strict()
  .superRefine(rejectForbiddenCardFields);

export const confirmStripeSessionBodySchema = z
  .object({
    bookingId: z.string().regex(objectIdRegex, "bookingId deve essere un ObjectId MongoDB valido"),
    sessionId: z
      .string()
      .trim()
      .min(6, "sessionId Stripe non valido")
      .max(255)
      .regex(stripeSessionIdRegex, "sessionId Stripe deve iniziare con cs_")
  })
  .strict()
  .superRefine(rejectForbiddenCardFields);

export const bookingTransactionsParamsSchema = z.object({
  bookingId: z.string().regex(objectIdRegex, "bookingId deve essere un ObjectId MongoDB valido")
});
