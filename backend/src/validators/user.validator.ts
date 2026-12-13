import { z } from "zod";
import { ALL_USER_ROLES, UserRole } from "../constants/roles";

const roleEnum = z.enum(ALL_USER_ROLES as [UserRole, ...UserRole[]]);

export const updateMyProfileBodySchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(30).optional(),
  avatarUrl: z.string().trim().url("avatarUrl deve essere un URL valido").optional(),
  bio: z.string().trim().max(500).optional(),
  organizationName: z.string().trim().max(150).optional(),
  vatOrTaxCode: z.string().trim().max(32).optional(),
  preferredCategories: z.array(z.string().trim().min(1)).optional(),
  addRoles: z.array(roleEnum).min(1).optional()
});

export const publicUserIdParamsSchema = z.object({
  id: z.string().regex(/^[0-9a-fA-F]{24}$/, "id utente non valido")
});

export const favoriteEventIdParamsSchema = z.object({
  eventId: z.string().regex(/^[0-9a-fA-F]{24}$/, "eventId non valido")
});

export type UpdateMyProfileBodyInput = z.infer<typeof updateMyProfileBodySchema>;
