import { NotificationService } from "./notification.service";
import crypto from "node:crypto";
import mongoose, { Types } from "mongoose";
import { UserRole } from "../constants/roles";
import { BookingStatus, PaymentStatus } from "../constants/statuses";
import { ApiError } from "../errors/ApiError";
import { ErrorCode } from "../errors/errorCodes";
import { BookingModel, IPaymentTransaction, PaymentTransactionModel } from "../models";
import { SpaceModel } from "../models/Space.model";
import { UserModel } from "../models/User.model";
import { BookingDetailDto, BookingService } from "./booking.service";
import { FeeCalculatorService } from "./feeCalculator.service";
import {
  PaymentGatewaySimulator,
  SimulatedGatewayOutcome
} from "./paymentGateway.simulator";
import {
  getFrontendBaseUrl,
  getStripePublishableKey,
  getStripeWebhookSecret,
  STRIPE_PROVIDER_NAME,
  StripeCheckoutSessionResult,
  StripeGatewayService,
  StripeMode
} from "./stripeGateway.service";

const OBJECT_ID_REGEX = /^[0-9a-fA-F]{24}$/;

export interface PaymentTransactionDto {
  id: string;
  bookingId: string;
  status: PaymentStatus;
  receiptId?: string;
  provider: string;
  externalSessionId?: string;
  externalPaymentIntentId?: string;
  failureReason?: string;
  fees: {
    baseRentEur: number;
    creatorFeeEur: number;
    landlordFeeEur: number;
    totalChargedToCreatorEur: number;
    netPayoutToLandlordEur: number;
    platformRevenueEur: number;
  };
  processedAt?: string;
  createdAt: string;
}

export interface PaymentCheckoutResultDto {
  booking: BookingDetailDto;
  transaction: PaymentTransactionDto;
}

export interface CheckoutPaymentInput {
  bookingId: string;
  simulatedOutcome?: SimulatedGatewayOutcome;
  idempotencyKey?: string;
}

export interface PaymentConfigDto {
  stripeEnabled: boolean;
  stripeMode: StripeMode;
  publishableKey: string | null;
  webhookConfigured: boolean;
  simulatedFallbackEnabled: boolean;
  defaultProvider: string;
}

export interface CreateStripeSessionInput {
  bookingId: string;
  idempotencyKey?: string;
}

export interface StripeSessionResponseDto {
  sessionId: string;
  checkoutUrl: string;
  bookingId: string;
  provider: string;
  amountEur: number;
  currency: string;
}

export interface ConfirmStripeSessionInput {
  bookingId: string;
  sessionId: string;
}

export interface StripeWebhookResponseDto {
  received: boolean;
  eventType: string;
  outcome: string;
  bookingId?: string;
}

function mapTransactionToDto(tx: IPaymentTransaction): PaymentTransactionDto {
  return {
    id: tx._id.toString(),
    bookingId: tx.bookingId.toString(),
    status: tx.status,
    ...(tx.receiptId ? { receiptId: tx.receiptId } : {}),
    provider: tx.provider,
    ...(tx.externalSessionId ? { externalSessionId: tx.externalSessionId } : {}),
    ...(tx.externalPaymentIntentId ? { externalPaymentIntentId: tx.externalPaymentIntentId } : {}),
    ...(tx.failureReason ? { failureReason: tx.failureReason } : {}),
    fees: {
      baseRentEur: tx.fees.baseRentEur,
      creatorFeeEur: tx.fees.creatorFeeEur,
      landlordFeeEur: tx.fees.landlordFeeEur,
      totalChargedToCreatorEur: tx.fees.totalChargedToCreatorEur,
      netPayoutToLandlordEur: tx.fees.netPayoutToLandlordEur,
      platformRevenueEur: tx.fees.platformRevenueEur
    },
    ...(tx.processedAt ? { processedAt: tx.processedAt.toISOString() } : {}),
    createdAt: tx.createdAt.toISOString()
  };
}

function buildStripeReceiptId(bookingId: string, sessionId: string): string {
  const hash = crypto.createHash("sha256").update(sessionId).digest("hex").slice(0, 8).toUpperCase();
  const suffix = bookingId.slice(-6).toUpperCase();
  return `RCPT-STR-${suffix}-${hash}`;
}

function isDuplicateKeyError(err: unknown): boolean {
  if (typeof err !== "object" || err === null) return false;
  return (err as { code?: number }).code === 11000;
}

function extractStringField(obj: Record<string, unknown>, key: string): string | undefined {
  const val = obj[key];
  return typeof val === "string" && val.trim().length > 0 ? val.trim() : undefined;
}

function extractMetadata(obj: Record<string, unknown>): Record<string, string> {
  const raw = obj.metadata;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }
  const result: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === "string") {
      result[k] = v;
    }
  }
  return result;
}

function mapWebhookSessionObject(obj: Record<string, unknown>): StripeCheckoutSessionResult | null {
  const sessionId = extractStringField(obj, "id");
  if (!sessionId) return null;

  let paymentIntentId: string | undefined;
  const rawPi = obj.payment_intent;
  if (typeof rawPi === "string" && rawPi.trim().length > 0) {
    paymentIntentId = rawPi.trim();
  } else if (rawPi && typeof rawPi === "object" && "id" in rawPi) {
    const idVal = (rawPi as { id?: unknown }).id;
    if (typeof idVal === "string" && idVal.trim().length > 0) {
      paymentIntentId = idVal.trim();
    }
  }

  const amountTotalCents =
    typeof obj.amount_total === "number" ? obj.amount_total : undefined;

  return {
    sessionId,
    url: extractStringField(obj, "url") ?? null,
    ...(paymentIntentId ? { paymentIntentId } : {}),
    paymentStatus: extractStringField(obj, "payment_status") ?? "unpaid",
    status: extractStringField(obj, "status") ?? "open",
    ...(amountTotalCents !== undefined ? { amountTotalCents } : {}),
    ...(extractStringField(obj, "currency") ? { currency: extractStringField(obj, "currency") } : {}),
    metadata: extractMetadata(obj)
  };
}

export class PaymentService {
  constructor(
    private readonly bookingService: BookingService = new BookingService(),
    private readonly feeCalculator: FeeCalculatorService = new FeeCalculatorService(),
    private readonly gatewaySimulator: PaymentGatewaySimulator = new PaymentGatewaySimulator(),
    private readonly stripeGateway: StripeGatewayService = new StripeGatewayService(),
    private readonly notificationService: NotificationService = new NotificationService()
  ) {}

  getPaymentConfig(): PaymentConfigDto {
    const stripeEnabled = this.stripeGateway.isConfigured();
    const stripeMode = this.stripeGateway.getMode();
    const publishableKey = getStripePublishableKey();
    const webhookConfigured = Boolean(getStripeWebhookSecret());

    return {
      stripeEnabled,
      stripeMode,
      publishableKey: stripeEnabled && publishableKey ? publishableKey : null,
      webhookConfigured,
      simulatedFallbackEnabled: stripeMode !== "live",
      defaultProvider: stripeEnabled ? STRIPE_PROVIDER_NAME : "SIMULATED_PCI_GATEWAY"
    };
  }

  async createStripeCheckoutSession(
    creatorId: string,
    input: CreateStripeSessionInput
  ): Promise<StripeSessionResponseDto> {
    if (!this.stripeGateway.isConfigured()) {
      throw new ApiError(
        503,
        ErrorCode.INTERNAL_SERVER_ERROR,
        "Stripe Checkout non è attualmente configurato sul server"
      );
    }

    const booking = await BookingModel.findById(input.bookingId).exec();
    if (!booking) {
      throw ApiError.notFound("Prenotazione non trovata");
    }

    if (booking.creatorId.toString() !== creatorId) {
      throw ApiError.forbidden("Solo il Creatore titolare può avviare il pagamento di questa prenotazione");
    }

    if (booking.status === BookingStatus.CONFIRMED && booking.payment.status === PaymentStatus.PAID) {
      throw ApiError.conflict("La prenotazione risulta già pagata e confermata");
    }

    if (booking.status === BookingStatus.PENDING_SIGNATURE) {
      throw ApiError.conflict(
        "È necessario accettare il contratto simulato prima di procedere al pagamento"
      );
    }

    if (booking.status !== BookingStatus.PENDING_PAYMENT) {
      throw ApiError.conflict(
        `Impossibile avviare Stripe Checkout per una prenotazione in stato ${booking.status}`
      );
    }

    // Verifica preliminare disponibilità date prima di reindirizzare su Stripe
    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const bookingInTx = await BookingModel.findById(booking._id).session(session).exec();
        if (!bookingInTx) {
          throw ApiError.notFound("Prenotazione non trovata");
        }
        await this.bookingService.assertSpaceAvailabilityForConfirmation(bookingInTx, session);
      });
    } finally {
      await session.endSession();
    }

    const [space, creator] = await Promise.all([
      SpaceModel.findById(booking.spaceId).select("title").exec(),
      UserModel.findById(creatorId).select("email").exec()
    ]);

    const dailyRateApprox =
      booking.durationDays > 0
        ? booking.fees.baseRentEur / booking.durationDays
        : booking.fees.baseRentEur;
    const exactFees = this.feeCalculator.calculate(dailyRateApprox, booking.durationDays);

    const frontendBaseUrl = getFrontendBaseUrl();
    const bookingIdStr = booking._id.toString();
    const spaceIdStr = booking.spaceId.toString();
    const checkoutBasePath = `${frontendBaseUrl}/spaces/${spaceIdStr}/book`;
    const successUrl = `${checkoutBasePath}?bookingId=${bookingIdStr}&stripe_session_id={CHECKOUT_SESSION_ID}`;
    const cancelUrl = `${checkoutBasePath}?bookingId=${bookingIdStr}&stripe_cancelled=1`;

    const stripeSession = await this.stripeGateway.createCheckoutSession({
      bookingId: bookingIdStr,
      creatorId,
      ...(creator?.email ? { creatorEmail: creator.email } : {}),
      spaceTitle: space?.title ?? "Spazio TrentoViva",
      startDate: booking.startDate.toISOString().slice(0, 10),
      endDate: booking.endDate.toISOString().slice(0, 10),
      durationDays: booking.durationDays,
      amountEur: exactFees.totalChargedToCreatorEur,
      ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
      successUrl,
      cancelUrl
    });

    if (!stripeSession.url) {
      throw new ApiError(
        502,
        ErrorCode.PAYMENT_FAILED,
        "Impossibile ottenere l'URL di pagamento da Stripe Checkout"
      );
    }

    return {
      sessionId: stripeSession.sessionId,
      checkoutUrl: stripeSession.url,
      bookingId: bookingIdStr,
      provider: STRIPE_PROVIDER_NAME,
      amountEur: exactFees.totalChargedToCreatorEur,
      currency: "eur"
    };
  }

  async confirmStripeSession(
    creatorId: string,
    input: ConfirmStripeSessionInput
  ): Promise<PaymentCheckoutResultDto> {
    if (!this.stripeGateway.isConfigured()) {
      throw new ApiError(
        503,
        ErrorCode.INTERNAL_SERVER_ERROR,
        "Stripe Checkout non è attualmente configurato sul server"
      );
    }

    const booking = await BookingModel.findById(input.bookingId).exec();
    if (!booking) {
      throw ApiError.notFound("Prenotazione non trovata");
    }

    if (booking.creatorId.toString() !== creatorId) {
      throw ApiError.forbidden("Solo il Creatore titolare può confermare questa prenotazione");
    }

    // Se già confermata con la stessa sessione Stripe, risposta idempotente immediata
    if (booking.status === BookingStatus.CONFIRMED && booking.payment.status === PaymentStatus.PAID) {
      const existingPaid = await PaymentTransactionModel.findOne({
        bookingId: booking._id,
        status: PaymentStatus.PAID
      })
        .sort({ createdAt: -1 })
        .exec();

      if (existingPaid) {
        const bookingDto = await this.bookingService.getBookingByIdForUser(input.bookingId, {
          userId: creatorId,
          roles: [UserRole.CREATOR]
        });
        return {
          booking: bookingDto,
          transaction: mapTransactionToDto(existingPaid)
        };
      }
    }

    const stripeSession = await this.stripeGateway.retrieveCheckoutSession(input.sessionId);
    return this.finalizeStripePaidSession(stripeSession, input.bookingId, creatorId);
  }

  async handleStripeWebhook(
    rawBody: Buffer,
    signatureHeader: string | undefined
  ): Promise<StripeWebhookResponseDto> {
    const webhookSecret = getStripeWebhookSecret();
    if (!webhookSecret) {
      throw new ApiError(
        503,
        ErrorCode.INTERNAL_SERVER_ERROR,
        "STRIPE_WEBHOOK_SECRET non configurato sul server"
      );
    }

    if (!signatureHeader || signatureHeader.trim().length === 0) {
      throw ApiError.badRequest("Header Stripe-Signature mancante");
    }

    let event;
    try {
      event = this.stripeGateway.constructWebhookEvent(
        rawBody,
        signatureHeader,
        webhookSecret
      );
    } catch {
      throw ApiError.badRequest("Firma webhook Stripe non valida");
    }

    if (
      event.type === "checkout.session.completed" ||
      event.type === "checkout.session.async_payment_succeeded"
    ) {
      const mapped = mapWebhookSessionObject(event.data.object);
      const bookingId = mapped?.metadata.bookingId;

      if (!mapped || !bookingId || !OBJECT_ID_REGEX.test(bookingId)) {
        return {
          received: true,
          eventType: event.type,
          outcome: "ignored_missing_metadata"
        };
      }

      if (mapped.paymentStatus !== "paid") {
        return {
          received: true,
          eventType: event.type,
          outcome: "awaiting_payment",
          bookingId
        };
      }

      const existingRefund = await PaymentTransactionModel.findOne({
        externalSessionId: mapped.sessionId,
        status: PaymentStatus.REFUNDED
      }).exec();

      if (existingRefund) {
        return {
          received: true,
          eventType: event.type,
          outcome: "already_refunded",
          bookingId
        };
      }

      try {
        await this.finalizeStripePaidSession(mapped, bookingId);
        return {
          received: true,
          eventType: event.type,
          outcome: "confirmed",
          bookingId
        };
      } catch (err) {
        if (err instanceof ApiError && err.code === ErrorCode.DOUBLE_BOOKING) {
          return {
            received: true,
            eventType: event.type,
            outcome: "refunded_due_to_conflict",
            bookingId
          };
        }
        throw err;
      }
    }

    if (
      event.type === "checkout.session.expired" ||
      event.type === "checkout.session.async_payment_failed"
    ) {
      const mapped = mapWebhookSessionObject(event.data.object);
      const bookingId = mapped?.metadata.bookingId;

      if (!mapped || !bookingId || !OBJECT_ID_REGEX.test(bookingId)) {
        return {
          received: true,
          eventType: event.type,
          outcome: "ignored_missing_metadata"
        };
      }

      const booking = await BookingModel.findById(bookingId).exec();
      if (!booking || booking.status !== BookingStatus.PENDING_PAYMENT) {
        return {
          received: true,
          eventType: event.type,
          outcome: "ignored_booking_state",
          bookingId
        };
      }

      const nextStatus =
        event.type === "checkout.session.expired"
          ? PaymentStatus.TIMEOUT
          : PaymentStatus.FAILED;
      const failureReason =
        event.type === "checkout.session.expired"
          ? "Sessione Stripe Checkout scaduta prima del completamento del pagamento"
          : "Pagamento asincrono Stripe non riuscito";

      const alreadyRecorded = await PaymentTransactionModel.findOne({
        externalSessionId: mapped.sessionId,
        status: nextStatus
      }).exec();

      if (!alreadyRecorded) {
        const dailyRateApprox =
          booking.durationDays > 0
            ? booking.fees.baseRentEur / booking.durationDays
            : booking.fees.baseRentEur;
        const exactFees = this.feeCalculator.calculate(dailyRateApprox, booking.durationDays);

        await PaymentTransactionModel.create({
          bookingId: booking._id,
          creatorId: booking.creatorId,
          landlordId: booking.landlordId,
          spaceId: booking.spaceId,
          provider: STRIPE_PROVIDER_NAME,
          externalSessionId: mapped.sessionId,
          ...(mapped.paymentIntentId ? { externalPaymentIntentId: mapped.paymentIntentId } : {}),
          status: nextStatus,
          failureReason,
          fees: exactFees,
          processedAt: new Date()
        });

        booking.payment.status = nextStatus;
        booking.payment.provider = STRIPE_PROVIDER_NAME;
        await booking.save();
      }

      return {
        received: true,
        eventType: event.type,
        outcome: "recorded_failure",
        bookingId
      };
    }

    return {
      received: true,
      eventType: event.type,
      outcome: "ignored"
    };
  }

  private async finalizeStripePaidSession(
    stripeSession: StripeCheckoutSessionResult,
    expectedBookingId: string,
    actorUserId?: string
  ): Promise<PaymentCheckoutResultDto> {
    if (!OBJECT_ID_REGEX.test(expectedBookingId)) {
      throw ApiError.badRequest("bookingId non valido");
    }

    if (stripeSession.metadata.bookingId && stripeSession.metadata.bookingId !== expectedBookingId) {
      throw ApiError.forbidden("La sessione Stripe non appartiene alla prenotazione richiesta");
    }

    if (actorUserId && stripeSession.metadata.creatorId && stripeSession.metadata.creatorId !== actorUserId) {
      throw ApiError.forbidden("La sessione Stripe non appartiene all'utente autenticato");
    }

    const initialBooking = await BookingModel.findById(expectedBookingId).exec();
    if (!initialBooking) {
      throw ApiError.notFound("Prenotazione non trovata");
    }

    if (actorUserId && initialBooking.creatorId.toString() !== actorUserId) {
      throw ApiError.forbidden("Solo il Creatore titolare può confermare questa prenotazione");
    }

    const ownerCreatorId = initialBooking.creatorId.toString();
    const receiptId = buildStripeReceiptId(initialBooking._id.toString(), stripeSession.sessionId);

    // Idempotenza: se la prenotazione è già confermata e pagata
    if (
      initialBooking.status === BookingStatus.CONFIRMED &&
      initialBooking.payment.status === PaymentStatus.PAID
    ) {
      const existingPaid = await PaymentTransactionModel.findOne({
        bookingId: initialBooking._id,
        status: PaymentStatus.PAID
      })
        .sort({ createdAt: -1 })
        .exec();

      if (existingPaid) {
        const bookingDto = await this.bookingService.getBookingByIdForUser(expectedBookingId, {
          userId: ownerCreatorId,
          roles: [UserRole.CREATOR]
        });
        return {
          booking: bookingDto,
          transaction: mapTransactionToDto(existingPaid)
        };
      }
    }

    // Idempotenza: evita doppio rimborso se la sessione è già stata stornata per conflict
    const existingRefund = await PaymentTransactionModel.findOne({
      externalSessionId: stripeSession.sessionId,
      status: PaymentStatus.REFUNDED
    }).exec();

    if (existingRefund) {
      throw new ApiError(
        409,
        ErrorCode.DOUBLE_BOOKING,
        "Questa sessione Stripe è già stata rimborsata perché le date risultavano indisponibili"
      );
    }

    if (stripeSession.paymentStatus !== "paid") {
      throw new ApiError(
        402,
        ErrorCode.PAYMENT_FAILED,
        "La sessione Stripe Checkout non risulta ancora pagata"
      );
    }

    const dailyRateApprox =
      initialBooking.durationDays > 0
        ? initialBooking.fees.baseRentEur / initialBooking.durationDays
        : initialBooking.fees.baseRentEur;
    const exactFees = this.feeCalculator.calculate(dailyRateApprox, initialBooking.durationDays);
    const expectedCents = Math.round(exactFees.totalChargedToCreatorEur * 100);

    if (
      typeof stripeSession.amountTotalCents === "number" &&
      stripeSession.amountTotalCents !== expectedCents
    ) {
      throw ApiError.conflict("Importo pagato su Stripe non coerente con il totale della prenotazione");
    }

    if (stripeSession.currency && stripeSession.currency.toLowerCase() !== "eur") {
      throw ApiError.conflict("Valuta della sessione Stripe non valida (attesa EUR)");
    }

    const now = new Date();
    const session = await mongoose.startSession();
    let conflictOnConfirmation = false;
    let conflictReason =
      "Le date selezionate sono diventate indisponibili prima della conferma (UC-05 Eccezione 4)";

    try {
      await session.withTransaction(async () => {
        const bookingInTx = await BookingModel.findById(initialBooking._id).session(session).exec();
        if (!bookingInTx) {
          throw ApiError.notFound("Prenotazione non trovata");
        }

        if (
          bookingInTx.status === BookingStatus.CONFIRMED &&
          bookingInTx.payment.status === PaymentStatus.PAID
        ) {
          return;
        }

        if (bookingInTx.status !== BookingStatus.PENDING_PAYMENT) {
          conflictOnConfirmation = true;
          conflictReason = `Prenotazione non più confermabile (stato attuale: ${bookingInTx.status})`;
          return;
        }

        try {
          await this.bookingService.assertSpaceAvailabilityForConfirmation(bookingInTx, session);
        } catch (availErr) {
          if (availErr instanceof ApiError && availErr.code === ErrorCode.DOUBLE_BOOKING) {
            conflictOnConfirmation = true;
            return;
          }
          throw availErr;
        }

        await PaymentTransactionModel.create(
          [
            {
              bookingId: bookingInTx._id,
              creatorId: bookingInTx.creatorId,
              landlordId: bookingInTx.landlordId,
              spaceId: bookingInTx.spaceId,
              provider: STRIPE_PROVIDER_NAME,
              externalSessionId: stripeSession.sessionId,
              ...(stripeSession.paymentIntentId
                ? { externalPaymentIntentId: stripeSession.paymentIntentId }
                : {}),
              receiptId,
              status: PaymentStatus.PAID,
              fees: exactFees,
              processedAt: now
            }
          ],
          { session }
        );

        bookingInTx.fees = {
          baseRentEur: exactFees.baseRentEur,
          creatorFeeEur: exactFees.creatorFeeEur,
          landlordFeeEur: exactFees.landlordFeeEur,
          totalChargedToCreatorEur: exactFees.totalChargedToCreatorEur,
          netPayoutToLandlordEur: exactFees.netPayoutToLandlordEur
        };
        bookingInTx.payment = {
          status: PaymentStatus.PAID,
          receiptId,
          provider: STRIPE_PROVIDER_NAME,
          paidAt: now
        };
        bookingInTx.status = BookingStatus.CONFIRMED;
        await bookingInTx.save({ session });
      });
      const confirmedSpace = await SpaceModel.findById(initialBooking.spaceId).select("title").lean().exec();
      await this.notificationService
        .notifyBookingConfirmed({
          creatorId: initialBooking.creatorId,
          landlordId: initialBooking.landlordId,
          bookingId: initialBooking._id,
          spaceTitle: confirmedSpace?.title ?? "Locale",
          startDate: initialBooking.startDate,
          endDate: initialBooking.endDate
        })
        .catch(() => undefined);
    } catch (txError) {
      if (!isDuplicateKeyError(txError)) {
        throw txError;
      }
      // Un'altra chiamata concorrente (es. webhook vs confirm-session) ha già confermato la stessa sessione
    } finally {
      await session.endSession();
    }

    if (conflictOnConfirmation) {
      let refundFailureReason = conflictReason;
      if (stripeSession.paymentIntentId) {
        try {
          const refund = await this.stripeGateway.refundPaymentIntent(
            stripeSession.paymentIntentId,
            "duplicate"
          );
          refundFailureReason = `${conflictReason}. Rimborso automatico Stripe eseguito (${refund.refundId}, stato: ${refund.status})`;
        } catch (refundErr) {
          const errDetail = refundErr instanceof Error ? refundErr.message : "errore sconosciuto";
          refundFailureReason = `${conflictReason}. Tentativo rimborso automatico fallito: ${errDetail}`;
        }
      }

      await PaymentTransactionModel.create({
        bookingId: new Types.ObjectId(initialBooking._id.toString()),
        creatorId: initialBooking.creatorId,
        landlordId: initialBooking.landlordId,
        spaceId: initialBooking.spaceId,
        provider: STRIPE_PROVIDER_NAME,
        externalSessionId: stripeSession.sessionId,
        ...(stripeSession.paymentIntentId
          ? { externalPaymentIntentId: stripeSession.paymentIntentId }
          : {}),
        receiptId,
        status: PaymentStatus.REFUNDED,
        failureReason: refundFailureReason.slice(0, 500),
        fees: exactFees,
        processedAt: new Date()
      });

      const nextBookingStatus =
        initialBooking.status === BookingStatus.PENDING_PAYMENT
          ? BookingStatus.PENDING_PAYMENT
          : initialBooking.status;

      await BookingModel.findByIdAndUpdate(initialBooking._id, {
        status: nextBookingStatus,
        "payment.status": PaymentStatus.REFUNDED,
        "payment.receiptId": receiptId,
        "payment.provider": STRIPE_PROVIDER_NAME
      }).exec();

      throw new ApiError(
        409,
        ErrorCode.DOUBLE_BOOKING,
        "Le date selezionate sono diventate indisponibili durante il pagamento: rimborso automatico Stripe avviato e prenotazione non confermata"
      );
    }

    const confirmedBookingDto = await this.bookingService.getBookingByIdForUser(expectedBookingId, {
      userId: ownerCreatorId,
      roles: [UserRole.CREATOR]
    });

    const paidTx = await PaymentTransactionModel.findOne({
      bookingId: initialBooking._id,
      status: PaymentStatus.PAID
    })
      .sort({ createdAt: -1 })
      .exec();

    if (!paidTx) {
      throw new ApiError(500, ErrorCode.INTERNAL_SERVER_ERROR, "Transazione Stripe non trovata");
    }

    return {
      booking: confirmedBookingDto,
      transaction: mapTransactionToDto(paidTx)
    };
  }

  async checkoutSimulatedPayment(
    creatorId: string,
    input: CheckoutPaymentInput
  ): Promise<PaymentCheckoutResultDto> {
    const initialBooking = await BookingModel.findById(input.bookingId).exec();
    if (!initialBooking) {
      throw ApiError.notFound("Prenotazione non trovata");
    }

    if (initialBooking.creatorId.toString() !== creatorId) {
      throw ApiError.forbidden("Solo il Creatore titolare può effettuare il pagamento di questa prenotazione");
    }

    // Idempotenza: se la prenotazione è già confermata e pagata, restituisce la transazione esistente
    if (
      initialBooking.status === BookingStatus.CONFIRMED &&
      initialBooking.payment.status === PaymentStatus.PAID
    ) {
      const existingPaidTx = await PaymentTransactionModel.findOne({
        bookingId: initialBooking._id,
        status: PaymentStatus.PAID
      })
        .sort({ createdAt: -1 })
        .exec();

      if (existingPaidTx) {
        const bookingDto = await this.bookingService.getBookingByIdForUser(input.bookingId, {
          userId: creatorId,
          roles: [UserRole.CREATOR]
        });
        return {
          booking: bookingDto,
          transaction: mapTransactionToDto(existingPaidTx)
        };
      }
    }

    // Idempotenza per idempotencyKey già processata
    if (input.idempotencyKey) {
      const existingByKey = await PaymentTransactionModel.findOne({
        bookingId: initialBooking._id,
        idempotencyKey: input.idempotencyKey
      }).exec();

      if (existingByKey && existingByKey.status === PaymentStatus.PAID) {
        const bookingDto = await this.bookingService.getBookingByIdForUser(input.bookingId, {
          userId: creatorId,
          roles: [UserRole.CREATOR]
        });
        return {
          booking: bookingDto,
          transaction: mapTransactionToDto(existingByKey)
        };
      }
    }

    // Il contratto simulato deve essere stato accettato prima del pagamento (AC-US03-03, AC-US03-04)
    if (initialBooking.status === BookingStatus.PENDING_SIGNATURE) {
      throw ApiError.conflict(
        "È necessario accettare il contratto simulato prima di procedere al pagamento"
      );
    }

    if (initialBooking.status !== BookingStatus.PENDING_PAYMENT) {
      throw ApiError.conflict(
        `Impossibile eseguire il checkout per una prenotazione in stato ${initialBooking.status}`
      );
    }

    const dailyRateApprox =
      initialBooking.durationDays > 0
        ? initialBooking.fees.baseRentEur / initialBooking.durationDays
        : initialBooking.fees.baseRentEur;
    const exactFees = this.feeCalculator.calculate(dailyRateApprox, initialBooking.durationDays);

    // Simula la chiamata al gateway esterno fuori dalla transazione DB
    const gatewayResult = await this.gatewaySimulator.authorize({
      bookingId: initialBooking._id.toString(),
      amountEur: exactFees.totalChargedToCreatorEur,
      simulatedOutcome: input.simulatedOutcome
    });

    // Ramo 1: Pagamento simulato FAILED o TIMEOUT -> mantiene non confermata la prenotazione
    if (gatewayResult.status !== PaymentStatus.PAID) {
      await PaymentTransactionModel.create({
        bookingId: initialBooking._id,
        creatorId: initialBooking.creatorId,
        landlordId: initialBooking.landlordId,
        spaceId: initialBooking.spaceId,
        provider: gatewayResult.provider,
        ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
        status: gatewayResult.status,
        failureReason: gatewayResult.failureReason,
        fees: exactFees,
        processedAt: gatewayResult.processedAt
      });

      initialBooking.payment.status = gatewayResult.status;
      initialBooking.payment.provider = gatewayResult.provider;
      await initialBooking.save();

      throw new ApiError(
        402,
        ErrorCode.PAYMENT_FAILED,
        gatewayResult.failureReason ||
          "Pagamento simulato non riuscito: la prenotazione resta non confermata"
      );
    }

    // Ramo 2: Pagamento simulato PAID -> verifica atomica disponibilità e conferma in transazione ACID
    const session = await mongoose.startSession();
    let conflictOnConfirmation = false;

    try {
      await session.withTransaction(async () => {
        const bookingInTx = await BookingModel.findById(initialBooking._id).session(session).exec();
        if (!bookingInTx) {
          throw ApiError.notFound("Prenotazione non trovata");
        }

        if (
          bookingInTx.status === BookingStatus.CONFIRMED &&
          bookingInTx.payment.status === PaymentStatus.PAID
        ) {
          return;
        }

        if (bookingInTx.status !== BookingStatus.PENDING_PAYMENT) {
          throw ApiError.conflict(
            `Stato prenotazione non compatibile con la conferma: ${bookingInTx.status}`
          );
        }

        try {
          await this.bookingService.assertSpaceAvailabilityForConfirmation(bookingInTx, session);
        } catch (availErr) {
          if (availErr instanceof ApiError && availErr.code === ErrorCode.DOUBLE_BOOKING) {
            conflictOnConfirmation = true;
            return;
          }
          throw availErr;
        }

        await PaymentTransactionModel.create(
          [
            {
              bookingId: bookingInTx._id,
              creatorId: bookingInTx.creatorId,
              landlordId: bookingInTx.landlordId,
              spaceId: bookingInTx.spaceId,
              provider: gatewayResult.provider,
              ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
              receiptId: gatewayResult.receiptId,
              status: PaymentStatus.PAID,
              fees: exactFees,
              processedAt: gatewayResult.processedAt
            }
          ],
          { session }
        );

        bookingInTx.fees = {
          baseRentEur: exactFees.baseRentEur,
          creatorFeeEur: exactFees.creatorFeeEur,
          landlordFeeEur: exactFees.landlordFeeEur,
          totalChargedToCreatorEur: exactFees.totalChargedToCreatorEur,
          netPayoutToLandlordEur: exactFees.netPayoutToLandlordEur
        };
        bookingInTx.payment = {
          status: PaymentStatus.PAID,
          receiptId: gatewayResult.receiptId,
          provider: gatewayResult.provider,
          paidAt: gatewayResult.processedAt
        };
        bookingInTx.status = BookingStatus.CONFIRMED;
        await bookingInTx.save({ session });
      });
      const confirmedSpace = await SpaceModel.findById(initialBooking.spaceId).select("title").lean().exec();
      await this.notificationService
        .notifyBookingConfirmed({
          creatorId: initialBooking.creatorId,
          landlordId: initialBooking.landlordId,
          bookingId: initialBooking._id,
          spaceTitle: confirmedSpace?.title ?? "Locale",
          startDate: initialBooking.startDate,
          endDate: initialBooking.endDate
        })
        .catch(() => undefined);
    } finally {
      await session.endSession();
    }

    // UC-05 Eccezione 4: le date sono diventate indisponibili prima della conferma ->
    // annulla gli effetti del pagamento simulato (REFUNDED) e mantiene non confermata la prenotazione.
    if (conflictOnConfirmation) {
      await PaymentTransactionModel.create({
        bookingId: new Types.ObjectId(initialBooking._id.toString()),
        creatorId: initialBooking.creatorId,
        landlordId: initialBooking.landlordId,
        spaceId: initialBooking.spaceId,
        provider: gatewayResult.provider,
        ...(input.idempotencyKey ? { idempotencyKey: input.idempotencyKey } : {}),
        receiptId: gatewayResult.receiptId,
        status: PaymentStatus.REFUNDED,
        failureReason:
          "Effetti del pagamento simulato annullati: le date del locale sono diventate indisponibili (UC-05 Eccezione 4)",
        fees: exactFees,
        processedAt: new Date()
      });

      await BookingModel.findByIdAndUpdate(initialBooking._id, {
        status: BookingStatus.PENDING_PAYMENT,
        "payment.status": PaymentStatus.REFUNDED,
        "payment.receiptId": gatewayResult.receiptId,
        "payment.provider": gatewayResult.provider
      }).exec();

      throw new ApiError(
        409,
        ErrorCode.DOUBLE_BOOKING,
        "Le date selezionate sono diventate indisponibili prima della conferma: pagamento simulato stornato e prenotazione non confermata"
      );
    }

    const confirmedBookingDto = await this.bookingService.getBookingByIdForUser(
      initialBooking._id.toString(),
      {
        userId: creatorId,
        roles: [UserRole.CREATOR]
      }
    );

    const paidTx = await PaymentTransactionModel.findOne({
      bookingId: initialBooking._id,
      status: PaymentStatus.PAID
    })
      .sort({ createdAt: -1 })
      .exec();

    if (!paidTx) {
      throw new ApiError(500, ErrorCode.INTERNAL_SERVER_ERROR, "Transazione di pagamento non trovata");
    }

    return {
      booking: confirmedBookingDto,
      transaction: mapTransactionToDto(paidTx)
    };
  }

  async listTransactionsForBooking(
    bookingId: string,
    authUser: { userId: string; roles: UserRole[] }
  ): Promise<{ data: PaymentTransactionDto[] }> {
    const booking = await BookingModel.findById(bookingId).exec();
    if (!booking) {
      throw ApiError.notFound("Prenotazione non trovata");
    }

    const isCreator = booking.creatorId.toString() === authUser.userId;
    const isLandlord = booking.landlordId.toString() === authUser.userId;
    const isAdmin = authUser.roles.includes(UserRole.ADMIN);

    if (!isCreator && !isLandlord && !isAdmin) {
      throw ApiError.forbidden(
        "Non sei autorizzato a consultare lo storico pagamenti di questa prenotazione"
      );
    }

    const transactions = await PaymentTransactionModel.find({ bookingId: booking._id })
      .sort({ createdAt: -1 })
      .exec();

    return {
      data: transactions.map(mapTransactionToDto)
    };
  }
}
