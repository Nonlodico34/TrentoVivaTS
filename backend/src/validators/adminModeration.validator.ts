import { z } from "zod";
import { SpaceStatus } from "../constants/statuses";

const optionalReasonSchema = z.preprocess((val) => {
  if (typeof val !== "string") return undefined;
  const trimmed = val.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}, z.string().max(500, "La motivazione può contenere al massimo 500 caratteri").optional());

export const moderationIdParamsSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, "id deve essere un ObjectId MongoDB valido")
});

export const updateSpaceModerationStatusSchema = z.object({
  status: z.enum([SpaceStatus.FREE, SpaceStatus.SUSPENDED]),
  reason: optionalReasonSchema
});

export const updateEventModerationVisibilitySchema = z.object({
  isPublished: z.boolean(),
  reason: optionalReasonSchema
});

export const deleteModerationBodySchema = z.object({
  reason: optionalReasonSchema
});