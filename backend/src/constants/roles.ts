export enum UserRole {
  CITIZEN = "CITIZEN",
  CREATOR = "CREATOR",
  LANDLORD = "LANDLORD",
  ADMIN = "ADMIN",
  PUBLIC_ENTITY = "PUBLIC_ENTITY"
}

export const ALL_USER_ROLES = Object.values(UserRole);
