import request from "supertest";
import { createApp } from "../src/app";
import { UserRole } from "../src/constants/roles";
import { SpaceModel, UserModel } from "../src/models";
import { runDeterministicSeed } from "../src/scripts/seed";
import { spaceContractDetailsSchema } from "../src/validators/landlordSpace.validator";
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

describe("TODO 8 — Dati anagrafici e contrattuali estesi nel contratto transitorio", () => {
  const app = createApp();
  const manciSpaceId = "661000000000000000000002";
  const creatorEmail = "creatore.todo8@trentoviva.it";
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
        fullName: "Elena Contratti",
        organizationName: "Studio Contratti S.r.l.",
        role: UserRole.CREATOR
      });
    expect(creatorRes.status).toBe(201);
    creatorToken = creatorRes.body.accessToken;

    const creatorDoc = await UserModel.findOne({ email: creatorEmail }).exec();
    expect(creatorDoc).not.toBeNull();
    creatorUserId = creatorDoc!._id.toString();
  });

  afterAll(async () => {
    await stopInMemoryReplicaSet();
  });

  it("valida spaceContractDetailsSchema rifiutando massimale RC se la polizza non e richiesta", () => {
    const invalid = spaceContractDetailsSchema.safeParse({
      rcInsuranceRequired: false,
      rcInsuranceMinCoverageEur: 500000
    });
    expect(invalid.success).toBe(false);

    const validNoRc = spaceContractDetailsSchema.safeParse({
      rcInsuranceRequired: false,
      rcInsuranceMinCoverageEur: 0,
      securityDepositEur: 250,
      utilitiesIncluded: true
    });
    expect(validNoRc.success).toBe(true);

    const validWithRc = spaceContractDetailsSchema.safeParse({
      cadastralData: "C.C. Trento, P.ed. 120/2, Sub. 4",
      intendedUse: "C/1 — Negozi e botteghe",
      setupHours: "08:00 - 10:00",
      openingHours: "10:00 - 19:30",
      handoverHours: "19:30 - 21:00",
      securityDepositEur: 500,
      rcInsuranceRequired: true,
      rcInsuranceMinCoverageEur: 500000,
      utilitiesIncluded: false,
      cancellationPenaltyPolicy: "Cancellazione gratuita fino a 7 giorni prima"
    });
    expect(validWithRc.success).toBe(true);
  });

  it("applica i default puliti su Space.contractDetails e propaga tutti i dati TODO 8/10 nell'HTML e nella firma SHA-256", async () => {
    const seededSpace = await SpaceModel.findById(manciSpaceId).exec();
    expect(seededSpace).not.toBeNull();
    expect(seededSpace!.contractDetails.securityDepositEur).toBe(0);
    expect(seededSpace!.contractDetails.rcInsuranceRequired).toBe(false);
    expect(seededSpace!.contractDetails.utilitiesIncluded).toBe(true);

    await UserModel.findByIdAndUpdate(seededSpace!.landlordId, {
      $set: {
        vatOrTaxCode: "RSSMRA85M01H501Q",
        vatNumber: "01234567897",
        fiscalAddress: "Via Calepina 10, Trento",
        fiscalCountry: "IT"
      }
    }).exec();

    await UserModel.findByIdAndUpdate(creatorUserId, {
      $set: {
        vatOrTaxCode: "FRRBRC79M45L378K",
        vatNumber: "DE123456789",
        fiscalAddress: "Via Roma 5, Trento",
        fiscalCountry: "IT"
      }
    }).exec();

    await SpaceModel.findByIdAndUpdate(manciSpaceId, {
      $set: {
        contractDetails: {
          cadastralData: "C.C. Trento, P.ed. 120/2, Sub. 4",
          intendedUse: "C/1 — Negozi e botteghe",
          setupHours: "08:00 - 10:00",
          openingHours: "10:00 - 19:30",
          handoverHours: "19:30 - 21:00",
          securityDepositEur: 500,
          rcInsuranceRequired: true,
          rcInsuranceMinCoverageEur: 500000,
          utilitiesIncluded: false,
          cancellationPenaltyPolicy: "Cancellazione gratuita fino a 7 giorni prima"
        }
      }
    }).exec();

    const createRes = await request(app)
      .post("/api/v1/bookings")
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({
        spaceId: manciSpaceId,
        startDate: formatUtcOffsetDays(20),
        endDate: formatUtcOffsetDays(22),
        transienceReason: "  Pop-up store natalizio e lancio collezione artigianale  "
      });
    expect(createRes.status).toBe(201);
    expect(createRes.body.transienceReason).toBe(
      "Pop-up store natalizio e lancio collezione artigianale"
    );

    const bookingId = createRes.body.id as string;
    const contractRes = await request(app)
      .get(`/api/v1/bookings/${bookingId}/contract`)
      .set("Authorization", `Bearer ${creatorToken}`);
    expect(contractRes.status).toBe(200);

    const html = contractRes.body.renderedHtml as string;
    expect(html).toContain("Partita IVA: 01234567897");
    expect(html).toContain("Via Calepina 10, Trento (IT)");
    expect(html).toContain("Partita IVA: DE123456789");
    expect(html).toContain("Via Roma 5, Trento (IT)");
    expect(html).toContain("C.C. Trento, P.ed. 120/2, Sub. 4");
    expect(html).toContain("C/1 — Negozi e botteghe");
    expect(html).toContain("08:00 - 10:00");
    expect(html).toContain("10:00 - 19:30");
    expect(html).toContain("19:30 - 21:00");
    expect(html).toContain("Escluse dal canone");
    expect(html).toContain("Obbligatoria a carico del Conduttore");
    expect(html).toMatch(/500[,.]00/);
    expect(html).toMatch(/500\.?000[,.]00/);
    expect(html).toContain("Cancellazione gratuita fino a 7 giorni prima");
    expect(html).toContain("Pop-up store natalizio e lancio collezione artigianale");

    const acceptRes = await request(app)
      .post(`/api/v1/bookings/${bookingId}/accept`)
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({ accepted: true });
    expect(acceptRes.status).toBe(200);
    expect(acceptRes.body.contract.integrityHash).toMatch(/^[0-9a-f]{64}$/);
    expect(acceptRes.body.contract.renderedHtml).toContain(acceptRes.body.contract.integrityHash);
  });
});