import "dotenv/config";
import mongoose from "mongoose";
import { UserRole } from "../constants/roles";
import { BookingStatus, PaymentStatus, SpaceStatus } from "../constants/statuses";
import { BookingModel, ReviewModel, SpaceModel, UserModel } from "../models";

const TARGET_EMAIL = "luca.mor.dm@gmail.com";

async function recalcSpace(spaceId: mongoose.Types.ObjectId): Promise<void> {
  const stats = await ReviewModel.aggregate<{ avgRating: number; count: number }>([
    {
      $match: {
        spaceId,
        direction: "CREATOR_TO_SPACE",
        $or: [
          { publishedAt: { $exists: true, $ne: null } },
          { createdAt: { $lte: new Date(Date.now() - 14 * 24 * 60 * 60 * 1000) } }
        ]
      }
    },
    { $group: { _id: "$spaceId", avgRating: { $avg: "$rating" }, count: { $sum: 1 } } }
  ]).exec();

  const reviewsCount = stats[0]?.count ?? 0;
  const averageRating = reviewsCount > 0 ? Number(stats[0].avgRating.toFixed(2)) : 0;
  await SpaceModel.findByIdAndUpdate(spaceId, { $set: { averageRating, reviewsCount } }).exec();
}

async function run(): Promise<void> {
  const uri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGO_URI / MONGODB_URI non trovato in backend/.env");
  }

  await mongoose.connect(uri);
  console.log("[OK] Connesso a MongoDB");

  // 1. Profili di prova (idempotenti su ObjectId fissi)
  const demoUsers = [
    {
      _id: new mongoose.Types.ObjectId("669000000000000000000001"),
      email: "elena.ferrari@demo.trentoviva.it",
      fullName: "Elena Ferrari",
      organizationName: "Atelier Dolomiti",
      role: UserRole.LANDLORD,
      roles: [UserRole.CITIZEN, UserRole.LANDLORD, UserRole.CREATOR],
      bio: "Proprietaria di spazi storici in centro a Trento e curatrice di pop-up artigianali."
    },
    {
      _id: new mongoose.Types.ObjectId("669000000000000000000002"),
      email: "marco.bellini@demo.trentoviva.it",
      fullName: "Marco Bellini",
      organizationName: "Spazi Bellini",
      role: UserRole.LANDLORD,
      roles: [UserRole.CITIZEN, UserRole.LANDLORD],
      bio: "Gestiamo vetrine commerciali ristrutturate tra Via Oriola e Via Belenzani."
    },
    {
      _id: new mongoose.Types.ObjectId("669000000000000000000003"),
      email: "giulia.conti@demo.trentoviva.it",
      fullName: "Giulia Conti",
      organizationName: "Ceramica Alpine",
      role: UserRole.CREATOR,
      roles: [UserRole.CITIZEN, UserRole.CREATOR],
      bio: "Designer di ceramiche contemporanee e organizzazione temporary shop."
    },
    {
      _id: new mongoose.Types.ObjectId("669000000000000000000004"),
      email: "davide.rossi@demo.trentoviva.it",
      fullName: "Davide Rossi",
      organizationName: "Vintage Lab TN",
      role: UserRole.CREATOR,
      roles: [UserRole.CITIZEN, UserRole.CREATOR],
      bio: "Collezionista streetwear e pop-up weekend nel centro storico."
    }
  ];

  for (const u of demoUsers) {
    await UserModel.findOneAndUpdate(
      { _id: u._id },
      {
        $setOnInsert: {
          ...u,
          passwordHash: "$2b$10$demoHashNotForRealLogin000000000000000000000000000000"
        }
      },
      { upsert: true, new: true }
    );
  }
  console.log("[OK] 4 profili demo pronti.");

  // 2. Account personale (non crea duplicati finti se non esiste ancora)
  const lucaUser = await UserModel.findOne({ email: new RegExp(`^${TARGET_EMAIL}$`, "i") }).exec();
  if (lucaUser) {
    const mergedRoles = Array.from(new Set([...(lucaUser.roles ?? []), UserRole.CITIZEN, UserRole.CREATOR, UserRole.LANDLORD]));
    lucaUser.roles = mergedRoles;
    await lucaUser.save();
    console.log(`[OK] Trovato ${TARGET_EMAIL} (${lucaUser._id}) — ruoli aggiornati: ${mergedRoles.join(", ")}`);
  } else {
    console.log(`[INFO] Account ${TARGET_EMAIL} non ancora presente nel DB. Accedi prima una volta con Google, poi rilancia lo script.`);
  }

  // 3. Spazi demo per le recensioni
  const spaceAId = new mongoose.Types.ObjectId("669100000000000000000001");
  const spaceBId = new mongoose.Types.ObjectId("669100000000000000000002");

  await SpaceModel.findOneAndUpdate(
    { _id: spaceAId },
    {
      $set: {
        _id: spaceAId,
        landlordId: lucaUser ? lucaUser._id : demoUsers[0]._id,
        title: "Galleria Via Oriola 14",
        description: "Spazio luminoso con doppia vetrina su strada pedonale, ideale per pop-up creativi e mostre temporanee.",
        category: "GALLERY",
        address: "Via Oriola 14, 38122 Trento TN",
        district: "Centro Storico",
        location: { type: "Point", coordinates: [11.1219, 46.0684] },
        areaSqm: 64,
        dailyRateEur: 110,
        amenities: ["Wi-Fi Fibra", "Vetrina doppia", "Bagno privato", "Illuminazione faretti"],
        media: [
          {
            url: "https://images.unsplash.com/photo-1497366216548-37526070297c?w=900",
            mimeType: "image/jpeg",
            sizeBytes: 390_000,
            kind: "PHOTO",
            caption: "Vista principale della galleria"
          }
        ],
        status: SpaceStatus.FREE,
        validatedAt: new Date("2026-09-01T10:00:00.000Z")
      }
    },
    { upsert: true, new: true }
  );

  await SpaceModel.findOneAndUpdate(
    { _id: spaceBId },
    {
      $set: {
        _id: spaceBId,
        landlordId: demoUsers[1]._id,
        title: "Boutique Via Calepina 22",
        description: "Negozio elegante a due passi da Piazza Duomo, perfetto per launch weekend e capsule collection.",
        category: "RETAIL",
        address: "Via Calepina 22, 38122 Trento TN",
        district: "Centro Storico",
        location: { type: "Point", coordinates: [11.1235, 46.0668] },
        areaSqm: 45,
        dailyRateEur: 85,
        amenities: ["Wi-Fi", "Vetrina su strada", "Camerino", "Climatizzazione"],
        media: [
          {
            url: "https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=900",
            mimeType: "image/jpeg",
            sizeBytes: 420_000,
            kind: "PHOTO",
            caption: "Area espositiva su Via Calepina"
          }
        ],
        status: SpaceStatus.FREE,
        validatedAt: new Date("2026-09-05T10:00:00.000Z")
      }
    },
    { upsert: true, new: true }
  );

  const day = (offsetDays: number) => {
    const d = new Date();
    return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + offsetDays));
  };

  async function upsertBooking(
    idHex: string,
    spaceId: mongoose.Types.ObjectId,
    creatorId: mongoose.Types.ObjectId,
    landlordId: mongoose.Types.ObjectId,
    startOffset: number,
    endOffset: number,
    dailyRate: number
  ) {
    const durationDays = Math.max(1, endOffset - startOffset);
    const baseRentEur = dailyRate * durationDays;
    const creatorFeeEur = Number((baseRentEur * 0.1).toFixed(2));
    const landlordFeeEur = Number((baseRentEur * 0.05).toFixed(2));
    const _id = new mongoose.Types.ObjectId(idHex);
    await BookingModel.findOneAndUpdate(
      { _id },
      {
        $set: {
          _id,
          spaceId,
          creatorId,
          landlordId,
          startDate: day(startOffset),
          endDate: day(endOffset),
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
            receiptId: `RCPT-REV-${idHex.slice(-4)}`,
            provider: "SIMULATED_PCI_GATEWAY",
            paidAt: day(startOffset)
          },
          status: BookingStatus.COMPLETED
        }
      },
      { upsert: true, new: true }
    );
    return _id;
  }

  const landlordAId = lucaUser ? lucaUser._id : demoUsers[0]._id;
  const creatorLucaOrDemo = lucaUser ? lucaUser._id : demoUsers[2]._id;

  // 4. Prenotazioni concluse su Galleria Via Oriola (4+ recensioni -> barre + ordinamento!)
  const b1 = await upsertBooking("669200000000000000000001", spaceAId, demoUsers[2]._id, landlordAId, -45, -40, 110);
  const b2 = await upsertBooking("669200000000000000000002", spaceAId, demoUsers[3]._id, landlordAId, -35, -31, 110);
  const b3 = await upsertBooking("669200000000000000000003", spaceAId, demoUsers[0]._id, landlordAId, -25, -21, 110);
  const b4 = await upsertBooking("669200000000000000000004", spaceAId, demoUsers[2]._id, landlordAId, -18, -15, 110);

  // Prenotazioni in cui luca è Creatore (una pubblicata, una in double-blind, una da recensire)
  const b5 = await upsertBooking("669200000000000000000005", spaceBId, creatorLucaOrDemo, demoUsers[1]._id, -28, -24, 85);
  const b6 = await upsertBooking("669200000000000000000006", spaceBId, creatorLucaOrDemo, demoUsers[1]._id, -10, -7, 85);
  await upsertBooking("669200000000000000000007", spaceBId, creatorLucaOrDemo, demoUsers[1]._id, -5, -2, 85);

  // 5. Recensioni reali (pubblicate + 1 double-blind in attesa)
  const reviewsToSeed = [
    {
      bookingId: b1,
      spaceId: spaceAId,
      authorId: demoUsers[2]._id,
      targetUserId: landlordAId,
      direction: "CREATOR_TO_SPACE" as const,
      rating: 5,
      comment: "Locale impeccabile e passaggio pedonale fantastico nel weekend. Abbiamo superato tutte le aspettative di vendita.",
      tags: ["Fedele alle foto", "Posizione strategica", "Ottimo passaggio"],
      publishedAt: day(-39),
      landlordReply: {
        comment: "Grazie Giulia! È stato un piacere ospitare le tue ceramiche, ti aspettiamo per la prossima edizione.",
        repliedAt: day(-38)
      }
    },
    {
      bookingId: b1,
      spaceId: spaceAId,
      authorId: landlordAId,
      targetUserId: demoUsers[2]._id,
      direction: "LANDLORD_TO_CREATOR" as const,
      rating: 5,
      comment: "Allestimento curatissimo e locale riconsegnato in condizioni perfette.",
      tags: ["Locale in ordine", "Puntuale", "Comunicazione chiara"],
      publishedAt: day(-39)
    },
    {
      bookingId: b2,
      spaceId: spaceAId,
      authorId: demoUsers[3]._id,
      targetUserId: landlordAId,
      direction: "CREATOR_TO_SPACE" as const,
      rating: 4,
      comment: "Spazio molto curato e luminoso. Piccola attesa al check-in ma comunicazione rapida.",
      tags: ["Spazio curato", "Host disponibile"],
      publishedAt: day(-30)
    },
    {
      bookingId: b3,
      spaceId: spaceAId,
      authorId: demoUsers[0]._id,
      targetUserId: landlordAId,
      direction: "CREATOR_TO_SPACE" as const,
      rating: 5,
      comment: "Una delle migliori vetrine di Trento. Host disponibilissimo per gli orari di carico/scarico.",
      tags: ["Posizione strategica", "Host disponibile", "Fedele alle foto"],
      publishedAt: day(-20)
    },
    {
      bookingId: b4,
      spaceId: spaceAId,
      authorId: demoUsers[2]._id,
      targetUserId: landlordAId,
      direction: "CREATOR_TO_SPACE" as const,
      rating: 3,
      comment: "Buona posizione ma durante la settimana il riscaldamento ha impiegato un po' ad andare a regime.",
      tags: ["Posizione strategica"],
      publishedAt: day(-14)
    },
    // Luca (o demo) come Creatore -> pubblicata con risposta host
    {
      bookingId: b5,
      spaceId: spaceBId,
      authorId: creatorLucaOrDemo,
      targetUserId: demoUsers[1]._id,
      direction: "CREATOR_TO_SPACE" as const,
      rating: 5,
      comment: "Boutique accogliente e curata in ogni dettaglio, vicinissima a Piazza Duomo.",
      tags: ["Spazio curato", "Posizione strategica", "Ottimo passaggio"],
      publishedAt: day(-23)
    },
    {
      bookingId: b5,
      spaceId: spaceBId,
      authorId: demoUsers[1]._id,
      targetUserId: creatorLucaOrDemo,
      direction: "LANDLORD_TO_CREATOR" as const,
      rating: 5,
      comment: "Creatore affidabile, puntuale e super attento allo spazio. Consigliatissimo!",
      tags: ["Comunicazione chiara", "Puntuale", "Rispettoso degli accordi"],
      publishedAt: day(-23)
    },
    // Double-blind non ancora pubblicata (in attesa della controparte)
    {
      bookingId: b6,
      spaceId: spaceBId,
      authorId: creatorLucaOrDemo,
      targetUserId: demoUsers[1]._id,
      direction: "CREATOR_TO_SPACE" as const,
      rating: 4,
      comment: "Ottima esperienza complessiva, vetrina molto visibile.",
      tags: ["Fedele alle foto", "Host disponibile"]
    }
  ];

  for (const r of reviewsToSeed) {
    await ReviewModel.findOneAndUpdate(
      { bookingId: r.bookingId, authorId: r.authorId },
      { $set: r },
      { upsert: true, new: true }
    );
  }

  await recalcSpace(spaceAId);
  await recalcSpace(spaceBId);

  console.log("[OK] Prenotazioni concluse e recensioni di prova inserite. Medie ricalcolate sui documenti reali.");
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error("[ERRORE]", err);
  process.exit(1);
});
