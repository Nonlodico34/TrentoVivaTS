import { z } from "zod";

const objectIdRegex = /^[0-9a-fA-F]{24}$/;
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

export const checkoutPaymentBodySchema = z
  .object({
    bookingId: z.string().regex(objectIdRegex, "bookingId deve essere un ObjectId MongoDB valido"),
    simulatedOutcome: z.enum(["PAID", "FAILED", "TIMEOUT"]).optional().default("PAID"),
    idempotencyKey: z.string().trim().min(4).max(100).optional()
  })
  .strict()
  .superRefine((val, ctx) => {
    const rawKeys = Object.keys(val as Record<string, unknown>);
    for (const key of rawKeys) {
      if (forbiddenCardFields.includes(key)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: [key],
          message: "I dati finanziari o di carte reali non sono ammessi (RNF-07)"
        });
      }
    }
  });

export const bookingTransactionsParamsSchema = z.object({
  bookingId: z.string().regex(objectIdRegex, "bookingId deve essere un ObjectId MongoDB valido")
});