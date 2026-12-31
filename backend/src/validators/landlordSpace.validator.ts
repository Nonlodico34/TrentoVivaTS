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

export const spaceContractDetailsSchema = z
  .object({
    cadastralData: z.string().trim().max(200).optional(),
    intendedUse: z.string().trim().max(150).optional(),
    setupHours: z.string().trim().max(120).optional(),
    openingHours: z.string().trim().max(120).optional(),
    handoverHours: z.string().trim().max(120).optional(),
    securityDepositEur: z.number().finite().min(0).max(100000).optional(),
    rcInsuranceRequired: z.boolean().optional(),
    rcInsuranceMinCoverageEur: z.number().finite().min(0).max(10000000).optional(),
    utilitiesIncluded: z.boolean().optional(),
    cancellationPenaltyPolicy: z.string().trim().max(500).optional()
  })
  .superRefine((v, ctx) => {
    if (
      v.rcInsuranceRequired === false &&
      v.rcInsuranceMinCoverageEur !== undefined &&
      v.rcInsuranceMinCoverageEur > 0
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["rcInsuranceMinCoverageEur"],
        message: "Il massimale RC va indicato solo quando la polizza RC è richiesta"
      });
    }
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
  contractDetails: spaceContractDetailsSchema.optional(),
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
  amenities: z.array(z.string().trim().min(1).max(80)).max(25).optional(),
  contractDetails: spaceContractDetailsSchema.optional()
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

export const reorderSpacePhotosSchema = z.object({
  mediaIds: z.array(z.string().regex(/^[0-9a-fA-F]{24}$/, "mediaId non valido")).max(5, "Massimo 5 foto consentite")
});
