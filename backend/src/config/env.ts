import dotenv from "dotenv";
import path from "node:path";

dotenv.config({ path: path.resolve(__dirname, "../../../.env") });

export interface AppEnv {
  nodeEnv: string;
  port: number;
  mongodbUri: string;
  jwtSecret: string;
  jwtExpiresIn: string;
  googleClientId: string;
  corsOrigin: string;
  stripeSecretKey: string;
  stripePublishableKey: string;
  stripeWebhookSecret: string;
  frontendUrl: string;
  geocodingBaseUrl: string;
  geocodingUserAgent: string;
  allowSimulatedPasswordReset: boolean;
}

const defaultFrontendUrl =
  process.env.CORS_ORIGIN?.split(",")[0]?.trim() || "http://localhost:5173";

export const env: AppEnv = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: Number(process.env.PORT) || 3000,
  mongodbUri:
    process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017/trentoviva?replicaSet=rs0",
  jwtSecret: process.env.JWT_SECRET ?? "change_me_in_development_min_32_chars",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "1d",
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
  corsOrigin: process.env.CORS_ORIGIN ?? "",
  stripeSecretKey: process.env.STRIPE_SECRET_KEY ?? "",
  stripePublishableKey: process.env.STRIPE_PUBLISHABLE_KEY ?? "",
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET ?? "",
  frontendUrl: (process.env.FRONTEND_URL?.trim() || defaultFrontendUrl).replace(/\/+$/, ""),
  geocodingBaseUrl: (
    process.env.GEOCODING_BASE_URL?.trim() || "https://nominatim.openstreetmap.org"
  ).replace(/\/+$/, ""),
  geocodingUserAgent:
    process.env.GEOCODING_USER_AGENT?.trim() || "TrentoViva/1.0 (civic-popup-platform)",
  allowSimulatedPasswordReset: process.env.ALLOW_SIMULATED_PASSWORD_RESET !== "false"
};