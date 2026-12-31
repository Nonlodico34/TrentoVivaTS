import { z } from "zod";

const isoDateOnlyRegex = /^\d{4}-\d{2}-\d{2}$/;

function isValidIsoDate(raw: string): boolean {
  if (!isoDateOnlyRegex.test(raw)) return false;
  const parsed = new Date(`${raw}T00:00:00.000Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === raw;
}

function isSafeCoverImageUrl(raw: string): boolean {
  if (raw === "") return true;
  if (raw.startsWith("/uploads/events/")) return !raw.includes("..");
  try {
    const parsed = new URL(raw);
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

export const adminEventIdParamsSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, "id deve essere un ObjectId MongoDB valido")
});

const coverImageUrlSchema = z
  .string()
  .trim()
  .max(500, "URL immagine massimo 500 caratteri")
  .refine(isSafeCoverImageUrl, {
    message: "Inserisci un URL valido (http/https) oppure carica un'immagine dal dispositivo"
  });

const imageUrlsSchema = z
  .array(coverImageUrlSchema.refine((v) => v.length > 0, { message: "URL immagine vuoto non valido" }))
  .max(5, "Massimo 5 immagini consentite");

export const reorderAdminEventImagesBodySchema = z.object({
  imageUrls: imageUrlsSchema
});

export const deleteAdminEventImageBodySchema = z.object({
  imageUrl: coverImageUrlSchema.refine((v) => v.length > 0, { message: "URL immagine obbligatorio" })
});

export const createAdminEventBodySchema = z.object({
  title: z.string().trim().min(3, "Titolo minimo 3 caratteri").max(140, "Titolo massimo 140 caratteri"),
  description: z.string().trim().min(10, "Descrizione minimo 10 caratteri").max(2000, "Descrizione massimo 2000 caratteri"),
  category: z.string().trim().min(2, "Categoria obbligatoria").max(80),
  openingHours: z.string().trim().min(3, "Orari obbligatori").max(120),
  address: z.string().trim().min(5, "Indirizzo minimo 5 caratteri").max(240),
  district: z.string().trim().min(2, "Quartiere obbligatorio").max(100),
  startDate: z.string().trim().refine(isValidIsoDate, { message: "Data di inizio non valida (YYYY-MM-DD)" }),
  endDate: z.string().trim().refine(isValidIsoDate, { message: "Data di fine non valida (YYYY-MM-DD)" }),
  coverImageUrl: coverImageUrlSchema.optional(),
  imageUrls: imageUrlsSchema.optional(),
  organizerName: z.string().trim().max(140).optional(),
  venueName: z.string().trim().max(140).optional(),
  isPublished: z.boolean().optional()
});

export const updateAdminEventBodySchema = z
  .object({
    title: z.string().trim().min(3).max(140).optional(),
    description: z.string().trim().min(10).max(2000).optional(),
    category: z.string().trim().min(2).max(80).optional(),
    openingHours: z.string().trim().min(3).max(120).optional(),
    address: z.string().trim().min(5).max(240).optional(),
    district: z.string().trim().min(2).max(100).optional(),
    startDate: z.string().trim().refine(isValidIsoDate, { message: "Data di inizio non valida (YYYY-MM-DD)" }).optional(),
    endDate: z.string().trim().refine(isValidIsoDate, { message: "Data di fine non valida (YYYY-MM-DD)" }).optional(),
    coverImageUrl: coverImageUrlSchema.nullable().optional(),
    imageUrls: imageUrlsSchema.optional(),
    organizerName: z.string().trim().max(140).nullable().optional(),
    venueName: z.string().trim().max(140).nullable().optional(),
    isPublished: z.boolean().optional()
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "Specifica almeno un campo da aggiornare"
  });