import Stripe from "stripe";
import { env } from "../config/env";

export const STRIPE_PROVIDER_NAME = "STRIPE_CHECKOUT";
export const PINNED_STRIPE_API_VERSION: Stripe.LatestApiVersion = "2026-12-16.endive";

export type StripeMode = "test" | "live" | "disabled";

export interface CreateStripeCheckoutSessionParams {
  bookingId: string;
  creatorId: string;
  creatorEmail?: string;
  spaceTitle: string;
  startDate: string;
  endDate: string;
  durationDays: number;
  amountEur: number;
  idempotencyKey?: string;
  successUrl: string;
  cancelUrl: string;
}

export interface StripeCheckoutSessionResult {
  sessionId: string;
  url: string | null;
  paymentIntentId?: string;
  paymentStatus: string;
  status: string;
  amountTotalCents?: number;
  currency?: string;
  metadata: Record<string, string>;
}

export interface StripeRefundResult {
  refundId: string;
  status: string;
}

export interface StripeWebhookEvent {
  id: string;
  type: string;
  data: {
    object: Record<string, unknown>;
  };
}

export interface StripeClientAdapter {
  isConfigured(): boolean;
  getMode(): StripeMode;
  createCheckoutSession(
    params: CreateStripeCheckoutSessionParams
  ): Promise<StripeCheckoutSessionResult>;
  retrieveCheckoutSession(sessionId: string): Promise<StripeCheckoutSessionResult>;
  refundPaymentIntent(paymentIntentId: string, reason?: string): Promise<StripeRefundResult>;
  constructWebhookEvent(
    rawBody: Buffer,
    signature: string,
    webhookSecret: string
  ): StripeWebhookEvent;
}

let testClientOverride: StripeClientAdapter | null = null;

/**
 * Permette ai test Jest di iniettare uno stub Stripe senza effettuare chiamate di rete.
 */
export function setStripeClientOverride(adapter: StripeClientAdapter | null): void {
  testClientOverride = adapter;
}

export function getStripeSecretKey(): string {
  return (process.env.STRIPE_SECRET_KEY ?? env.stripeSecretKey ?? "").trim();
}

export function getStripePublishableKey(): string {
  return (process.env.STRIPE_PUBLISHABLE_KEY ?? env.stripePublishableKey ?? "").trim();
}

export function getStripeWebhookSecret(): string {
  return (process.env.STRIPE_WEBHOOK_SECRET ?? env.stripeWebhookSecret ?? "").trim();
}

export function getFrontendBaseUrl(): string {
  const raw =
    process.env.FRONTEND_URL?.trim() ||
    process.env.CORS_ORIGIN?.split(",")[0]?.trim() ||
    env.frontendUrl ||
    "http://localhost:5173";
  return raw.replace(/\/+$/, "");
}

export function detectStripeMode(secretKey: string): StripeMode {
  if (!secretKey) return "disabled";
  if (secretKey.startsWith("sk_test_") || secretKey.startsWith("rk_test_")) return "test";
  return "live";
}

function extractPaymentIntentId(
  paymentIntent: string | { id: string } | null | undefined
): string | undefined {
  if (!paymentIntent) return undefined;
  return typeof paymentIntent === "string" ? paymentIntent : paymentIntent.id;
}

function normalizeMetadata(
  metadata: Stripe.Metadata | null | undefined
): Record<string, string> {
  if (!metadata) return {};
  const result: Record<string, string> = {};
  for (const [k, v] of Object.entries(metadata)) {
    if (typeof v === "string") {
      result[k] = v;
    }
  }
  return result;
}

function mapStripeSession(session: Stripe.Checkout.Session): StripeCheckoutSessionResult {
  const paymentIntentId = extractPaymentIntentId(session.payment_intent);
  return {
    sessionId: session.id,
    url: session.url ?? null,
    ...(paymentIntentId ? { paymentIntentId } : {}),
    paymentStatus: session.payment_status ?? "unpaid",
    status: session.status ?? "open",
    ...(typeof session.amount_total === "number" ? { amountTotalCents: session.amount_total } : {}),
    ...(session.currency ? { currency: session.currency } : {}),
    metadata: normalizeMetadata(session.metadata)
  };
}

export class StripeGatewayService implements StripeClientAdapter {
  private cachedKey = "";
  private cachedSdk: Stripe | null = null;

  private getSdk(): Stripe {
    const key = getStripeSecretKey();
    if (!key) {
      throw new Error("STRIPE_SECRET_KEY non configurata");
    }
    if (!this.cachedSdk || this.cachedKey !== key) {
      this.cachedKey = key;
      this.cachedSdk = new Stripe(key, {
        apiVersion: PINNED_STRIPE_API_VERSION
      });
    }
    return this.cachedSdk;
  }

  isConfigured(): boolean {
    if (testClientOverride) return testClientOverride.isConfigured();
    return Boolean(getStripeSecretKey());
  }

  getMode(): StripeMode {
    if (testClientOverride) return testClientOverride.getMode();
    return detectStripeMode(getStripeSecretKey());
  }

  async createCheckoutSession(
    params: CreateStripeCheckoutSessionParams
  ): Promise<StripeCheckoutSessionResult> {
    if (testClientOverride) {
      return testClientOverride.createCheckoutSession(params);
    }

    const sdk = this.getSdk();
    const unitAmountCents = Math.round(params.amountEur * 100);
    const metadata: Record<string, string> = {
      bookingId: params.bookingId,
      creatorId: params.creatorId,
      durationDays: String(params.durationDays),
      startDate: params.startDate,
      endDate: params.endDate
    };

    const requestOptions = params.idempotencyKey
      ? { idempotencyKey: `tv-chk-${params.bookingId}-${params.idempotencyKey}` }
      : undefined;

    const session = await sdk.checkout.sessions.create(
      {
        managed_payments: { enabled: false },
        mode: "payment",
        ...(params.creatorEmail ? { customer_email: params.creatorEmail } : {}),
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "eur",
              unit_amount: unitAmountCents,
              product_data: {
                name: `Prenotazione spazio: ${params.spaceTitle}`,
                description: `Affitto temporaneo dal ${params.startDate} al ${params.endDate} (${params.durationDays} giorni, inclusa commissione servizio +10%)`
              }
            }
          }
        ],
        metadata,
        payment_intent_data: {
          metadata
        },
        success_url: params.successUrl,
        cancel_url: params.cancelUrl
      },
      requestOptions
    );

    return mapStripeSession(session);
  }

  async retrieveCheckoutSession(sessionId: string): Promise<StripeCheckoutSessionResult> {
    if (testClientOverride) {
      return testClientOverride.retrieveCheckoutSession(sessionId);
    }

    const sdk = this.getSdk();
    const session = await sdk.checkout.sessions.retrieve(sessionId);
    return mapStripeSession(session);
  }

  async refundPaymentIntent(
    paymentIntentId: string,
    reason = "duplicate"
  ): Promise<StripeRefundResult> {
    if (testClientOverride) {
      return testClientOverride.refundPaymentIntent(paymentIntentId, reason);
    }

    const sdk = this.getSdk();
    const refundReason: Stripe.RefundCreateParams.Reason =
      reason === "fraudulent" || reason === "requested_by_customer" ? reason : "duplicate";
    const refund = await sdk.refunds.create({
      payment_intent: paymentIntentId,
      reason: refundReason
    });

    return {
      refundId: refund.id,
      status: refund.status ?? "pending"
    };
  }

  constructWebhookEvent(
    rawBody: Buffer,
    signature: string,
    webhookSecret: string
  ): StripeWebhookEvent {
    if (testClientOverride) {
      return testClientOverride.constructWebhookEvent(rawBody, signature, webhookSecret);
    }

    const sdk = this.getSdk();
    const event = sdk.webhooks.constructEvent(rawBody, signature, webhookSecret);
    return {
      id: event.id,
      type: event.type,
      data: {
        object: event.data.object as unknown as Record<string, unknown>
      }
    };
  }
}
