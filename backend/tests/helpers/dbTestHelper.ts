import fs from "node:fs";
import path from "node:path";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import { connectDatabase, disconnectDatabase } from "../../src/config/database";

let replSet: MongoMemoryReplSet | null = null;

function resolveBinaryConfig(): { systemBinary?: string; version: string; downloadDir: string } {
  const version = "7.0.24";
  const projectCacheDir = path.resolve(__dirname, "../../node_modules/.cache/mongodb-memory-server");
  const localExe = path.join(projectCacheDir, `mongod-x64-win32-${version}.exe`);
  const envBinary = process.env.MONGOMS_SYSTEM_BINARY?.trim();

  if (envBinary && fs.existsSync(envBinary)) {
    return { systemBinary: envBinary, version, downloadDir: projectCacheDir };
  }
  if (fs.existsSync(localExe)) {
    return { systemBinary: localExe, version, downloadDir: projectCacheDir };
  }
  return { version, downloadDir: projectCacheDir };
}

export async function startInMemoryReplicaSet(): Promise<string> {
  const binary = resolveBinaryConfig();
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" },
    binary
  });
  const uri = replSet.getUri("trentoviva_test");
  await connectDatabase(uri);
  return uri;
}

export async function clearInMemoryDatabase(): Promise<void> {
  const collections = mongoose.connection.collections;
  for (const key of Object.keys(collections)) {
    await collections[key].deleteMany({});
  }
}

export async function stopInMemoryReplicaSet(): Promise<void> {
  await disconnectDatabase();
  if (replSet) {
    await replSet.stop();
    replSet = null;
  }
}
