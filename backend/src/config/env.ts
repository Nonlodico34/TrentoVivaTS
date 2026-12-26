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
}

export const env: AppEnv = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  port: Number(process.env.PORT) || 3000,
  mongodbUri:
    process.env.MONGODB_URI ?? "mongodb://127.0.0.1:27017/trentoviva?replicaSet=rs0",
  jwtSecret: process.env.JWT_SECRET ?? "change_me_in_development_min_32_chars",
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "1d",
  googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
  corsOrigin: process.env.CORS_ORIGIN ?? ""
};
