import express from "express";
import request from "supertest";
import { z } from "zod";
import { createApp } from "../src/app";
import { globalErrorHandler } from "../src/middlewares/globalErrorHandler";
import { validateRequest } from "../src/middlewares/validateRequest";

describe("GlobalErrorHandler, Zod Validation & Swagger UI (Epica 0.3)", () => {
  it("restituisce ErrorResponse uniforme 404 per rotte inesistenti", async () => {
    const app = createApp();
    const res = await request(app).get("/api/v1/non-esiste");

    expect(res.status).toBe(404);
    expect(res.body.statusCode).toBe(404);
    expect(res.body.code).toBe("NOT_FOUND");
    expect(res.body.path).toBe("/api/v1/non-esiste");
    expect(typeof res.body.timestamp).toBe("string");
  });

  it("valida payload con Zod e serializza dettagli campo in ErrorResponse 400", async () => {
    const testApp = express();
    testApp.use(express.json());
    testApp.post(
      "/test-validation",
      validateRequest({
        body: z.object({
          days: z.number().int().min(1).max(30)
        })
      }),
      (_req, res) => {
        res.status(200).json({ ok: true });
      }
    );
    testApp.use(globalErrorHandler);

    const res = await request(testApp).post("/test-validation").send({ days: 45 });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("VALIDATION_ERROR");
    expect(res.body.details[0].field).toBe("days");
  });

  it("espone la specifica OpenAPI 3 su /api-docs.json e la UI su /api-docs/", async () => {
    const app = createApp();

    const jsonRes = await request(app).get("/api-docs.json");
    expect(jsonRes.status).toBe(200);
    expect(jsonRes.body.openapi).toBe("3.0.3");
    expect(jsonRes.body.info.title).toBe("Trento Viva REST API");

    const uiRes = await request(app).get("/api-docs/");
    expect(uiRes.status).toBe(200);
    expect(uiRes.text).toContain("id=\"swagger-ui\"");
  });
});

