import { z } from "zod";
import { MAX_BOOKING_DAYS, MIN_BOOKING_DAYS } from "../constants/fees";

const isoDateOnlyRegex = /^\d{4}-\d{2}-\d{2}$/;
const objectIdRegex = /^[0-9a-fA-F]{24}$/;
const MS_PER_DAY = 86_400_000;

export function parseStrictUtcDate(raw: string): Date | null {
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

export function computeInclusiveDays(startDate: Date, endDate: Date): number {
  return Math.round((endDate.getTime() - startDate.getTime()) / MS_PER_DAY) + 1;
}

export function computeDaysByCalendarYear(startDate: Date, endDate: Date): Map<number, number> {
  const result = new Map<number, number>();
  const start = new Date(
    Date.UTC(startDate.getUTCFullYear(), startDate.getUTCMonth(), startDate.getUTCDate())
  );
  const end = new Date(
    Date.UTC(endDate.getUTCFullYear(), endDate.getUTCMonth(), endDate.getUTCDate())
  );
  if (end.getTime() < start.getTime()) {
    return result;
  }

  for (let year = start.getUTCFullYear(); year <= end.getUTCFullYear(); year += 1) {
    const yearStart = new Date(Date.UTC(year, 0, 1));
    const yearEnd = new Date(Date.UTC(year, 11, 31));
    const segStart = start.getTime() > yearStart.getTime() ? start : yearStart;
    const segEnd = end.getTime() < yearEnd.getTime() ? end : yearEnd;
    if (segEnd.getTime() >= segStart.getTime()) {
      result.set(year, (result.get(year) ?? 0) + computeInclusiveDays(segStart, segEnd));
    }
  }
  return result;
}

export const bookingIdParamsSchema = z.object({
  id: z.string().regex(objectIdRegex, "id deve essere un ObjectId MongoDB valido")
});

export const createBookingBodySchema = z
  .object({
    spaceId: z.string().regex(objectIdRegex, "spaceId deve essere un ObjectId MongoDB valido"),
    startDate: z
      .string()
      .trim()
      .refine((v) => parseStrictUtcDate(v) !== null, {
        message: "startDate deve essere una data valida YYYY-MM-DD"
      }),
    endDate: z
      .string()
      .trim()
      .refine((v) => parseStrictUtcDate(v) !== null, {
        message: "endDate deve essere una data valida YYYY-MM-DD"
      }),
    transienceReason: z
      .string()
      .trim()
      .max(500, "Il motivo di transitorietà non può superare 500 caratteri")
      .optional()
  })
  .superRefine((data, ctx) => {
    const start = parseStrictUtcDate(data.startDate);
    const end = parseStrictUtcDate(data.endDate);
    if (!start || !end) {
      return;
    }

    const now = new Date();
    const todayUtc = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
    );

    if (start.getTime() < todayUtc.getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["startDate"],
        message: "La data di inizio prenotazione non può essere nel passato"
      });
    }

    if (end.getTime() < start.getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: "endDate deve essere successiva o uguale a startDate"
      });
      return;
    }

    const durationDays = computeInclusiveDays(start, end);
    if (durationDays < MIN_BOOKING_DAYS || durationDays > MAX_BOOKING_DAYS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["endDate"],
        message: `La durata dell'affitto flash deve essere compresa tra ${MIN_BOOKING_DAYS} e ${MAX_BOOKING_DAYS} giorni inclusi`
      });
    }
  });

export const cancelBookingBodySchema = z
  .object({
    reason: z
      .string()
      .trim()
      .max(500, "La motivazione di annullamento non può superare 500 caratteri")
      .optional()
  })
  .default({});
