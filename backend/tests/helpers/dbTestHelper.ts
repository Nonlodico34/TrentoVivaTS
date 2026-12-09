import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import { connectDatabase, disconnectDatabase } from "../../src/config/database";

let replSet: MongoMemoryReplSet | null = null;

export async function startInMemoryReplicaSet(): Promise<string> {
  replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" }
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
