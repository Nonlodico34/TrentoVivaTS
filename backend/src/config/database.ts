import mongoose from "mongoose";
import "../models";
import { env } from "./env";

export async function connectDatabase(uri: string = env.mongodbUri): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) {
    return mongoose;
  }
  mongoose.set("strictQuery", true);
  const conn = await mongoose.connect(uri, {
    serverSelectionTimeoutMS: 5000
  });
  await ensureDatabaseIndexes();
  return conn;
}

export async function ensureDatabaseIndexes(): Promise<void> {
  const models = Object.values(mongoose.models);
  await Promise.all(models.map((model) => model.createIndexes()));
}

export async function disconnectDatabase(): Promise<void> {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
}

export function getDatabaseStatus(): "disconnected" | "connected" | "connecting" | "disconnecting" {
  switch (mongoose.connection.readyState) {
    case 1:
      return "connected";
    case 2:
      return "connecting";
    case 3:
      return "disconnecting";
    default:
      return "disconnected";
  }
}

export async function supportsTransactions(): Promise<boolean> {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return false;
  }
  const admin = mongoose.connection.db.admin();
  const hello = await admin.command({ hello: 1 });
  return Boolean(hello.setName || hello.msg === "isdbgrid");
}
