export enum UserRole {
  CITIZEN = "CITIZEN",
  CREATOR = "CREATOR",
  LANDLORD = "LANDLORD",
  ADMIN = "ADMIN",
  PUBLIC_ENTITY = "PUBLIC_ENTITY"
}

export const ALL_USER_ROLES = Object.values(UserRole);

export const RESTRICTED_ROLES: ReadonlySet<UserRole> = new Set([
  UserRole.ADMIN,
  UserRole.PUBLIC_ENTITY
]);

export const OPERATIONAL_ROLES: ReadonlySet<UserRole> = new Set([
  UserRole.CREATOR,
  UserRole.LANDLORD
]);

export function hasRestrictedRole(roles: readonly UserRole[]): boolean {
  return roles.some((role) => RESTRICTED_ROLES.has(role));
}

export function hasOperationalRole(roles: readonly UserRole[]): boolean {
  return roles.some((role) => OPERATIONAL_ROLES.has(role));
}
