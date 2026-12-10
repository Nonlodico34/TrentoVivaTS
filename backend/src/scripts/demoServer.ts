import { MongoMemoryReplSet } from "mongodb-memory-server";
import dotenv from "dotenv";

dotenv.config();

async function bootDemo(): Promise<void> {
  const replSet = await MongoMemoryReplSet.create({
    replSet: { count: 1, storageEngine: "wiredTiger" }
  });
  const uri = replSet.getUri("trentoviva_demo");
  process.env.MONGODB_URI = uri;
  process.env.PORT = process.env.PORT || "3000";

  const { connectDatabase } = await import("../config/database");
  const { runDeterministicSeed } = await import("./seed");
  const { createApp } = await import("../app");

  await connectDatabase(uri);
  await runDeterministicSeed();

  const app = createApp();
  const port = Number(process.env.PORT);
  app.listen(port, () => {
    console.log(`[TrentoViva Demo] Backend + MongoDB In-Memory + Seed attivi su http://localhost:${port}`);
    console.log(`[TrentoViva Demo] Swagger UI disponibile su http://localhost:${port}/api-docs/`);
  });
}

void bootDemo();
