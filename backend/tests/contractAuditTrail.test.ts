import mongoose from "mongoose";
import request from "supertest";
import { createApp } from "../src/app";
import { UserRole } from "../src/constants/roles";
import { ContractModel, UserModel } from "../src/models";
import { runDeterministicSeed } from "../src/scripts/seed";
import {
  clearInMemoryDatabase,
  startInMemoryReplicaSet,
  stopInMemoryReplicaSet
} from "./helpers/dbTestHelper";

function formatUtcOffsetDays(offsetDays: number): string {
  const now = new Date();
  const dt = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + offsetDays)
  );
  return dt.toISOString().slice(0, 10);
}

describe("ContractModel — audit trail immutabile della firma elettronica (TODO 7)", () => {
  const app = createApp();
  const manciSpaceId = "661000000000000000000002";
  const creatorEmail = "creatore.audit@trentoviva.it";
  let creatorToken = "";
  let creatorUserId = "";

  beforeAll(async () => {
    await startInMemoryReplicaSet();
  });

  beforeEach(async () => {
    await clearInMemoryDatabase();
    await runDeterministicSeed();

    const creatorRes = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: creatorEmail,
        password: "Password123!",
        fullName: "Giulia Audit",
        organizationName: "Atelier Audit S.r.l.",
        role: UserRole.CREATOR
      });
    expect(creatorRes.status).toBe(201);
    creatorToken = creatorRes.body.accessToken;

    const userDoc = await UserModel.findOne({ email: creatorEmail }).exec();
    expect(userDoc).not.toBeNull();
    creatorUserId = userDoc!._id.toString();
  });

  afterAll(async () => {
    await stopInMemoryReplicaSet();
  });

  it("persiste signedByUserId, signerIp e integrityHash SHA-256 in modo immutabile alla firma", async () => {
    const startDate = formatUtcOffsetDays(14);
    const endDate = formatUtcOffsetDays(16);

    const createRes = await request(app)
      .post("/api/v1/bookings")
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({ spaceId: manciSpaceId, startDate, endDate });
    expect(createRes.status).toBe(201);
    const bookingId = createRes.body.id as string;

    // 1. Contratto non ancora firmato: assenza metadati di firma
    const unsignedRes = await request(app)
      .get(`/api/v1/bookings/${bookingId}/contract`)
      .set("Authorization", `Bearer ${creatorToken}`);
    expect(unsignedRes.status).toBe(200);
    expect(unsignedRes.body.isSigned).toBe(false);
    expect(unsignedRes.body.signedByUserId).toBeUndefined();
    expect(unsignedRes.body.integrityHash).toBeUndefined();

    // 2. Firma: salva digest SHA-256, ID utente e IP
    const acceptRes = await request(app)
      .post(`/api/v1/bookings/${bookingId}/accept`)
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({ accepted: true });
    expect(acceptRes.status).toBe(200);

    const signedContract = acceptRes.body.contract;
    expect(signedContract.isSigned).toBe(true);
    expect(signedContract.signedAt).toBeTruthy();
    expect(signedContract.signedByUserId).toBe(creatorUserId);
    expect(signedContract.signerIp).toBeTruthy();
    expect(signedContract.integrityHash).toMatch(/^[0-9a-f]{64}$/);
    expect(signedContract.renderedHtml).toContain(signedContract.integrityHash);

    // 3. Persistenza effettiva su MongoDB
    const stored = await ContractModel.findOne({ bookingId }).exec();
    expect(stored).not.toBeNull();
    expect(stored!.isSigned).toBe(true);
    expect(stored!.signedByUserId?.toString()).toBe(creatorUserId);
    expect(stored!.signerIp).toBe(signedContract.signerIp);
    expect(stored!.integrityHash).toBe(signedContract.integrityHash);

    // 4. Rilettura via API + download HTML restituiscono lo stesso audit trail
    const reloadedRes = await request(app)
      .get(`/api/v1/bookings/${bookingId}/contract`)
      .set("Authorization", `Bearer ${creatorToken}`);
    expect(reloadedRes.status).toBe(200);
    expect(reloadedRes.body.integrityHash).toBe(signedContract.integrityHash);
    expect(reloadedRes.body.signedByUserId).toBe(creatorUserId);
    expect(reloadedRes.body.signerIp).toBe(signedContract.signerIp);

    const htmlRes = await request(app)
      .get(`/api/v1/bookings/${bookingId}/contract/download?format=html`)
      .set("Authorization", `Bearer ${creatorToken}`);
    expect(htmlRes.status).toBe(200);
    expect(htmlRes.text).toContain(signedContract.integrityHash);

    // 5. Idempotenza: una seconda accettazione non altera l'audit trail
    const secondAcceptRes = await request(app)
      .post(`/api/v1/bookings/${bookingId}/accept`)
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({ accepted: true });
    expect(secondAcceptRes.status).toBe(200);
    expect(secondAcceptRes.body.contract.signedAt).toBe(signedContract.signedAt);
    expect(secondAcceptRes.body.contract.signedByUserId).toBe(creatorUserId);
    expect(secondAcceptRes.body.contract.integrityHash).toBe(signedContract.integrityHash);

    // 6. Immutabilità a livello di schema Mongoose sui campi di audit dopo la firma
    const mutateCases: Array<(doc: NonNullable<typeof stored>) => void> = [
      (doc) => {
        doc.integrityHash = "0".repeat(64);
      },
      (doc) => {
        doc.signedByUserId = new mongoose.Types.ObjectId();
      },
      (doc) => {
        doc.signerIp = "198.51.100.99";
      },
      (doc) => {
        doc.signedAt = new Date("2020-01-01T00:00:00.000Z");
      },
      (doc) => {
        doc.isSigned = false;
      },
      (doc) => {
        doc.renderedHtml = "<html>manomesso</html>";
      }
    ];

    for (const mutate of mutateCases) {
      const fresh = await ContractModel.findById(stored!._id).exec();
      expect(fresh).not.toBeNull();
      mutate(fresh!);
      await expect(fresh!.save()).rejects.toThrow(/Impossibile modificare i campi di audit/);
    }

    // 7. I campi non di audit (es. contractNumber) restano aggiornabili
    const freshForUpdate = await ContractModel.findById(signedContract.id).exec();
    expect(freshForUpdate).not.toBeNull();
    const nextContractNumber = `${freshForUpdate!.contractNumber}-REV`;
    freshForUpdate!.contractNumber = nextContractNumber;
    await freshForUpdate!.save();
    const updatedContract = await ContractModel.findById(signedContract.id).exec();
    expect(updatedContract!.contractNumber).toBe(nextContractNumber);
  });
});