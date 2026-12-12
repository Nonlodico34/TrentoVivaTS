import crypto from "node:crypto";
import mongoose from "mongoose";
import { connectDatabase, disconnectDatabase } from "../config/database";
import {
  CREATOR_SERVICE_FEE_RATE,
  LANDLORD_PLATFORM_FEE_RATE
} from "../constants/fees";
import { UserRole } from "../constants/roles";
import { BookingStatus, PaymentStatus, SpaceStatus } from "../constants/statuses";
import {
  BookingModel,
  ContractModel,
  EventModel,
  ReviewModel,
  SpaceModel,
  UserModel
} from "../models";

function hashDemoPassword(plain: string): string {
  const salt = "trentoviva_demo_salt_v1";
  const derived = crypto.scryptSync(plain, salt, 32).toString("hex");
  return `scrypt$${salt}$${derived}`;
}

export interface SeedSummary {
  users: number;
  spaces: number;
  bookings: number;
  events: number;
}

export async function runDeterministicSeed(): Promise<SeedSummary> {
  const demoPasswordHash = hashDemoPassword("TrentoViva2026!");

  const demoUsers = [
    {
      _id: new mongoose.Types.ObjectId("660000000000000000000001"),
      email: "admin@trentoviva.it",
      passwordHash: demoPasswordHash,
      fullName: "Amministratore Trento Viva",
      role: UserRole.ADMIN,
      organizationName: "Trento Viva Ops"
    },
    {
      _id: new mongoose.Types.ObjectId("660000000000000000000002"),
      email: "comune@comune.trento.it",
      passwordHash: demoPasswordHash,
      fullName: "Ufficio Rigenerazione Urbana",
      role: UserRole.PUBLIC_ENTITY,
      organizationName: "Comune di Trento"
    },
    {
      _id: new mongoose.Types.ObjectId("660000000000000000000003"),
      email: "proprietario.belenzani@trentoviva.it",
      passwordHash: demoPasswordHash,
      fullName: "Elena Bianchi",
      role: UserRole.LANDLORD,
      phone: "+39 0461 123456",
      vatOrTaxCode: "BNCLNE80A41L378K"
    },
    {
      _id: new mongoose.Types.ObjectId("660000000000000000000004"),
      email: "proprietario.manci@trentoviva.it",
      passwordHash: demoPasswordHash,
      fullName: "Roberto Ferraris",
      role: UserRole.LANDLORD,
      phone: "+39 0461 654321",
      vatOrTaxCode: "FRRRRT75C12L378P"
    },
    {
      _id: new mongoose.Types.ObjectId("660000000000000000000005"),
      email: "creatore.dolomiti@trentoviva.it",
      passwordHash: demoPasswordHash,
      fullName: "Chiara Zanella",
      role: UserRole.CREATOR,
      organizationName: "Atelier Dolomiti Design",
      vatOrTaxCode: "02548910224"
    },
    {
      _id: new mongoose.Types.ObjectId("660000000000000000000006"),
      email: "cittadino.demo@trentoviva.it",
      passwordHash: demoPasswordHash,
      fullName: "Marco Trentini",
      role: UserRole.CITIZEN,
      preferredCategories: ["ARTIGIANATO", "DESIGN", "CULTURA"]
    }
  ];

  for (const u of demoUsers) {
    await UserModel.findOneAndUpdate(
      { _id: u._id },
      { $set: { ...u, roles: [u.role] } },
      { upsert: true, new: true, runValidators: true }
    );
  }

  const demoSpaces = [
    {
      _id: new mongoose.Types.ObjectId("661000000000000000000001"),
      landlordId: demoUsers[2]._id,
      title: "Bottega Storica Via Belenzani",
      description:
        "Locale commerciale ristrutturato con due vetrine ad arco su Via Belenzani, ideale per temporary store, mostre ed esposizioni artigianali.",
      category: "RETAIL",
      address: "Via Rodolfo Belenzani 18, 38122 Trento TN",
      district: "Centro Storico",
      location: { type: "Point" as const, coordinates: [11.1211, 46.0679] as [number, number] },
      areaSqm: 52,
      dailyRateEur: 95,
      amenities: ["Wi-Fi Fibra", "Vetrina su strada", "Bagno privato", "Riscaldamento autonomo"],
      media: [
        {
          url: "https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=900",
          mimeType: "image/jpeg",
          sizeBytes: 420_000,
          kind: "PHOTO" as const,
          caption: "Interno luminoso con espositori"
        }
      ],
      status: SpaceStatus.FREE,
      validatedBy: demoUsers[0]._id,
      validatedAt: new Date("2026-01-10T10:00:00.000Z"),
      averageRating: 4.8,
      reviewsCount: 1
    },
    {
      _id: new mongoose.Types.ObjectId("661000000000000000000002"),
      landlordId: demoUsers[3]._id,
      title: "Spazio Espositivo Via Manci",
      description:
        "Ampio locale su arteria pedonale ad altissimo passaggio tra Piazza Duomo e Piazza Cesare Battisti.",
      category: "GALLERY",
      address: "Via Giannantonio Manci 42, 38122 Trento TN",
      district: "Centro Storico",
      location: { type: "Point" as const, coordinates: [11.1226, 46.0702] as [number, number] },
      areaSqm: 78,
      dailyRateEur: 130,
      amenities: ["Impianto luci faretti", "Magazzino retro", "Accesso disabili"],
      media: [
        {
          url: "https://images.unsplash.com/photo-1555529669-e69e7aa0ba9a?w=900",
          mimeType: "image/jpeg",
          sizeBytes: 510_000,
          kind: "PHOTO" as const,
          caption: "Sala principale su Via Manci"
        }
      ],
      status: SpaceStatus.FREE,
      validatedBy: demoUsers[0]._id,
      validatedAt: new Date("2026-01-12T14:30:00.000Z"),
      averageRating: 0,
      reviewsCount: 0
    },
    {
      _id: new mongoose.Types.ObjectId("661000000000000000000003"),
      landlordId: demoUsers[2]._id,
      title: "Atelier Piazza Santa Maria Maggiore",
      description:
        "Piccolo laboratorio creativo con affaccio su Piazza Santa Maria Maggiore, perfetto per workshop e degustazioni.",
      category: "WORKSHOP",
      address: "Piazza Santa Maria Maggiore 7, 38122 Trento TN",
      district: "Centro Storico",
      location: { type: "Point" as const, coordinates: [11.1192, 46.0686] as [number, number] },
      areaSqm: 34,
      dailyRateEur: 70,
      amenities: ["Wi-Fi", "Lavabo laboratorio", "Vetrina"],
      media: [],
      status: SpaceStatus.PENDING_VALIDATION
    }
  ];

  for (const s of demoSpaces) {
    await SpaceModel.findOneAndUpdate(
      { _id: s._id },
      { $set: s },
      { upsert: true, new: true, runValidators: true }
    );
  }

  const now = new Date();
  const startDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 1));
  const endDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 6));
  const durationDays = 7;
  const baseRentEur = 95 * durationDays;
  const creatorFeeEur = Number((baseRentEur * CREATOR_SERVICE_FEE_RATE).toFixed(2));
  const landlordFeeEur = Number((baseRentEur * LANDLORD_PLATFORM_FEE_RATE).toFixed(2));

  const bookingId = new mongoose.Types.ObjectId("662000000000000000000001");
  await BookingModel.findOneAndUpdate(
    { _id: bookingId },
    {
      $set: {
        _id: bookingId,
        spaceId: demoSpaces[0]._id,
        creatorId: demoUsers[4]._id,
        landlordId: demoUsers[2]._id,
        startDate,
        endDate,
        durationDays,
        fees: {
          baseRentEur,
          creatorFeeEur,
          landlordFeeEur,
          totalChargedToCreatorEur: Number((baseRentEur + creatorFeeEur).toFixed(2)),
          netPayoutToLandlordEur: Number((baseRentEur - landlordFeeEur).toFixed(2))
        },
        payment: {
          status: PaymentStatus.PAID,
          receiptId: "RCPT-TV-2026-0001",
          provider: "SIMULATED_PCI_GATEWAY",
          paidAt: startDate
        },
        status: BookingStatus.CONFIRMED
      }
    },
    { upsert: true, new: true, runValidators: true }
  );

  const contractId = new mongoose.Types.ObjectId("663000000000000000000001");
  await ContractModel.findOneAndUpdate(
    { _id: contractId },
    {
      $set: {
        _id: contractId,
        bookingId,
        contractNumber: "CTR-TV-2026-0001",
        renderedHtml:
          "<h1>Contratto di Locazione Temporanea Flash — Trento Viva</h1><p>Locale: Bottega Storica Via Belenzani</p>",
        isSigned: true,
        signedAt: startDate
      }
    },
    { upsert: true, new: true, runValidators: true }
  );

  const eventId = new mongoose.Types.ObjectId("664000000000000000000001");
  await EventModel.findOneAndUpdate(
    { _id: eventId },
    {
      $set: {
        _id: eventId,
        bookingId,
        spaceId: demoSpaces[0]._id,
        creatorId: demoUsers[4]._id,
        title: "Pop-Up Atelier Dolomiti — Ceramica e Legno Alpino",
        description:
          "Esposizione temporanea di oggetti artigianali in legno di cirmolo e ceramica realizzati da giovani designer trentini.",
        category: "ARTIGIANATO",
        openingHours: "10:00 - 19:30",
        coverImageUrl: "https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=900",
        address: "Via Rodolfo Belenzani 18, 38122 Trento TN",
        district: "Centro Storico",
        location: { type: "Point", coordinates: [11.1211, 46.0679] },
        startDate,
        endDate,
        isPublished: true
      }
    },
    { upsert: true, new: true, runValidators: true }
  );

  await UserModel.findByIdAndUpdate(demoUsers[5]._id, {
    $addToSet: { favoriteEventIds: eventId }
  });

  const pastBookingId = new mongoose.Types.ObjectId("662000000000000000000002");
  const pastStart = new Date("2026-01-15T00:00:00.000Z");
  const pastEnd = new Date("2026-01-18T00:00:00.000Z");
  await BookingModel.findOneAndUpdate(
    { _id: pastBookingId },
    {
      $set: {
        _id: pastBookingId,
        spaceId: demoSpaces[0]._id,
        creatorId: demoUsers[4]._id,
        landlordId: demoUsers[2]._id,
        startDate: pastStart,
        endDate: pastEnd,
        durationDays: 3,
        fees: {
          baseRentEur: 285,
          creatorFeeEur: 28.5,
          landlordFeeEur: 14.25,
          totalChargedToCreatorEur: 313.5,
          netPayoutToLandlordEur: 270.75
        },
        payment: {
          status: PaymentStatus.PAID,
          receiptId: "RCPT-TV-2026-0000",
          provider: "SIMULATED_PCI_GATEWAY",
          paidAt: pastStart
        },
        status: BookingStatus.COMPLETED
      }
    },
    { upsert: true, new: true, runValidators: true }
  );

  const reviewId = new mongoose.Types.ObjectId("665000000000000000000001");
  await ReviewModel.findOneAndUpdate(
    { _id: reviewId },
    {
      $set: {
        _id: reviewId,
        bookingId: pastBookingId,
        spaceId: demoSpaces[0]._id,
        authorId: demoUsers[4]._id,
        targetUserId: demoUsers[2]._id,
        direction: "CREATOR_TO_SPACE",
        rating: 5,
        comment: "Posizione centrale eccellente su Via Belenzani e consegna chiavi puntualissima."
      }
    },
    { upsert: true, new: true, runValidators: true }
  );

  return {
    users: await UserModel.countDocuments(),
    spaces: await SpaceModel.countDocuments(),
    bookings: await BookingModel.countDocuments(),
    events: await EventModel.countDocuments()
  };
}

async function main(): Promise<void> {
  await connectDatabase();
  const summary = await runDeterministicSeed();
  console.log("[trentoviva-seed] Seed deterministico completato:", summary);
  await disconnectDatabase();
}

if (require.main === module) {
  void main().catch((err) => {
    console.error("[trentoviva-seed] Errore:", err);
    process.exitCode = 1;
  });
}
