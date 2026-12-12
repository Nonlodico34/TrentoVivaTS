import { z } from "zod";
import { ALL_USER_ROLES, UserRole } from "../constants/roles";

const passwordPolicy = z
  .string({ required_error: "La password è obbligatoria" })
  .min(8, "La password deve contenere almeno 8 caratteri")
  .max(128, "La password non può superare 128 caratteri")
  .regex(/[A-Z]/, "La password deve contenere almeno una lettera maiuscola")
  .regex(/[a-z]/, "La password deve contenere almeno una lettera minuscola")
  .regex(/[0-9]/, "La password deve contenere almeno un numero");

const roleEnum = z.enum(ALL_USER_ROLES as [UserRole, ...UserRole[]]);

export const registerBodySchema = z.object({
  email: z.string().trim().email("Indirizzo email non valido").max(254),
  password: passwordPolicy,
  fullName: z.string().trim().min(2, "Il nome completo deve avere almeno 2 caratteri").max(120),
  role: roleEnum.optional(),
  roles: z.array(roleEnum).min(1).optional(),
  phone: z.string().trim().max(30).optional(),
  organizationName: z.string().trim().max(150).optional(),
  vatOrTaxCode: z.string().trim().max(32).optional(),
  preferredCategories: z.array(z.string().trim().min(1)).optional()
});

export const loginBodySchema = z.object({
  email: z.string().trim().email("Indirizzo email non valido"),
  password: z.string().min(1, "La password è obbligatoria")
});

export const refreshBodySchema = z.object({
  refreshToken: z.string().min(1, "Il refreshToken è obbligatorio")
});

export const forgotPasswordBodySchema = z.object({
  email: z.string().trim().email("Indirizzo email non valido")
});

export const resetPasswordBodySchema = z.object({
  token: z.string().min(1, "Il token di reset è obbligatorio"),
  newPassword: passwordPolicy
});

export type RegisterBodyInput = z.infer<typeof registerBodySchema>;
export type LoginBodyInput = z.infer<typeof loginBodySchema>;
export type RefreshBodyInput = z.infer<typeof refreshBodySchema>;
export type ForgotPasswordBodyInput = z.infer<typeof forgotPasswordBodySchema>;
export type ResetPasswordBodyInput = z.infer<typeof resetPasswordBodySchema>;
export const googleAuthBodySchema = z.object({
  idToken: z.string().trim().min(1, "L'ID token Google è obbligatorio"),
  role: roleEnum.optional(),
  roles: z.array(roleEnum).min(1).optional()
});

export type GoogleAuthBodyInput = z.infer<typeof googleAuthBodySchema>;