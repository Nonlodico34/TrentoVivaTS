import { NotificationService } from "./notification.service";
import { Types } from "mongoose";
import { BookingStatus, PaymentStatus } from "../constants/statuses";
import { ApiError } from "../errors/ApiError";
import { ErrorCode } from "../errors/errorCodes";
import { BookingModel, EventModel, SpaceModel } from "../models";
import { CreatePopupInput, UpdatePopupInput } from "../validators/popup.validator";
import { EventDetailDto, EventService } from "./event.service";

export class PopupService {
  private readonly notificationService: NotificationService = new NotificationService();
  constructor(
    private readonly eventService: EventService = new EventService()
  ) {}

  async getPopupByBookingId(bookingId: string, creatorId: string): Promise<EventDetailDto> {
    const booking = await BookingModel.findById(bookingId).exec();
    if (!booking) {
      throw ApiError.notFound("Prenotazione non trovata");
    }
    if (booking.creatorId.toString() !== creatorId) {
      throw ApiError.forbidden("Solo il Creatore titolare della prenotazione può gestire questo Pop-Up Store");
    }
    const ev = await EventModel.findOne({ bookingId: new Types.ObjectId(bookingId) }).exec();
    if (!ev) {
      throw new ApiError(404, ErrorCode.EVENT_NOT_FOUND, "Nessuna scheda Pop-Up Store associata a questa prenotazione");
    }
    return this.eventService.getPublicEventById(ev._id.toString(), { userId: creatorId });
  }

  async createPopupForBooking(bookingId: string, creatorId: string, input: CreatePopupInput): Promise<EventDetailDto> {
    const booking = await BookingModel.findById(bookingId).exec();
    if (!booking) {
      throw ApiError.notFound("Prenotazione non trovata");
    }
    if (booking.creatorId.toString() !== creatorId) {
      throw ApiError.forbidden("Solo il Creatore titolare della prenotazione può pubblicare il Pop-Up Store");
    }
    const isConfirmedOrActive = booking.status === BookingStatus.CONFIRMED || booking.status === BookingStatus.ACTIVE;
    if (!isConfirmedOrActive || booking.payment.status !== PaymentStatus.PAID) {
      throw ApiError.conflict("La scheda Pop-Up Store può essere pubblicata solo per prenotazioni confermate (CONFIRMED/ACTIVE)");
    }
    const existing = await EventModel.findOne({ bookingId: booking._id }).exec();
    if (existing) {
      throw ApiError.conflict("Esiste già una scheda Pop-Up Store pubblicata per questa prenotazione");
    }
    const space = await SpaceModel.findById(booking.spaceId).exec();
    if (!space) {
      throw new ApiError(404, ErrorCode.SPACE_NOT_FOUND, "Locale associato alla prenotazione non trovato");
    }
    const spacePhotos = (space.media ?? []).filter((m) => m.kind === "PHOTO").map((m) => m.url).slice(0, 5);
    const inputImages = Array.isArray(input.imageUrls)
      ? Array.from(new Set(input.imageUrls.map((u) => u.trim()).filter(Boolean))).slice(0, 5)
      : (input.coverImageUrl?.trim() ? [input.coverImageUrl.trim()] : spacePhotos);
    const defaultPhoto = inputImages[0];
    const created = await EventModel.create({
      bookingId: booking._id,
      spaceId: space._id,
      creatorId: booking.creatorId,
      title: input.title,
      description: input.description,
      category: input.category,
      openingHours: input.openingHours,
      ...(defaultPhoto ? { coverImageUrl: defaultPhoto } : {}),
      imageUrls: inputImages,
      address: space.address,
      district: space.district,
      location: space.location,
      startDate: booking.startDate,
      endDate: booking.endDate,
      isPublished: true
    });
    await this.notificationService
      .notifyLandlordPopupPublished({
        landlordId: booking.landlordId,
        eventId: created._id,
        popupTitle: created.title,
        spaceTitle: space.title
      })
      .catch(() => undefined);

    return this.eventService.getPublicEventById(created._id.toString(), { userId: creatorId });
  }

  async updatePopupForBooking(bookingId: string, creatorId: string, input: UpdatePopupInput): Promise<EventDetailDto> {
    const booking = await BookingModel.findById(bookingId).exec();
    if (!booking) {
      throw ApiError.notFound("Prenotazione non trovata");
    }
    if (booking.creatorId.toString() !== creatorId) {
      throw ApiError.forbidden("Solo il Creatore titolare della prenotazione può modificare il Pop-Up Store");
    }
    if (booking.status !== BookingStatus.CONFIRMED && booking.status !== BookingStatus.ACTIVE) {
      throw ApiError.conflict("Impossibile aggiornare un Pop-Up Store legato a una prenotazione non attiva o annullata");
    }
    const ev = await EventModel.findOne({ bookingId: booking._id }).exec();
    if (!ev) {
      throw new ApiError(404, ErrorCode.EVENT_NOT_FOUND, "Scheda Pop-Up Store non trovata per questa prenotazione");
    }
    if (input.title !== undefined) ev.title = input.title;
    if (input.description !== undefined) ev.description = input.description;
    if (input.category !== undefined) ev.category = input.category;
    if (input.openingHours !== undefined) ev.openingHours = input.openingHours;
    if (input.imageUrls !== undefined) {
      const nextImages = Array.from(new Set(input.imageUrls.map((u) => u.trim()).filter(Boolean))).slice(0, 5);
      ev.imageUrls = nextImages;
      ev.coverImageUrl = nextImages[0] ?? undefined;
    } else if (input.coverImageUrl !== undefined) {
      ev.coverImageUrl = input.coverImageUrl;
      ev.imageUrls = input.coverImageUrl ? [input.coverImageUrl] : [];
    }
    if (input.isPublished !== undefined) {
      if (input.isPublished && ev.isHiddenByAdmin) {
        throw ApiError.forbidden(
          "Questo Pop-Up Store è stato sospeso da un amministratore e non può essere ripubblicato autonomamente."
        );
      }
      ev.isPublished = input.isPublished;
    }
    await ev.save();
    return this.eventService.getPublicEventById(ev._id.toString(), { userId: creatorId });
  }
}
