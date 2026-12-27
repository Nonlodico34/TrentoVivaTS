const DEFAULT_LOCALE = "it-IT";

const dateOnlyFormatter = new Intl.DateTimeFormat(DEFAULT_LOCALE, {
  day: "2-digit",
  month: "2-digit",
  year: "numeric"
});

const dateTimeFormatter = new Intl.DateTimeFormat(DEFAULT_LOCALE, {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit"
});

function parseDateSafe(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  const trimmed = value.trim();
  if (!trimmed) return null;

  // Gestisce YYYY-MM-DD senza shift di fuso orario
  const isoDateMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (isoDateMatch) {
    const [, y, m, d] = isoDateMatch;
    const parsed = new Date(Number(y), Number(m) - 1, Number(d));
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

/**
 * Formatta una data in formato europeo/italiano (es. 27/12/2026).
 */
export function formatDate(value: string | Date | null | undefined): string {
  const date = parseDateSafe(value);
  if (!date) return typeof value === "string" ? value : "";
  return dateOnlyFormatter.format(date);
}

/**
 * Formatta un intervallo di date in formato europeo/italiano (es. 27/12/2026 → 03/01/2027).
 */
export function formatDateRange(
  start: string | Date | null | undefined,
  end: string | Date | null | undefined,
  separator = " → "
): string {
  const startStr = formatDate(start);
  const endStr = formatDate(end);
  if (!startStr) return endStr;
  if (!endStr || startStr === endStr) return startStr;
  return `${startStr}${separator}${endStr}`;
}

/**
 * Formatta data e ora in formato europeo/italiano (es. 27/12/2026, 16:34).
 */
export function formatDateTime(value: string | Date | null | undefined): string {
  const date = parseDateSafe(value);
  if (!date) return typeof value === "string" ? value : "";
  return dateTimeFormatter.format(date);
}