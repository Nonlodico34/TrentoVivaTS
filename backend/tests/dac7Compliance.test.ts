import request from "supertest";
import { createApp } from "../src/app";
import { UserRole } from "../src/constants/roles";
import { UserModel } from "../src/models";
import {
  isValidIban,
  isValidItalianFiscalCode,
  isValidItalianVatNumber,
  isValidVatNumber
} from "../src/utils/fiscalValidators";
import {
  clearInMemoryDatabase,
  startInMemoryReplicaSet,
  stopInMemoryReplicaSet
} from "./helpers/dbTestHelper";

describe("TODO 10 — Dati minimi e validazione per rendicontazione DAC7", () => {
  const app = createApp();

  beforeAll(async () => {
    await startInMemoryReplicaSet();
  });

  beforeEach(async () => {
    await clearInMemoryDatabase();
  });

  afterAll(async () => {
    await stopInMemoryReplicaSet();
  });

  it("valida P.IVA italiana/UE, Codice Fiscale italiano e IBAN ISO 13616 MOD 97-10", () => {
    // P.IVA italiana
    expect(isValidItalianVatNumber("01234567897")).toBe(true);
    expect(isValidItalianVatNumber("IT 01234567897")).toBe(true);
    expect(isValidItalianVatNumber("01234567890")).toBe(false);
    expect(isValidItalianVatNumber("00000000000")).toBe(false);
    expect(isValidVatNumber("DE123456789")).toBe(true);
    expect(isValidVatNumber("X")).toBe(false);

    // Codice Fiscale italiano (esempio con carattere di controllo esatto)
    expect(isValidItalianFiscalCode("RSSMRA85M01H501Q")).toBe(true);
    expect(isValidItalianFiscalCode("RSSMRA85M01H501A")).toBe(false);

    // IBAN
    expect(isValidIban("IT60 X054 2811 1010 0000 0123 456")).toBe(true);
    expect(isValidIban("IT61X0542811101000000123456")).toBe(false);
    expect(isValidIban("IT60X054281110100000012345")).toBe(false); // lunghezza errata per IT
    expect(isValidIban("DE89370400440532013000")).toBe(true);
  });

  it("salva, valida, protegge in privacy e anonimizza via GDPR i dati DAC7 del locatore", async () => {
    const registerRes = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "locatore.dac7@trentoviva.it",
        password: "Password123!",
        fullName: "Mario Rossi",
        role: UserRole.LANDLORD,
        phone: "+39 0461 123456",
        vatOrTaxCode: "RSSMRA85M01H501Q"
      });
    expect(registerRes.status).toBe(201);
    const token = registerRes.body.accessToken as string;
    const userId = registerRes.body.user.id as string;
    // Il login/registrazione non espone l'IBAN
    expect(registerRes.body.user.iban).toBeUndefined();

    // 1. Profilo iniziale incompleto ai fini DAC7
    const initialMe = await request(app)
      .get("/api/v1/users/me")
      .set("Authorization", `Bearer ${token}`);
    expect(initialMe.status).toBe(200);
    expect(initialMe.body.dac7Compliance.isComplete).toBe(false);
    expect(initialMe.body.dac7Compliance.missingFields).toEqual(
      expect.arrayContaining(["fiscalAddress", "iban"])
    );

    // 2. Rifiuta IBAN, P.IVA, codice paese o indirizzo non validi -> 400
    const badIban = await request(app)
      .patch("/api/v1/users/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ iban: "IT61X0542811101000000123456" });
    expect(badIban.status).toBe(400);

    const badVat = await request(app)
      .patch("/api/v1/users/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ vatNumber: "IT01234567890" });
    expect(badVat.status).toBe(400);

    const badCountry = await request(app)
      .patch("/api/v1/users/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ fiscalCountry: "ITA" });
    expect(badCountry.status).toBe(400);

    const badAddress = await request(app)
      .patch("/api/v1/users/me")
      .set("Authorization", `Bearer ${token}`)
      .send({ fiscalAddress: "Via" });
    expect(badAddress.status).toBe(400);

    // 3. Aggiornamento valido -> dac7Compliance completo e normalizzato
    const updatedMe = await request(app)
      .patch("/api/v1/users/me")
      .set("Authorization", `Bearer ${token}`)
      .send({
        vatNumber: "01234567897",
        fiscalAddress: "Via Belenzani 20, 38122 Trento (TN)",
        fiscalCountry: "it",
        iban: "it60 x054 2811 1010 0000 0123 456"
      });
    expect(updatedMe.status).toBe(200);
    expect(updatedMe.body.vatNumber).toBe("IT01234567897");
    expect(updatedMe.body.fiscalCountry).toBe("IT");
    expect(updatedMe.body.fiscalAddress).toBe("Via Belenzani 20, 38122 Trento (TN)");
    expect(updatedMe.body.iban).toBe("IT60X0542811101000000123456");
    expect(updatedMe.body.dac7Compliance).toEqual({
      isComplete: true,
      missingFields: [],
      warnings: []
    });

    // 4. Privacy by Design: profilo pubblico e login NON espongono campi DAC7 / IBAN
    const publicRes = await request(app).get(`/api/v1/users/${userId}/public`);
    expect(publicRes.status).toBe(200);
    expect(publicRes.body.vatNumber).toBeUndefined();
    expect(publicRes.body.fiscalAddress).toBeUndefined();
    expect(publicRes.body.fiscalCountry).toBeUndefined();
    expect(publicRes.body.iban).toBeUndefined();
    expect(publicRes.body.dac7Compliance).toBeUndefined();

    const loginRes = await request(app)
      .post("/api/v1/auth/login")
      .send({ email: "locatore.dac7@trentoviva.it", password: "Password123!" });
    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.iban).toBeUndefined();

    // 5. select: false effettivo su UserModel
    const rawUser = await UserModel.findById(userId).exec();
    expect(rawUser?.iban).toBeUndefined();

    // 6. Cancellazione GDPR rimuove tutti i campi DAC7
    const delRes = await request(app)
      .delete("/api/v1/users/me")
      .set("Authorization", `Bearer ${token}`);
    expect(delRes.status).toBe(200);

    const afterGdpr = await UserModel.findById(userId).select("+iban").exec();
    expect(afterGdpr?.isAnonymized).toBe(true);
    expect(afterGdpr?.vatNumber).toBeUndefined();
    expect(afterGdpr?.fiscalAddress).toBeUndefined();
    expect(afterGdpr?.fiscalCountry).toBeUndefined();
    expect(afterGdpr?.iban).toBeUndefined();
  });
});