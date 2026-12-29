import request from "supertest";
import { createApp } from "../src/app";
import { UserRole } from "../src/constants/roles";
import { BookingStatus, PaymentStatus } from "../src/constants/statuses";
import { BookingModel, PaymentTransactionModel } from "../src/models";
import { runDeterministicSeed } from "../src/scripts/seed";
import {
  CreateStripeCheckoutSessionParams,
  setStripeClientOverride,
  STRIPE_PROVIDER_NAME,
  StripeCheckoutSessionResult,
  StripeClientAdapter,
  StripeMode,
  StripeRefundResult,
  StripeWebhookEvent
} from "../src/services/stripeGateway.service";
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

interface StubState {
  configured: boolean;
  mode: StripeMode;
  createdParams: CreateStripeCheckoutSessionParams[];
  retrieveMap: Record<string, StripeCheckoutSessionResult>;
  refundCalls: Array<{ paymentIntentId: string; reason?: string }>;
  lastWebhookRawBody: Buffer | null;
  lastWebhookSignature: string | null;
  lastWebhookSecret: string | null;
  nextWebhookEvent: StripeWebhookEvent | null;
  webhookThrowError: boolean;
}

function createStripeStub(initial?: Partial<StubState>): {
  adapter: StripeClientAdapter;
  state: StubState;
} {
  const state: StubState = {
    configured: true,
    mode: "test",
    createdParams: [],
    retrieveMap: {},
    refundCalls: [],
    lastWebhookRawBody: null,
    lastWebhookSignature: null,
    lastWebhookSecret: null,
    nextWebhookEvent: null,
    webhookThrowError: false,
    ...initial
  };

  const adapter: StripeClientAdapter = {
    isConfigured: () => state.configured,
    getMode: () => state.mode,
    createCheckoutSession: async (
      params: CreateStripeCheckoutSessionParams
    ): Promise<StripeCheckoutSessionResult> => {
      state.createdParams.push(params);
      const sessionId = `cs_test_stub_${state.createdParams.length}`;
      return {
        sessionId,
        url: `https://checkout.stripe.com/c/pay/${sessionId}`,
        paymentIntentId: `pi_test_stub_${state.createdParams.length}`,
        paymentStatus: "unpaid",
        status: "open",
        amountTotalCents: Math.round(params.amountEur * 100),
        currency: "eur",
        metadata: {
          bookingId: params.bookingId,
          creatorId: params.creatorId
        }
      };
    },
    retrieveCheckoutSession: async (sessionId: string): Promise<StripeCheckoutSessionResult> => {
      const found = state.retrieveMap[sessionId];
      if (!found) {
        throw new Error(`Sessione stub non trovata: ${sessionId}`);
      }
      return found;
    },
    refundPaymentIntent: async (
      paymentIntentId: string,
      reason?: string
    ): Promise<StripeRefundResult> => {
      state.refundCalls.push({ paymentIntentId, ...(reason ? { reason } : {}) });
      return {
        refundId: `re_test_stub_${state.refundCalls.length}`,
        status: "succeeded"
      };
    },
    constructWebhookEvent: (
      rawBody: Buffer,
      signature: string,
      webhookSecret: string
    ): StripeWebhookEvent => {
      state.lastWebhookRawBody = rawBody;
      state.lastWebhookSignature = signature;
      state.lastWebhookSecret = webhookSecret;
      if (state.webhookThrowError || !state.nextWebhookEvent) {
        throw new Error("Invalid signature");
      }
      return state.nextWebhookEvent;
    }
  };

  return { adapter, state };
}

describe("Epica 8.1 — Stripe Checkout (Test Mode), Webhook Firmato & Rimborsi Automatici (RF-09, RF-10, RNF-07)", () => {
  const app = createApp();
  const manciSpaceId = "661000000000000000000002";

  const origPublishable = process.env.STRIPE_PUBLISHABLE_KEY;
  const origWebhookSecret = process.env.STRIPE_WEBHOOK_SECRET;
  const origFrontendUrl = process.env.FRONTEND_URL;

  let creatorToken = "";
  let creatorId = "";
  let otherCreatorToken = "";
  let stubState: StubState;

  beforeAll(async () => {
    await startInMemoryReplicaSet();
  });

  beforeEach(async () => {
    await clearInMemoryDatabase();
    await runDeterministicSeed();

    process.env.STRIPE_PUBLISHABLE_KEY = "pk_test_stub_trentoviva";
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_test_stub_trentoviva";
    process.env.FRONTEND_URL = "http://localhost:5173";

    const stub = createStripeStub();
    stubState = stub.state;
    setStripeClientOverride(stub.adapter);

    const creatorRes = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "creatore.stripe@trentoviva.it",
        password: "Password123!",
        fullName: "Elena Stripe",
        role: UserRole.CREATOR
      });
    expect(creatorRes.status).toBe(201);
    creatorToken = creatorRes.body.accessToken;
    creatorId = creatorRes.body.user.id;

    const otherRes = await request(app)
      .post("/api/v1/auth/register")
      .send({
        email: "altro.stripe@trentoviva.it",
        password: "Password123!",
        fullName: "Marco Concorrente",
        role: UserRole.CREATOR
      });
    expect(otherRes.status).toBe(201);
    otherCreatorToken = otherRes.body.accessToken;
  });

  afterEach(() => {
    setStripeClientOverride(null);
    if (origPublishable === undefined) {
      delete process.env.STRIPE_PUBLISHABLE_KEY;
    } else {
      process.env.STRIPE_PUBLISHABLE_KEY = origPublishable;
    }
    if (origWebhookSecret === undefined) {
      delete process.env.STRIPE_WEBHOOK_SECRET;
    } else {
      process.env.STRIPE_WEBHOOK_SECRET = origWebhookSecret;
    }
    if (origFrontendUrl === undefined) {
      delete process.env.FRONTEND_URL;
    } else {
      process.env.FRONTEND_URL = origFrontendUrl;
    }
  });

  afterAll(async () => {
    await stopInMemoryReplicaSet();
  });

  async function createReadyBooking(offsetStart: number, offsetEnd: number) {
    const res = await request(app)
      .post("/api/v1/bookings")
      .set("Authorization", `Bearer ${creatorToken}`)
      .send({
        spaceId: manciSpaceId,
        startDate: formatUtcOffsetDays(offsetStart),
        endDate: formatUtcOffsetDays(offsetEnd)
      });
    expect(res.status).toBe(201);
    await BookingModel.findByIdAndUpdate(res.body.id, {
      status: BookingStatus.PENDING_PAYMENT
    });
    return {
      bookingId: res.body.id as string,
      totalEur: res.body.fees.totalChargedToCreatorEur as number
    };
  }

  describe("GET /api/v1/payments/config", () => {
    it("restituisce configurazione pubblica Stripe in test mode quando configurato", async () => {
      const res = await request(app).get("/api/v1/payments/config");
      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        stripeEnabled: true,
        stripeMode: "test",
        publishableKey: "pk_test_stub_trentoviva",
        webhookConfigured: true,
        simulatedFallbackEnabled: true,
        defaultProvider: STRIPE_PROVIDER_NAME
      });
    });

    it("segnala Stripe disabilitato quando lo stub non è configurato", async () => {
      stubState.configured = false;
      stubState.mode = "disabled";
      const res = await request(app).get("/api/v1/payments/config");
      expect(res.status).toBe(200);
      expect(res.body.stripeEnabled).toBe(false);
      expect(res.body.stripeMode).toBe("disabled");
      expect(res.body.publishableKey).toBeNull();
      expect(res.body.defaultProvider).toBe("SIMULATED_PCI_GATEWAY");
    });
  });

  describe("POST /api/v1/payments/stripe/session", () => {
    it("crea una Checkout Session ospitata con redirect verso /spaces/:id/book e rispetta RNF-07", async () => {
      const { bookingId, totalEur } = await createReadyBooking(30, 32);

      const badCardRes = await request(app)
        .post("/api/v1/payments/stripe/session")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({ bookingId, cardNumber: "4242424242424242", cvc: "424" });
      expect(badCardRes.status).toBe(400);
      expect(badCardRes.body.code).toBe("VALIDATION_ERROR");

      const res = await request(app)
        .post("/api/v1/payments/stripe/session")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({ bookingId, idempotencyKey: "str-idem-001" });

      expect(res.status).toBe(201);
      expect(res.body.sessionId).toBe("cs_test_stub_1");
      expect(res.body.checkoutUrl).toContain("https://checkout.stripe.com/c/pay/");
      expect(res.body.provider).toBe(STRIPE_PROVIDER_NAME);
      expect(res.body.amountEur).toBe(totalEur);
      expect(res.body.currency).toBe("eur");

      expect(stubState.createdParams).toHaveLength(1);
      expect(stubState.createdParams[0].successUrl).toBe(
        `http://localhost:5173/spaces/${manciSpaceId}/book?bookingId=${bookingId}&stripe_session_id={CHECKOUT_SESSION_ID}`
      );
      expect(stubState.createdParams[0].cancelUrl).toBe(
        `http://localhost:5173/spaces/${manciSpaceId}/book?bookingId=${bookingId}&stripe_cancelled=1`
      );
    });

    it("blocca creazione sessione se contratto non firmato (409), altro utente (403) o Stripe disabilitato (503)", async () => {
      const unsignedRes = await request(app)
        .post("/api/v1/bookings")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({
          spaceId: manciSpaceId,
          startDate: formatUtcOffsetDays(34),
          endDate: formatUtcOffsetDays(35)
        });
      const bookingId = unsignedRes.body.id as string;

      const conflictRes = await request(app)
        .post("/api/v1/payments/stripe/session")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({ bookingId });
      expect(conflictRes.status).toBe(409);

      const forbiddenRes = await request(app)
        .post("/api/v1/payments/stripe/session")
        .set("Authorization", `Bearer ${otherCreatorToken}`)
        .send({ bookingId });
      expect(forbiddenRes.status).toBe(403);

      stubState.configured = false;
      const disabledRes = await request(app)
        .post("/api/v1/payments/stripe/session")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({ bookingId });
      expect(disabledRes.status).toBe(503);
    });
  });

  describe("POST /api/v1/payments/stripe/confirm-session", () => {
    it("conferma atomicamente la prenotazione (CONFIRMED) con receiptId RCPT-STR-* ed è idempotente", async () => {
      const { bookingId, totalEur } = await createReadyBooking(36, 38);
      const sessionId = "cs_test_paid_001";

      stubState.retrieveMap[sessionId] = {
        sessionId,
        url: null,
        paymentIntentId: "pi_test_paid_001",
        paymentStatus: "paid",
        status: "complete",
        amountTotalCents: Math.round(totalEur * 100),
        currency: "eur",
        metadata: { bookingId, creatorId }
      };

      const confirmRes = await request(app)
        .post("/api/v1/payments/stripe/confirm-session")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({ bookingId, sessionId });

      expect(confirmRes.status).toBe(200);
      expect(confirmRes.body.booking.status).toBe(BookingStatus.CONFIRMED);
      expect(confirmRes.body.booking.payment.status).toBe(PaymentStatus.PAID);
      expect(confirmRes.body.booking.payment.provider).toBe(STRIPE_PROVIDER_NAME);
      expect(confirmRes.body.booking.payment.receiptId).toMatch(/^RCPT-STR-/);
      expect(confirmRes.body.transaction.externalSessionId).toBe(sessionId);
      expect(confirmRes.body.transaction.externalPaymentIntentId).toBe("pi_test_paid_001");

      // Seconda chiamata idempotente restituisce la stessa ricevuta
      const replayRes = await request(app)
        .post("/api/v1/payments/stripe/confirm-session")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({ bookingId, sessionId });

      expect(replayRes.status).toBe(200);
      expect(replayRes.body.booking.payment.receiptId).toBe(
        confirmRes.body.booking.payment.receiptId
      );
      const paidTxs = await PaymentTransactionModel.find({
        bookingId,
        status: PaymentStatus.PAID
      });
      expect(paidTxs).toHaveLength(1);
    });

    it("rifiuta sessione non pagata (402), importo alterato (409) e metadata estranei (403)", async () => {
      const { bookingId, totalEur } = await createReadyBooking(40, 41);

      stubState.retrieveMap["cs_test_unpaid_1"] = {
        sessionId: "cs_test_unpaid_1",
        url: null,
        paymentStatus: "unpaid",
        status: "open",
        amountTotalCents: Math.round(totalEur * 100),
        currency: "eur",
        metadata: { bookingId, creatorId }
      };
      const unpaidRes = await request(app)
        .post("/api/v1/payments/stripe/confirm-session")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({ bookingId, sessionId: "cs_test_unpaid_1" });
      expect(unpaidRes.status).toBe(402);

      stubState.retrieveMap["cs_test_tampered_1"] = {
        sessionId: "cs_test_tampered_1",
        url: null,
        paymentStatus: "paid",
        status: "complete",
        amountTotalCents: 100,
        currency: "eur",
        metadata: { bookingId, creatorId }
      };
      const tamperedRes = await request(app)
        .post("/api/v1/payments/stripe/confirm-session")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({ bookingId, sessionId: "cs_test_tampered_1" });
      expect(tamperedRes.status).toBe(409);

      stubState.retrieveMap["cs_test_foreign_1"] = {
        sessionId: "cs_test_foreign_1",
        url: null,
        paymentStatus: "paid",
        status: "complete",
        amountTotalCents: Math.round(totalEur * 100),
        currency: "eur",
        metadata: { bookingId: "661000000000000000009999", creatorId }
      };
      const foreignRes = await request(app)
        .post("/api/v1/payments/stripe/confirm-session")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({ bookingId, sessionId: "cs_test_foreign_1" });
      expect(foreignRes.status).toBe(403);
    });

    it("esegue rimborso automatico Stripe una sola volta su DOUBLE_BOOKING e registra REFUNDED", async () => {
      const { bookingId, totalEur } = await createReadyBooking(44, 46);
      const current = await BookingModel.findById(bookingId);

      // Prenotazione concorrente confermata sulle stesse date
      await BookingModel.create({
        spaceId: current!.spaceId,
        creatorId: current!.creatorId,
        landlordId: current!.landlordId,
        startDate: current!.startDate,
        endDate: current!.endDate,
        durationDays: current!.durationDays,
        fees: current!.fees,
        payment: {
          status: PaymentStatus.PAID,
          receiptId: "RCPT-RIVAL-STR-1",
          provider: STRIPE_PROVIDER_NAME,
          paidAt: new Date()
        },
        status: BookingStatus.CONFIRMED
      });

      const sessionId = "cs_test_conflict_001";
      stubState.retrieveMap[sessionId] = {
        sessionId,
        url: null,
        paymentIntentId: "pi_test_conflict_001",
        paymentStatus: "paid",
        status: "complete",
        amountTotalCents: Math.round(totalEur * 100),
        currency: "eur",
        metadata: { bookingId, creatorId }
      };

      const res = await request(app)
        .post("/api/v1/payments/stripe/confirm-session")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({ bookingId, sessionId });

      expect(res.status).toBe(409);
      expect(res.body.code).toBe("DOUBLE_BOOKING");
      expect(stubState.refundCalls).toEqual([
        { paymentIntentId: "pi_test_conflict_001", reason: "duplicate" }
      ]);

      const updatedBooking = await BookingModel.findById(bookingId);
      expect(updatedBooking!.status).toBe(BookingStatus.PENDING_PAYMENT);
      expect(updatedBooking!.payment.status).toBe(PaymentStatus.REFUNDED);
      expect(updatedBooking!.payment.provider).toBe(STRIPE_PROVIDER_NAME);

      const refundedTx = await PaymentTransactionModel.findOne({
        externalSessionId: sessionId,
        status: PaymentStatus.REFUNDED
      });
      expect(refundedTx).not.toBeNull();
      expect(refundedTx!.failureReason).toContain("re_test_stub_1");

      // Replay: nessun secondo rimborso
      const replayRes = await request(app)
        .post("/api/v1/payments/stripe/confirm-session")
        .set("Authorization", `Bearer ${creatorToken}`)
        .send({ bookingId, sessionId });
      expect(replayRes.status).toBe(409);
      expect(stubState.refundCalls).toHaveLength(1);
    });
  });

  describe("POST /api/v1/payments/webhook — Raw Body & Firma HMAC", () => {
    it("rifiuta firma assente o invalida (400) e webhook secret mancante (503)", async () => {
      const payload = JSON.stringify({ id: "evt_bad", type: "checkout.session.completed" });

      const noSigRes = await request(app)
        .post("/api/v1/payments/webhook")
        .set("Content-Type", "application/json")
        .send(payload);
      expect(noSigRes.status).toBe(400);

      stubState.webhookThrowError = true;
      const badSigRes = await request(app)
        .post("/api/v1/payments/webhook")
        .set("Content-Type", "application/json")
        .set("Stripe-Signature", "t=1,v1=invalid")
        .send(payload);
      expect(badSigRes.status).toBe(400);

      delete process.env.STRIPE_WEBHOOK_SECRET;
      const noSecretRes = await request(app)
        .post("/api/v1/payments/webhook")
        .set("Content-Type", "application/json")
        .set("Stripe-Signature", "t=1,v1=any")
        .send(payload);
      expect(noSecretRes.status).toBe(503);
    });

    it("verifica raw Buffer, conferma checkout.session.completed ed è idempotente su replay", async () => {
      const { bookingId, totalEur } = await createReadyBooking(50, 52);
      const sessionId = "cs_test_wh_paid_001";
      const rawPayload = JSON.stringify({ id: "evt_paid_1", type: "checkout.session.completed" });

      stubState.nextWebhookEvent = {
        id: "evt_paid_1",
        type: "checkout.session.completed",
        data: {
          object: {
            id: sessionId,
            payment_intent: "pi_test_wh_paid_001",
            payment_status: "paid",
            status: "complete",
            amount_total: Math.round(totalEur * 100),
            currency: "eur",
            metadata: { bookingId, creatorId }
          }
        }
      };

      const res = await request(app)
        .post("/api/v1/payments/webhook")
        .set("Content-Type", "application/json")
        .set("Stripe-Signature", "t=123,v1=valid_sig")
        .send(rawPayload);

      expect(res.status).toBe(200);
      expect(res.body).toEqual({
        received: true,
        eventType: "checkout.session.completed",
        outcome: "confirmed",
        bookingId
      });
      expect(Buffer.isBuffer(stubState.lastWebhookRawBody)).toBe(true);
      expect(stubState.lastWebhookRawBody!.toString("utf8")).toBe(rawPayload);
      expect(stubState.lastWebhookSignature).toBe("t=123,v1=valid_sig");
      expect(stubState.lastWebhookSecret).toBe("whsec_test_stub_trentoviva");

      const booking = await BookingModel.findById(bookingId);
      expect(booking!.status).toBe(BookingStatus.CONFIRMED);
      expect(booking!.payment.status).toBe(PaymentStatus.PAID);

      // Replay idempotente
      const replayRes = await request(app)
        .post("/api/v1/payments/webhook")
        .set("Content-Type", "application/json")
        .set("Stripe-Signature", "t=123,v1=valid_sig")
        .send(rawPayload);
      expect(replayRes.status).toBe(200);
      expect(replayRes.body.outcome).toBe("confirmed");
      expect(
        await PaymentTransactionModel.countDocuments({ bookingId, status: PaymentStatus.PAID })
      ).toBe(1);
    });

    it("gestisce conflitto date con rimborso automatico, sessione scaduta (TIMEOUT), fallimento (FAILED) ed eventi ignorati", async () => {
      // 1. Conflitto date via webhook -> refunded_due_to_conflict
      const conflict = await createReadyBooking(56, 58);
      const current = await BookingModel.findById(conflict.bookingId);
      await BookingModel.create({
        spaceId: current!.spaceId,
        creatorId: current!.creatorId,
        landlordId: current!.landlordId,
        startDate: current!.startDate,
        endDate: current!.endDate,
        durationDays: current!.durationDays,
        fees: current!.fees,
        payment: {
          status: PaymentStatus.PAID,
          receiptId: "RCPT-RIVAL-WH-1",
          provider: STRIPE_PROVIDER_NAME,
          paidAt: new Date()
        },
        status: BookingStatus.CONFIRMED
      });

      stubState.nextWebhookEvent = {
        id: "evt_conflict_wh",
        type: "checkout.session.completed",
        data: {
          object: {
            id: "cs_test_wh_conflict",
            payment_intent: "pi_test_wh_conflict",
            payment_status: "paid",
            status: "complete",
            amount_total: Math.round(conflict.totalEur * 100),
            currency: "eur",
            metadata: { bookingId: conflict.bookingId, creatorId }
          }
        }
      };

      const whConflict = await request(app)
        .post("/api/v1/payments/webhook")
        .set("Content-Type", "application/json")
        .set("Stripe-Signature", "t=123,v1=ok")
        .send(JSON.stringify({ id: "evt_conflict_wh" }));
      expect(whConflict.status).toBe(200);
      expect(whConflict.body.outcome).toBe("refunded_due_to_conflict");
      expect(stubState.refundCalls).toHaveLength(1);

      // 2. checkout.session.expired -> TIMEOUT
      const expired = await createReadyBooking(60, 61);
      stubState.nextWebhookEvent = {
        id: "evt_expired_wh",
        type: "checkout.session.expired",
        data: {
          object: {
            id: "cs_test_wh_expired",
            payment_status: "unpaid",
            status: "expired",
            metadata: { bookingId: expired.bookingId, creatorId }
          }
        }
      };
      const whExpired = await request(app)
        .post("/api/v1/payments/webhook")
        .set("Content-Type", "application/json")
        .set("Stripe-Signature", "t=123,v1=ok")
        .send(JSON.stringify({ id: "evt_expired_wh" }));
      expect(whExpired.status).toBe(200);
      expect(whExpired.body.outcome).toBe("recorded_failure");
      const expiredBooking = await BookingModel.findById(expired.bookingId);
      expect(expiredBooking!.payment.status).toBe(PaymentStatus.TIMEOUT);

      // 3. checkout.session.async_payment_failed -> FAILED
      const failed = await createReadyBooking(63, 64);
      stubState.nextWebhookEvent = {
        id: "evt_failed_wh",
        type: "checkout.session.async_payment_failed",
        data: {
          object: {
            id: "cs_test_wh_failed",
            payment_intent: "pi_test_wh_failed",
            payment_status: "unpaid",
            status: "complete",
            metadata: { bookingId: failed.bookingId, creatorId }
          }
        }
      };
      const whFailed = await request(app)
        .post("/api/v1/payments/webhook")
        .set("Content-Type", "application/json")
        .set("Stripe-Signature", "t=123,v1=ok")
        .send(JSON.stringify({ id: "evt_failed_wh" }));
      expect(whFailed.status).toBe(200);
      expect(whFailed.body.outcome).toBe("recorded_failure");
      const failedBooking = await BookingModel.findById(failed.bookingId);
      expect(failedBooking!.payment.status).toBe(PaymentStatus.FAILED);

      // 4. Evento non rilevante -> ignored
      stubState.nextWebhookEvent = {
        id: "evt_other",
        type: "charge.succeeded",
        data: { object: { id: "ch_1" } }
      };
      const whOther = await request(app)
        .post("/api/v1/payments/webhook")
        .set("Content-Type", "application/json")
        .set("Stripe-Signature", "t=123,v1=ok")
        .send(JSON.stringify({ id: "evt_other" }));
      expect(whOther.status).toBe(200);
      expect(whOther.body.outcome).toBe("ignored");
    });
  });
});
