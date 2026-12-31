import { NotificationService } from "./notification.service";
import mongoose from "mongoose";
import { UserRole } from "../constants/roles";
import { BookingStatus, PaymentStatus } from "../constants/statuses";
import { ApiError } from "../errors/ApiError";
import {
  BookingModel,
  ContractModel,
  IBooking,
  IContract,
  ISpace,
  IUser,
  SpaceModel,
  UserModel
} from "../models";
import { BookingDetailDto, BookingService } from "./booking.service";
import {
  computeContractIntegrityHash,
  ContractTemplateData,
  DocumentRendererService,
  HandoverReportTemplateData,
  ReceiptTemplateData,
  TaxReceipt730TemplateData
} from "./documentRenderer.service";

export interface BookingContractDto {
  id: string;
  bookingId: string;
  contractNumber: string;
  renderedHtml: string;
  isSigned: boolean;
  signedAt?: string;
  signedByUserId?: string;
  signerIp?: string;
  integrityHash?: string;
  createdAt: string;
  updatedAt: string;
}

export interface AcceptContractResultDto {
  booking: BookingDetailDto;
  contract: BookingContractDto;
}

function mapContractToDto(contract: IContract): BookingContractDto {
  return {
    id: contract._id.toString(),
    bookingId: contract.bookingId.toString(),
    contractNumber: contract.contractNumber,
    renderedHtml: contract.renderedHtml,
    isSigned: contract.isSigned,
    ...(contract.signedAt ? { signedAt: contract.signedAt.toISOString() } : {}),
    ...(contract.signedByUserId ? { signedByUserId: contract.signedByUserId.toString() } : {}),
    ...(contract.signerIp ? { signerIp: contract.signerIp } : {}),
    ...(contract.integrityHash ? { integrityHash: contract.integrityHash } : {}),
    createdAt: contract.createdAt.toISOString(),
    updatedAt: contract.updatedAt.toISOString()
  };
}

export class ContractService {
  private readonly notificationService: NotificationService = new NotificationService();
  constructor(
    private readonly bookingService: BookingService = new BookingService(),
    private readonly renderer: DocumentRendererService = new DocumentRendererService()
  ) {}

  private async loadBookingContext(bookingId: string): Promise<{
    booking: IBooking;
    space: ISpace;
    creator: IUser;
    landlord: IUser;
  }> {
    const booking = await BookingModel.findById(bookingId).exec();
    if (!booking) {
      throw ApiError.notFound("Prenotazione non trovata");
    }

    const [space, creator, landlord] = await Promise.all([
      SpaceModel.findById(booking.spaceId).exec(),
      UserModel.findById(booking.creatorId).exec(),
      UserModel.findById(booking.landlordId).exec()
    ]);

    if (!space || !creator || !landlord) {
      throw ApiError.notFound("Dati collegati alla prenotazione (locale o utenti) non trovati");
    }

    return { booking, space, creator, landlord };
  }

  private assertCanViewBooking(
    booking: IBooking,
    requester: { userId: string; roles: UserRole[] }
  ): void {
    const isCreator = booking.creatorId.toString() === requester.userId;
    const isLandlord = booking.landlordId.toString() === requester.userId;
    const isAdmin = requester.roles.includes(UserRole.ADMIN);

    if (!isCreator && !isLandlord && !isAdmin) {
      throw ApiError.forbidden("Non sei autorizzato ad accedere ai documenti di questa prenotazione");
    }
  }

  private buildContractTemplateData(
    booking: IBooking,
    space: ISpace,
    creator: IUser,
    landlord: IUser,
    contractNumber: string,
    isSigned: boolean,
    signedAt?: Date,
    signerIp?: string
  ): ContractTemplateData {
    return {
      contractNumber,
      bookingId: booking._id.toString(),
      spaceTitle: space.title,
      spaceAddress: space.address,
      spaceDistrict: space.district,
      creatorName: creator.fullName,
      creatorOrganization: creator.organizationName,
      creatorFiscalCode: creator.vatOrTaxCode,
      creatorVatNumber: creator.vatNumber,
      creatorAddress: creator.fiscalAddress,
      creatorCountry: creator.fiscalCountry,
      landlordName: landlord.fullName,
      landlordOrganization: landlord.organizationName,
      landlordFiscalCode: landlord.vatOrTaxCode,
      landlordVatNumber: landlord.vatNumber,
      landlordAddress: landlord.fiscalAddress,
      landlordCountry: landlord.fiscalCountry,
      transienceReason: booking.transienceReason,
      spaceCadastralData: space.contractDetails?.cadastralData,
      spaceIntendedUse: space.contractDetails?.intendedUse,
      spaceSetupHours: space.contractDetails?.setupHours,
      spaceOpeningHours: space.contractDetails?.openingHours,
      spaceHandoverHours: space.contractDetails?.handoverHours,
      spaceSecurityDepositEur: space.contractDetails?.securityDepositEur ?? 0,
      spaceRcInsuranceRequired: space.contractDetails?.rcInsuranceRequired ?? false,
      spaceRcInsuranceMinCoverageEur: space.contractDetails?.rcInsuranceMinCoverageEur,
      spaceUtilitiesIncluded: space.contractDetails?.utilitiesIncluded ?? true,
      spaceCancellationPenaltyPolicy: space.contractDetails?.cancellationPenaltyPolicy,
      startDate: new Date(booking.startDate).toISOString().slice(0, 10),
      endDate: new Date(booking.endDate).toISOString().slice(0, 10),
      durationDays: booking.durationDays,
      baseRentEur: booking.fees.baseRentEur,
      creatorFeeEur: booking.fees.creatorFeeEur,
      landlordFeeEur: booking.fees.landlordFeeEur,
      totalChargedToCreatorEur: booking.fees.totalChargedToCreatorEur,
      netPayoutToLandlordEur: booking.fees.netPayoutToLandlordEur,
      isSigned,
      ...(signedAt ? { signedAt: signedAt.toISOString() } : {}),
      ...(signerIp ? { signerIp } : {})
    };
  }

  async getOrCreateContractForBooking(
    bookingId: string,
    requester: { userId: string; roles: UserRole[] }
  ): Promise<BookingContractDto> {
    const { booking, space, creator, landlord } = await this.loadBookingContext(bookingId);
    this.assertCanViewBooking(booking, requester);

    let contract = await ContractModel.findOne({ bookingId: booking._id }).exec();
    if (!contract) {
      const year = new Date().getUTCFullYear();
      const contractNumber = `TV-CTR-${year}-${booking._id.toString().slice(-6).toUpperCase()}`;
      const templateData = this.buildContractTemplateData(
        booking,
        space,
        creator,
        landlord,
        contractNumber,
        false
      );
      const renderedHtml = this.renderer.renderContractHtml(templateData);

      contract = await ContractModel.create({
        bookingId: booking._id,
        contractNumber,
        renderedHtml,
        isSigned: false
      });
    }

    return mapContractToDto(contract);
  }

  async acceptOrRejectContract(
    bookingId: string,
    requester: { userId: string; roles: UserRole[]; ipAddress?: string },
    input: { accepted?: boolean; rejectionReason?: string }
  ): Promise<AcceptContractResultDto> {
    const { booking, space, creator, landlord } = await this.loadBookingContext(bookingId);

    if (booking.creatorId.toString() !== requester.userId) {
      throw ApiError.forbidden("Solo il Creatore titolare può accettare o rifiutare il contratto");
    }

    const accepted = input.accepted ?? true;

    let contract = await ContractModel.findOne({ bookingId: booking._id }).exec();
    if (!contract) {
      const year = new Date().getUTCFullYear();
      const contractNumber = `TV-CTR-${year}-${booking._id.toString().slice(-6).toUpperCase()}`;
      const initialHtml = this.renderer.renderContractHtml(
        this.buildContractTemplateData(booking, space, creator, landlord, contractNumber, false)
      );
      contract = await ContractModel.create({
        bookingId: booking._id,
        contractNumber,
        renderedHtml: initialHtml,
        isSigned: false
      });
    }

    if (!accepted) {
      if (
        booking.status === BookingStatus.CONFIRMED ||
        booking.status === BookingStatus.ACTIVE ||
        booking.status === BookingStatus.COMPLETED
      ) {
        throw ApiError.conflict(
          `Impossibile rifiutare il contratto per una prenotazione in stato ${booking.status}`
        );
      }

      if (booking.status !== BookingStatus.CANCELLED) {
        booking.status = BookingStatus.CANCELLED;
        booking.cancelledAt = new Date();
        booking.cancellationReason =
          input.rejectionReason?.trim() || "Contratto simulato rifiutato dal Creatore";
        await booking.save();
      }

      const bookingDto = await this.bookingService.getBookingByIdForUser(bookingId, {
        userId: requester.userId,
        roles: requester.roles
      });

      return {
        booking: bookingDto,
        contract: mapContractToDto(contract)
      };
    }

    if (contract.isSigned && booking.status === BookingStatus.PENDING_PAYMENT) {
      const bookingDto = await this.bookingService.getBookingByIdForUser(bookingId, {
        userId: requester.userId,
        roles: requester.roles
      });
      return {
        booking: bookingDto,
        contract: mapContractToDto(contract)
      };
    }

    if (booking.status !== BookingStatus.PENDING_SIGNATURE) {
      throw ApiError.conflict(
        `Il contratto non può essere accettato quando la prenotazione è in stato ${booking.status}`
      );
    }

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const bookingInTx = await BookingModel.findById(booking._id).session(session).exec();
        const contractInTx = await ContractModel.findById(contract!._id).session(session).exec();
        if (!bookingInTx || !contractInTx) {
          throw ApiError.notFound("Prenotazione o contratto non trovato");
        }

        if (contractInTx.isSigned) {
          if (bookingInTx.status === BookingStatus.PENDING_PAYMENT) {
            return;
          }
          throw ApiError.conflict("Il contratto risulta già firmato e non può essere modificato");
        }

        await this.bookingService.assertSpaceAvailabilityForConfirmation(bookingInTx, session);

        const signedAt = new Date();
        const signerIp = requester.ipAddress?.trim() || undefined;
        const signedTemplateData = this.buildContractTemplateData(
          bookingInTx,
          space,
          creator,
          landlord,
          contractInTx.contractNumber,
          true,
          signedAt,
          signerIp
        );
        const integrityHash = computeContractIntegrityHash(signedTemplateData);

        contractInTx.isSigned = true;
        contractInTx.signedAt = signedAt;
        contractInTx.signedByUserId = new mongoose.Types.ObjectId(requester.userId);
        if (signerIp) {
          contractInTx.signerIp = signerIp;
        }
        contractInTx.integrityHash = integrityHash;
        contractInTx.renderedHtml = this.renderer.renderContractHtml(signedTemplateData);
        await contractInTx.save({ session });

        bookingInTx.status = BookingStatus.PENDING_PAYMENT;
        await bookingInTx.save({ session });
      });
    } finally {
      await session.endSession();
    }

    await this.notificationService
      .notifyLandlordContractSigned({
        landlordId: booking.landlordId,
        bookingId: booking._id,
        spaceTitle: space.title
      })
      .catch(() => undefined);

    const [updatedBookingDto, updatedContract] = await Promise.all([
      this.bookingService.getBookingByIdForUser(bookingId, {
        userId: requester.userId,
        roles: requester.roles
      }),
      ContractModel.findOne({ bookingId: booking._id }).exec()
    ]);

    return {
      booking: updatedBookingDto,
      contract: mapContractToDto(updatedContract ?? contract)
    };
  }

  async downloadContractDocument(
    bookingId: string,
    requester: { userId: string; roles: UserRole[] },
    format: "pdf" | "html"
  ): Promise<{ contentType: string; filename: string; content: Buffer | string }> {
    const { booking, space, creator, landlord } = await this.loadBookingContext(bookingId);
    this.assertCanViewBooking(booking, requester);

    const contractDto = await this.getOrCreateContractForBooking(bookingId, requester);
    const templateData = this.buildContractTemplateData(
      booking,
      space,
      creator,
      landlord,
      contractDto.contractNumber,
      contractDto.isSigned,
      contractDto.signedAt ? new Date(contractDto.signedAt) : undefined,
      contractDto.signerIp
    );

    if (format === "html") {
      return {
        contentType: "text/html; charset=utf-8",
        filename: `${contractDto.contractNumber}.html`,
        content: this.renderer.renderContractHtml(templateData)
      };
    }

    return {
      contentType: "application/pdf",
      filename: `${contractDto.contractNumber}.pdf`,
      content: await this.renderer.renderContractPdf(templateData)
    };
  }

  async downloadReceiptDocument(
    bookingId: string,
    requester: { userId: string; roles: UserRole[] },
    format: "pdf" | "html"
  ): Promise<{ contentType: string; filename: string; content: Buffer | string }> {
    const { booking, space, creator, landlord } = await this.loadBookingContext(bookingId);
    this.assertCanViewBooking(booking, requester);

    if (booking.payment.status !== PaymentStatus.PAID || !booking.payment.receiptId) {
      throw ApiError.conflict(
        "La ricevuta di pagamento è disponibile esclusivamente dopo il completamento del pagamento"
      );
    }

    const contract = await ContractModel.findOne({ bookingId: booking._id }).exec();
    const receiptData: ReceiptTemplateData = {
      receiptId: booking.payment.receiptId,
      bookingId: booking._id.toString(),
      contractNumber: contract?.contractNumber,
      spaceTitle: space.title,
      spaceAddress: space.address,
      creatorName: creator.fullName,
      creatorOrganization: creator.organizationName,
      landlordName: landlord.fullName,
      landlordOrganization: landlord.organizationName,
      startDate: new Date(booking.startDate).toISOString().slice(0, 10),
      endDate: new Date(booking.endDate).toISOString().slice(0, 10),
      durationDays: booking.durationDays,
      baseRentEur: booking.fees.baseRentEur,
      creatorFeeEur: booking.fees.creatorFeeEur,
      landlordFeeEur: booking.fees.landlordFeeEur,
      totalChargedToCreatorEur: booking.fees.totalChargedToCreatorEur,
      netPayoutToLandlordEur: booking.fees.netPayoutToLandlordEur,
      provider: booking.payment.provider,
      paidAt: (booking.payment.paidAt ?? booking.updatedAt).toISOString()
    };

    if (format === "html") {
      return {
        contentType: "text/html; charset=utf-8",
        filename: `${booking.payment.receiptId}.html`,
        content: this.renderer.renderReceiptHtml(receiptData)
      };
    }

    return {
      contentType: "application/pdf",
      filename: `${booking.payment.receiptId}.pdf`,
      content: await this.renderer.renderReceiptPdf(receiptData)
    };
  }

  async downloadTaxReceipt730Pdf(
    bookingId: string,
    requester: { userId: string; roles: UserRole[] }
  ): Promise<{ contentType: string; filename: string; content: Buffer }> {
    const { booking, space, creator, landlord } = await this.loadBookingContext(bookingId);
    if (booking.landlordId.toString() !== requester.userId) {
      throw ApiError.forbidden(
        "La ricevuta fiscale 730 è accessibile esclusivamente al Proprietario titolare della prenotazione"
      );
    }
    if (booking.payment.status !== PaymentStatus.PAID) {
      throw ApiError.conflict(
        "La ricevuta fiscale 730 è disponibile solo per prenotazioni regolarmente pagate"
      );
    }
    const contract = await ContractModel.findOne({ bookingId: booking._id }).exec();
    const paidDate = booking.payment.paidAt ?? booking.updatedAt;
    const fiscalYear = paidDate.getUTCFullYear();
    const receiptNumber = `TV-730-${fiscalYear}-${booking._id.toString().slice(-6).toUpperCase()}`;
    const taxData: TaxReceipt730TemplateData = {
      receiptNumber,
      fiscalYear,
      bookingId: booking._id.toString(),
      contractNumber: contract?.contractNumber,
      landlordName: landlord.fullName,
      landlordFiscalCode: landlord.vatOrTaxCode || "NON_INDICATO",
      creatorName: creator.organizationName || creator.fullName,
      creatorFiscalCode: creator.vatOrTaxCode || "NON_INDICATO",
      spaceTitle: space.title,
      spaceAddress: space.address,
      spaceDistrict: space.district,
      startDate: new Date(booking.startDate).toISOString().slice(0, 10),
      endDate: new Date(booking.endDate).toISOString().slice(0, 10),
      durationDays: booking.durationDays,
      grossRentEur: booking.fees.baseRentEur,
      platformCommissionEur: booking.fees.landlordFeeEur,
      netLandlordIncomeEur: booking.fees.netPayoutToLandlordEur,
      paidAt: paidDate.toISOString().slice(0, 10)
    };
    return {
      contentType: "application/pdf",
      filename: `${receiptNumber}.pdf`,
      content: await this.renderer.renderTaxReceipt730Pdf(taxData)
    };
  }

  async downloadHandoverReportPdf(
    bookingId: string,
    requester: { userId: string; roles: UserRole[] }
  ): Promise<{ contentType: string; filename: string; content: Buffer }> {
    const { booking, space, creator, landlord } = await this.loadBookingContext(bookingId);
    this.assertCanViewBooking(booking, requester);

    const contract = await ContractModel.findOne({ bookingId: booking._id }).exec();
    const year = new Date(booking.startDate).getUTCFullYear();
    const reportNumber = `TV-VRB-${year}-${booking._id.toString().slice(-6).toUpperCase()}`;

    const reportData: HandoverReportTemplateData = {
      reportNumber,
      bookingId: booking._id.toString(),
      contractNumber: contract?.contractNumber,
      spaceTitle: space.title,
      spaceAddress: space.address,
      spaceDistrict: space.district,
      cadastralData: space.contractDetails?.cadastralData,
      intendedUse: space.contractDetails?.intendedUse,
      setupHours: space.contractDetails?.setupHours,
      openingHours: space.contractDetails?.openingHours,
      handoverHours: space.contractDetails?.handoverHours,
      securityDepositEur: space.contractDetails?.securityDepositEur ?? 0,
      utilitiesIncluded: space.contractDetails?.utilitiesIncluded ?? true,
      landlordName: landlord.fullName,
      landlordOrganization: landlord.organizationName,
      creatorName: creator.fullName,
      creatorOrganization: creator.organizationName,
      startDate: new Date(booking.startDate).toISOString().slice(0, 10),
      endDate: new Date(booking.endDate).toISOString().slice(0, 10),
      durationDays: booking.durationDays
    };

    return {
      contentType: "application/pdf",
      filename: `${reportNumber}.pdf`,
      content: await this.renderer.renderHandoverReportPdf(reportData)
    };
  }
}