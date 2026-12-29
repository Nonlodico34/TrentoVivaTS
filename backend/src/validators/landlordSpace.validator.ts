import { z } from "zod";

const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const geoPointSchema = z.object({
  type: z.literal("Point"),
  coordinates: z
    .tuple([
      z.number().finite().min(-180).max(180),
      z.number().finite().min(-90).max(90)
    ])
});

export const unavailablePeriodItemSchema = z
  .object({
    startDate: z.string().regex(isoDateRegex, "Data inizio non valida (YYYY-MM-DD)"),
    endDate: z.string().regex(isoDateRegex, "Data fine non valida (YYYY-MM-DD)"),
    reason: z.string().trim().max(200).optional()
  })
  .refine((v) => v.startDate <= v.endDate, {
    message: "startDate deve essere precedente o uguale a endDate",
    path: ["startDate"]
  });

export const createLandlordSpaceSchema = z.object({
  title: z.string().trim().min(4, "Il titolo deve avere almeno 4 caratteri").max(140),
  description: z.string().trim().min(10, "La descrizione deve avere almeno 10 caratteri").max(2000),
  category: z.string().trim().min(2, "Categoria obbligatoria").max(60),
  address: z.string().trim().min(5, "Indirizzo obbligatorio").max(250),
  district: z.string().trim().min(2).max(100).optional(),
  location: geoPointSchema.optional(),
  areaSqm: z.number().finite().min(5, "La superficie minima è 5 mq"),
  dailyRateEur: z.number().finite().min(1, "La tariffa giornaliera minima è 1 EUR"),
  amenities: z.array(z.string().trim().min(1).max(80)).max(25).optional(),
  unavailablePeriods: z.array(unavailablePeriodItemSchema).max(50).optional()
});

export const updateLandlordSpaceSchema = z.object({
  title: z.string().trim().min(4, "Il titolo deve avere almeno 4 caratteri").max(140).optional(),
  description: z.string().trim().min(10, "La descrizione deve avere almeno 10 caratteri").max(2000).optional(),
  category: z.string().trim().min(2).max(60).optional(),
  address: z.string().trim().min(5).max(250).optional(),
  district: z.string().trim().min(2).max(100).optional(),
  location: geoPointSchema.optional(),
  areaSqm: z.number().finite().min(5).optional(),
  dailyRateEur: z.number().finite().min(1).optional(),
  amenities: z.array(z.string().trim().min(1).max(80)).max(25).optional()
});

export const setUnavailablePeriodsSchema = z.object({
  unavailablePeriods: z.array(unavailablePeriodItemSchema).max(50)
});

export const landlordSpaceIdParamsSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, "id locale non valido")
});

export const geocodeAddressSchema = z.object({
  address: z.string().trim().min(5, "Inserisci almeno 5 caratteri per l'indirizzo").max(250),
  district: z.string().trim().min(2).max(100).optional()
});

export const landlordMediaParamsSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, "id locale non valido"),
  mediaId: z.string().regex(/^[0-9a-fA-F]{24}$/, "id allegato non valido")
});
