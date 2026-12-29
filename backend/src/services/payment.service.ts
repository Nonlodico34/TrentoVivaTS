import mongoose, { Types } from "mongoose";
import { UserRole } from "../constants/roles";
import { BookingStatus, PaymentStatus } from "../constants/statuses";
import { ApiError } from "../errors/ApiError";
import { ErrorCode } from "../errors/errorCodes";
import { BookingModel, IPaymentTransaction, PaymentTransactionModel } from "../models";
import { BookingDetailDto, BookingService } from "./booking.service";
import { FeeCalculatorService } from "./feeCalculator.service";
import {
  PaymentGatewaySimulator,
  SimulatedGatewayOutcome
} from "./paymentGateway.simulator";

export interface PaymentTransactionDto {
  id: string;
  bookingId: string;
  status: PaymentStatus;
  receiptId?: string;
  provider: string;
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

function mapTransactionToDto(tx: IPaymentTransaction): PaymentTransactionDto {
  return {
    id: tx._id.toString(),
    bookingId: tx.bookingId.toString(),
    status: tx.status,
    ...(tx.receiptId ? { receiptId: tx.receiptId } : {}),
    provider: tx.provider,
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

export class PaymentService {
  constructor(
    private readonly bookingService: BookingService = new BookingService(),
    private readonly feeCalculator: FeeCalculatorService = new FeeCalculatorService(),
    private readonly gatewaySimulator: PaymentGatewaySimulator = new PaymentGatewaySimulator()
  ) {}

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
