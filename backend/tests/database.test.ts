import mongoose from "mongoose";
import request from "supertest";
import { createApp } from "../src/app";
import { getDatabaseStatus, supportsTransactions } from "../src/config/database";
import { startInMemoryReplicaSet, stopInMemoryReplicaSet } from "./helpers/dbTestHelper";

describe("MongoDB Replica Set & ACID Transactions (Epica 0.2)", () => {
  beforeAll(async () => {
    await startInMemoryReplicaSet();
  }, 30000);

  afterAll(async () => {
    await stopInMemoryReplicaSet();
  });

  it("connette Mongoose a un Replica Set e supporta le sessioni transazionali ACID", async () => {
    expect(getDatabaseStatus()).toBe("connected");
    const hasTx = await supportsTransactions();
    expect(hasTx).toBe(true);

    const session = await mongoose.startSession();
    session.startTransaction();
    await session.abortTransaction();
    await session.endSession();
  });

  it("GET /health riporta database connected quando MongoDB è attivo", async () => {
    const app = createApp();
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.database).toBe("connected");
  });
});
