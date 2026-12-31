import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Types } from "mongoose";
import { ApiError } from "../errors/ApiError";
import { ErrorCode } from "../errors/errorCodes";
import { MAX_EVENT_COVER_BYTES } from "../middlewares/eventMediaUpload";
import { EventModel, EventSourceType, UserModel } from "../models";
import {
  EnrichedEventRecord,
  EventCreatorPublicInfo,
  EventRepository,
  EventSearchCriteria,
  EventSpacePublicInfo,
  endOfUtcDay,
  startOfUtcDay
} from "../repositories/event.repository";
import { defaultGeocodingService } from "./geocoding.service";

export interface EventSummaryDto {
  id: string;
  sourceType: EventSourceType;
  bookingId: string | null;
  spaceId: string | null;
  creatorId: string | null;
  organizerName: string | null;
  venueName: string | null;
  title: string;
  description: string;
  category: string;
  openingHours: string;
  coverImageUrl: string | null;
  imageUrls: string[];
  address: string;
  district: string;
  location: {
    type: "Point";
    coordinates: [number, number];
  };
  startDate: string;
  endDate: string;
  isPublished: boolean;
  isHiddenByAdmin?: boolean;
  hiddenReason?: string;
  isActiveToday: boolean;
}

export interface EventDetailDto extends EventSummaryDto {
  creator: EventCreatorPublicInfo | null;
  space: EventSpacePublicInfo | null;
  createdAt: string;
  updatedAt: string;
}

export interface PaginatedEventsResponseDto {
  data: EventSummaryDto[];
  meta: {
    page: number;
    limit: number;
    totalItems: number;
    totalPages: number;
  };
}

export interface RecommendedEventsResponseDto {
  data: EventSummaryDto[];
  meta: {
    totalItems: number;
    personalized: boolean;
    matchedCategories: string[];
  };
}

export interface CreateAdminCustomEventInput {
  title: string;
  description: string;
  category: string;
  openingHours: string;
  address: string;
  district: string;
  startDate: string;
  endDate: string;
  coverImageUrl?: string;
  imageUrls?: string[];
  organizerName?: string;
  venueName?: string;
  isPublished?: boolean;
}

export interface UpdateAdminCustomEventInput {
  title?: string;
  description?: string;
  category?: string;
  openingHours?: string;
  address?: string;
  district?: string;
  startDate?: string;
  endDate?: string;
  coverImageUrl?: string | null;
  imageUrls?: string[];
  organizerName?: string | null;
  venueName?: string | null;
  isPublished?: boolean;
}

export interface UploadedEventCoverFile {
  originalname: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

interface DetectedImageFormat {
  ext: ".jpg" | ".png" | ".webp";
  mimeType: "image/jpeg" | "image/png" | "image/webp";
}

function toIsoDateOnly(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function parseIsoDay(raw: string): Date {
  return new Date(`${raw}T00:00:00.000Z`);
}

function detectImageFormat(buffer: Buffer): DetectedImageFormat | null {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return { ext: ".jpg", mimeType: "image/jpeg" };
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ext: ".png", mimeType: "image/png" };
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { ext: ".webp", mimeType: "image/webp" };
  }
  return null;
}

function safeRemoveLocalEventFile(
  uploadsRoot: string,
  eventId: string,
  coverImageUrl?: string
): void {
  if (!coverImageUrl || !coverImageUrl.startsWith(`/uploads/events/${eventId}/`)) {
    return;
  }
  const eventDir = path.resolve(uploadsRoot, "events", eventId);
  const relative = coverImageUrl.replace(/^\/uploads\//, "");
  const filePath = path.resolve(uploadsRoot, relative);
  if (!filePath.startsWith(eventDir + path.sep)) {
    return;
  }
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch {
    // Evita di bloccare l'operazione se il file su disco non esiste più
  }
}

function safeRemoveEventDir(uploadsRoot: string, eventId: string): void {
  const eventsBase = path.resolve(uploadsRoot, "events");
  const eventDir = path.resolve(eventsBase, eventId);
  if (!eventDir.startsWith(eventsBase + path.sep)) {
    return;
  }
  try {
    if (fs.existsSync(eventDir)) {
      fs.rmSync(eventDir, { recursive: true, force: true });
    }
  } catch {
    // Best-effort cleanup
  }
}

export function mapEventRecordToSummaryDto(record: EnrichedEventRecord): EventSummaryDto {
  const { event, isActiveToday } = record;
  return {
    id: event._id.toString(),
    sourceType: event.sourceType ?? "POPUP_BOOKING",
    bookingId: event.bookingId ? event.bookingId.toString() : null,
    spaceId: event.spaceId ? event.spaceId.toString() : null,
    creatorId: event.creatorId ? event.creatorId.toString() : null,
    organizerName: event.organizerName ?? null,
    venueName: event.venueName ?? null,
    title: event.title,
    description: event.description,
    category: event.category,
    openingHours: event.openingHours,
    coverImageUrl: (event.imageUrls && event.imageUrls.length > 0 ? event.imageUrls[0] : event.coverImageUrl) ?? null,
    imageUrls: (event.imageUrls && event.imageUrls.length > 0 ? event.imageUrls : (event.coverImageUrl ? [event.coverImageUrl] : [])).slice(0, 5),
    address: event.address,
    district: event.district,
    location: {
      type: "Point",
      coordinates: [event.location.coordinates[0], event.location.coordinates[1]]
    },
    startDate: toIsoDateOnly(event.startDate),
    endDate: toIsoDateOnly(event.endDate),
    isPublished: event.isPublished,
    ...(event.isHiddenByAdmin ? { isHiddenByAdmin: true } : {}),
    ...(event.hiddenReason ? { hiddenReason: event.hiddenReason } : {}),
    isActiveToday
  };
}

function mapToDetailDto(record: EnrichedEventRecord): EventDetailDto {
  const summary = mapEventRecordToSummaryDto(record);
  const { event, creator, space } = record;
  return {
    ...summary,
    creator,
    space,
    createdAt: event.createdAt.toISOString(),
    updatedAt: event.updatedAt.toISOString()
  };
}

export class EventService {
  private readonly uploadsRoot: string;

  constructor(
    private readonly eventRepository: EventRepository = new EventRepository(),
    uploadsRootDir?: string
  ) {
    this.uploadsRoot = uploadsRootDir ?? path.resolve(__dirname, "../../uploads");
  }

  async listPublicEvents(criteria: EventSearchCriteria): Promise<PaginatedEventsResponseDto> {
    const result = await this.eventRepository.findPublicEvents(criteria);
    return {
      data: result.items.map(mapEventRecordToSummaryDto),
      meta: {
        page: result.page,
        limit: result.limit,
        totalItems: result.totalItems,
        totalPages: result.totalPages
      }
    };
  }

  async getPublicEventById(
    id: string,
    viewer?: { userId?: string; isAdmin?: boolean }
  ): Promise<EventDetailDto> {
    const record = await this.eventRepository.findPublicEventById(id, viewer);
    if (!record) {
      throw new ApiError(
        404,
        ErrorCode.EVENT_NOT_FOUND,
        "Evento o pop-up store non trovato o non pubblicato"
      );
    }
    return mapToDetailDto(record);
  }

  async getRecommendedEvents(userId?: string, limit = 12): Promise<RecommendedEventsResponseDto> {
    const candidatesResult = await this.eventRepository.findPublicEvents({
      page: 1,
      limit: 100
    });
    const candidates = candidatesResult.items.map(mapEventRecordToSummaryDto);
    if (candidates.length === 0) {
      return {
        data: [],
        meta: { totalItems: 0, personalized: false, matchedCategories: [] }
      };
    }

    const categoryWeights = new Map<string, number>();
    const matchedCategoriesDisplay = new Set<string>();
    const savedEventIds = new Set<string>();

    if (userId) {
      const user = await UserModel.findById(userId)
        .select("preferredCategories favoriteEventIds")
        .lean()
        .exec();
      if (user) {
        for (const cat of user.preferredCategories ?? []) {
          const key = cat.trim().toLowerCase();
          if (!key) continue;
          categoryWeights.set(key, (categoryWeights.get(key) ?? 0) + 10);
          matchedCategoriesDisplay.add(cat.trim());
        }
        const favObjIds = user.favoriteEventIds ?? [];
        for (const fid of favObjIds) {
          savedEventIds.add(fid.toString());
        }
        if (favObjIds.length > 0) {
          const favEvents = await EventModel.find({ _id: { $in: favObjIds } })
            .select("category")
            .lean()
            .exec();
          for (const fe of favEvents) {
            const key = fe.category.trim().toLowerCase();
            if (!key) continue;
            categoryWeights.set(key, (categoryWeights.get(key) ?? 0) + 6);
            matchedCategoriesDisplay.add(fe.category.trim());
          }
        }
      }
    }

    const personalized = categoryWeights.size > 0;
    const scored = candidates.map((ev) => {
      const catKey = ev.category.trim().toLowerCase();
      const catScore = categoryWeights.get(catKey) ?? 0;
      const activeBonus = ev.isActiveToday ? 3 : 0;
      const alreadySavedPenalty = savedEventIds.has(ev.id) ? -1 : 0;
      return {
        ev,
        score: catScore + activeBonus + alreadySavedPenalty
      };
    });

    scored.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (a.ev.startDate !== b.ev.startDate) return a.ev.startDate.localeCompare(b.ev.startDate);
      return a.ev.title.localeCompare(b.ev.title);
    });

    const limited = scored.slice(0, Math.max(1, limit)).map((item) => item.ev);
    return {
      data: limited,
      meta: {
        totalItems: limited.length,
        personalized,
        matchedCategories: Array.from(matchedCategoriesDisplay)
      }
    };
  }

  async listAdminCustomEvents(): Promise<{ data: EventSummaryDto[] }> {
    const records = await this.eventRepository.findAllAdminCustomEvents();
    return { data: records.map(mapEventRecordToSummaryDto) };
  }

  async createAdminCustomEvent(
    adminUserId: string,
    input: CreateAdminCustomEventInput
  ): Promise<EventDetailDto> {
    const start = parseIsoDay(input.startDate);
    const end = parseIsoDay(input.endDate);
    if (end.getTime() < start.getTime()) {
      throw ApiError.badRequest("La data di fine deve essere uguale o successiva alla data di inizio.", [
        { field: "endDate", message: "Data di fine non valida" }
      ]);
    }

    const geocoded = await defaultGeocodingService.geocodeAddress(input.address, input.district);
    const normalizedImages = Array.isArray(input.imageUrls)
      ? Array.from(new Set(input.imageUrls.map((u) => u.trim()).filter(Boolean))).slice(0, 5)
      : (input.coverImageUrl?.trim() ? [input.coverImageUrl.trim()] : []);
    const normalizedCover = normalizedImages[0] ?? undefined;

    const created = await EventModel.create({
      sourceType: "ADMIN_CUSTOM",
      createdByAdminId: new Types.ObjectId(adminUserId),
      title: input.title,
      description: input.description,
      category: input.category,
      openingHours: input.openingHours,
      coverImageUrl: normalizedCover,
      imageUrls: normalizedImages,
      organizerName: input.organizerName || "Comune di Trento",
      venueName: input.venueName || undefined,
      address: input.address,
      district: input.district,
      location: geocoded.location,
      startDate: start,
      endDate: end,
      isPublished: input.isPublished ?? true
    });

    const now = new Date();
    const isActiveToday =
      created.startDate.getTime() <= endOfUtcDay(now).getTime() &&
      created.endDate.getTime() >= startOfUtcDay(now).getTime();

    return mapToDetailDto({
      event: created,
      isActiveToday,
      creator: null,
      space: null
    });
  }

  async updateAdminCustomEvent(
    id: string,
    input: UpdateAdminCustomEventInput
  ): Promise<EventDetailDto> {
    if (!Types.ObjectId.isValid(id)) {
      throw new ApiError(404, ErrorCode.EVENT_NOT_FOUND, "Evento cittadino non trovato");
    }

    const existing = await EventModel.findOne({
      _id: new Types.ObjectId(id),
      sourceType: "ADMIN_CUSTOM"
    }).exec();

    if (!existing) {
      throw new ApiError(404, ErrorCode.EVENT_NOT_FOUND, "Evento cittadino non trovato");
    }

    const nextStart = input.startDate ? parseIsoDay(input.startDate) : existing.startDate;
    const nextEnd = input.endDate ? parseIsoDay(input.endDate) : existing.endDate;
    if (nextEnd.getTime() < nextStart.getTime()) {
      throw ApiError.badRequest("La data di fine deve essere uguale o successiva alla data di inizio.", [
        { field: "endDate", message: "Data di fine non valida" }
      ]);
    }

    if (input.address !== undefined && input.address !== existing.address) {
      const geocoded = await defaultGeocodingService.geocodeAddress(
        input.address,
        input.district ?? existing.district
      );
      existing.address = input.address;
      existing.location = geocoded.location;
    }

    if (input.title !== undefined) existing.title = input.title;
    if (input.description !== undefined) existing.description = input.description;
    if (input.category !== undefined) existing.category = input.category;
    if (input.openingHours !== undefined) existing.openingHours = input.openingHours;
    if (input.district !== undefined) existing.district = input.district;
    if (input.imageUrls !== undefined) {
      const nextImages = Array.from(new Set(input.imageUrls.map((u) => u.trim()).filter(Boolean))).slice(0, 5);
      const prevLocal = (existing.imageUrls ?? (existing.coverImageUrl ? [existing.coverImageUrl] : []));
      for (const oldUrl of prevLocal) {
        if (!nextImages.includes(oldUrl)) {
          safeRemoveLocalEventFile(this.uploadsRoot, id, oldUrl);
        }
      }
      existing.imageUrls = nextImages;
      existing.coverImageUrl = nextImages[0] ?? undefined;
    } else if (input.coverImageUrl !== undefined) {
      const nextCover = input.coverImageUrl === null ? undefined : input.coverImageUrl.trim() || undefined;
      if (existing.coverImageUrl && existing.coverImageUrl !== nextCover) {
        safeRemoveLocalEventFile(this.uploadsRoot, id, existing.coverImageUrl);
      }
      existing.coverImageUrl = nextCover;
    }
    if (input.organizerName !== undefined) existing.organizerName = input.organizerName ?? undefined;
    if (input.venueName !== undefined) existing.venueName = input.venueName ?? undefined;
    if (input.isPublished !== undefined) existing.isPublished = input.isPublished;
    existing.startDate = nextStart;
    existing.endDate = nextEnd;

    await existing.save();

    const now = new Date();
    const isActiveToday =
      existing.startDate.getTime() <= endOfUtcDay(now).getTime() &&
      existing.endDate.getTime() >= startOfUtcDay(now).getTime();

    return mapToDetailDto({
      event: existing,
      isActiveToday,
      creator: null,
      space: null
    });
  }

  async uploadAdminCustomEventCover(
    id: string,
    file: UploadedEventCoverFile
  ): Promise<EventDetailDto> {
    if (!Types.ObjectId.isValid(id)) {
      throw new ApiError(404, ErrorCode.EVENT_NOT_FOUND, "Evento cittadino non trovato");
    }

    const existing = await EventModel.findOne({
      _id: new Types.ObjectId(id),
      sourceType: "ADMIN_CUSTOM"
    }).exec();

    if (!existing) {
      throw new ApiError(404, ErrorCode.EVENT_NOT_FOUND, "Evento cittadino non trovato");
    }

    if (!file.buffer || file.buffer.length === 0 || file.size > MAX_EVENT_COVER_BYTES) {
      throw ApiError.badRequest("L'immagine deve avere dimensione compresa tra 1 byte e 5 MB.", [
        { field: "file", message: "Dimensione file non valida" }
      ]);
    }

    const extFromName = path.extname(file.originalname || "").toLowerCase();
    const allowedExt = [".jpg", ".jpeg", ".png", ".webp"];
    if (!allowedExt.includes(extFromName)) {
      throw ApiError.badRequest("Formato immagine non supportato (ammessi JPG, PNG, WEBP).", [
        { field: "file", message: "Estensione file non ammessa" }
      ]);
    }

    const detected = detectImageFormat(file.buffer);
    if (!detected) {
      throw ApiError.badRequest(
        "Il file caricato non risulta un'immagine valida (JPG, PNG o WEBP).",
        [{ field: "file", message: "Contenuto file non riconosciuto come immagine" }]
      );
    }

    const storedFilename = `${crypto.randomUUID()}${detected.ext}`;
    const eventDir = path.resolve(this.uploadsRoot, "events", id);
    fs.mkdirSync(eventDir, { recursive: true });
    const absoluteTarget = path.resolve(eventDir, storedFilename);
    fs.writeFileSync(absoluteTarget, file.buffer);

    const previousCover = existing.coverImageUrl;
    existing.coverImageUrl = `/uploads/events/${id}/${storedFilename}`;
    await existing.save();

    if (previousCover && previousCover !== existing.coverImageUrl) {
      safeRemoveLocalEventFile(this.uploadsRoot, id, previousCover);
    }

    const now = new Date();
    const isActiveToday =
      existing.startDate.getTime() <= endOfUtcDay(now).getTime() &&
      existing.endDate.getTime() >= startOfUtcDay(now).getTime();

    return mapToDetailDto({
      event: existing,
      isActiveToday,
      creator: null,
      space: null
    });
  }

  async deleteAdminCustomEventCover(id: string): Promise<EventDetailDto> {
    if (!Types.ObjectId.isValid(id)) {
      throw new ApiError(404, ErrorCode.EVENT_NOT_FOUND, "Evento cittadino non trovato");
    }

    const existing = await EventModel.findOne({
      _id: new Types.ObjectId(id),
      sourceType: "ADMIN_CUSTOM"
    }).exec();

    if (!existing) {
      throw new ApiError(404, ErrorCode.EVENT_NOT_FOUND, "Evento cittadino non trovato");
    }

    if (existing.coverImageUrl) {
      safeRemoveLocalEventFile(this.uploadsRoot, id, existing.coverImageUrl);
      existing.coverImageUrl = undefined;
      await existing.save();
    }

    const now = new Date();
    const isActiveToday =
      existing.startDate.getTime() <= endOfUtcDay(now).getTime() &&
      existing.endDate.getTime() >= startOfUtcDay(now).getTime();

    return mapToDetailDto({
      event: existing,
      isActiveToday,
      creator: null,
      space: null
    });
  }

  async uploadAdminCustomEventImage(
    id: string,
    file: UploadedEventCoverFile
  ): Promise<EventDetailDto> {
    if (!Types.ObjectId.isValid(id)) {
      throw ApiError.badRequest("ID evento non valido");
    }
    const existing = await EventModel.findOne({ _id: id, sourceType: "ADMIN_CUSTOM" }).exec();
    if (!existing) {
      throw ApiError.notFound("Evento custom non trovato");
    }
    const currentImages = existing.imageUrls && existing.imageUrls.length > 0
      ? [...existing.imageUrls]
      : (existing.coverImageUrl ? [existing.coverImageUrl] : []);
    if (currentImages.length >= 5) {
      throw ApiError.badRequest("Limite massimo raggiunto: massimo 5 immagini per evento");
    }
    if (!file.buffer || file.buffer.length === 0 || file.size > MAX_EVENT_COVER_BYTES) {
      throw ApiError.badRequest("L'immagine supera la dimensione massima consentita di 5 MB");
    }
    const extFromName = path.extname(file.originalname || "").toLowerCase();
    const allowedExt = [".jpg", ".jpeg", ".png", ".webp"];
    if (!allowedExt.includes(extFromName)) {
      throw ApiError.badRequest("Formato non supportato. Usa JPG, PNG o WEBP.");
    }
    const eventDir = path.resolve(this.uploadsRoot, "events", id);
    fs.mkdirSync(eventDir, { recursive: true });
    const storedFilename = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${extFromName}`;
    fs.writeFileSync(path.join(eventDir, storedFilename), file.buffer);
    const nextUrl = `/uploads/events/${id}/${storedFilename}`;
    currentImages.push(nextUrl);
    existing.imageUrls = currentImages.slice(0, 5);
    existing.coverImageUrl = existing.imageUrls[0];
    await existing.save();
    return this.getPublicEventById(existing._id.toString());
  }

  async deleteAdminCustomEventImage(id: string, imageUrl: string): Promise<EventDetailDto> {
    if (!Types.ObjectId.isValid(id)) {
      throw ApiError.badRequest("ID evento non valido");
    }
    const existing = await EventModel.findOne({ _id: id, sourceType: "ADMIN_CUSTOM" }).exec();
    if (!existing) {
      throw ApiError.notFound("Evento custom non trovato");
    }
    const currentImages = existing.imageUrls && existing.imageUrls.length > 0
      ? [...existing.imageUrls]
      : (existing.coverImageUrl ? [existing.coverImageUrl] : []);
    const nextImages = currentImages.filter((u) => u !== imageUrl);
    if (nextImages.length !== currentImages.length) {
      safeRemoveLocalEventFile(this.uploadsRoot, id, imageUrl);
    }
    existing.imageUrls = nextImages;
    existing.coverImageUrl = nextImages[0] ?? undefined;
    await existing.save();
    return this.getPublicEventById(existing._id.toString());
  }

  async reorderAdminCustomEventImages(id: string, orderedUrls: string[]): Promise<EventDetailDto> {
    if (!Types.ObjectId.isValid(id)) {
      throw ApiError.badRequest("ID evento non valido");
    }
    const existing = await EventModel.findOne({ _id: id, sourceType: "ADMIN_CUSTOM" }).exec();
    if (!existing) {
      throw ApiError.notFound("Evento custom non trovato");
    }
    const currentImages = existing.imageUrls && existing.imageUrls.length > 0
      ? [...existing.imageUrls]
      : (existing.coverImageUrl ? [existing.coverImageUrl] : []);
    const allowedSet = new Set(currentImages);
    const reordered = Array.from(new Set(orderedUrls.filter((u) => allowedSet.has(u))));
    for (const u of currentImages) {
      if (!reordered.includes(u)) reordered.push(u);
    }
    existing.imageUrls = reordered.slice(0, 5);
    existing.coverImageUrl = existing.imageUrls[0] ?? undefined;
    await existing.save();
    return this.getPublicEventById(existing._id.toString());
  }

  async deleteAdminCustomEvent(id: string): Promise<void> {
    if (!Types.ObjectId.isValid(id)) {
      throw new ApiError(404, ErrorCode.EVENT_NOT_FOUND, "Evento cittadino non trovato");
    }

    const deleted = await EventModel.findOneAndDelete({
      _id: new Types.ObjectId(id),
      sourceType: "ADMIN_CUSTOM"
    }).exec();

    if (!deleted) {
      throw new ApiError(404, ErrorCode.EVENT_NOT_FOUND, "Evento cittadino non trovato");
    }

    safeRemoveEventDir(this.uploadsRoot, id);

    await UserModel.updateMany(
      { favoriteEventIds: deleted._id },
      { $pull: { favoriteEventIds: deleted._id } }
    ).exec();
  }
}