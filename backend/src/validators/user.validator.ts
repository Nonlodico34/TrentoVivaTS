import { z } from "zod";
import { ALL_USER_ROLES, UserRole } from "../constants/roles";

const roleEnum = z.enum(ALL_USER_ROLES as [UserRole, ...UserRole[]]);

function isValidHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

const avatarUrlSchema = z
  .union([
    z.null(),
    z
      .string()
      .trim()
      .max(2048, "avatarUrl non può superare 2048 caratteri")
      .refine((val) => val === "" || isValidHttpUrl(val), {
        message: "avatarUrl deve essere un URL http:// o https:// valido"
      })
  ])
  .optional();

export const updateMyProfileBodySchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  phone: z.string().trim().max(30).optional(),
  avatarUrl: avatarUrlSchema,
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
