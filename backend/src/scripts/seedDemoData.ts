import mongoose from "mongoose";
import { connectDatabase, disconnectDatabase } from "../config/database";
import {
  CREATOR_SERVICE_FEE_RATE,
  LANDLORD_PLATFORM_FEE_RATE
} from "../constants/fees";
import { UserRole } from "../constants/roles";
import { BookingStatus, PaymentStatus, SpaceStatus } from "../constants/statuses";
import { BookingModel, EventModel, SpaceModel, UserModel } from "../models";

const TARGET_LANDLORD_EMAIL = "luca.mor.dm@gmail.com";

function addDaysUtc(base: Date, days: number): Date {
  return new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + days));
}

async function main(): Promise<void> {
  await connectDatabase();

  const luca = await UserModel.findOne({ email: TARGET_LANDLORD_EMAIL.toLowerCase() }).exec();
  if (!luca) {
    throw new Error(
      `Account ${TARGET_LANDLORD_EMAIL} non trovato nel database. Accedi prima almeno una volta con questo account.`
    );
  }

  // Aggiunge ruolo LANDLORD a luca.mor.dm@gmail.com senza alterare gli altri ruoli
  const nextRoles = Array.from(new Set<UserRole>([...(luca.roles ?? []), luca.role, UserRole.LANDLORD]));
  luca.roles = nextRoles;
  if (!luca.phone) luca.phone = "+39 0461 987654";
  if (!luca.vatOrTaxCode) luca.vatOrTaxCode = "MRCLCU95A01L378Z";
  await luca.save();

  // Usa un creator esistente (senza creare nuovi account) per associare gli eventi
  const existingCreator =
    (await UserModel.findOne({ roles: UserRole.CREATOR, _id: { $ne: luca._id } }).exec()) ??
    (await UserModel.findOne({ roles: UserRole.CREATOR }).exec()) ??
    luca;

  const existingAdmin = await UserModel.findOne({ roles: UserRole.ADMIN }).exec();
  const validatedBy = existingAdmin?._id ?? luca._id;

  const now = new Date();

  const demoSpaces = [
    {
      _id: new mongoose.Types.ObjectId("661100000000000000000001"),
      title: "Vetrina d'Angolo Via Oss Mazzurana",
      description:
        "Spazio luminoso con doppia vetrina su strada pedonale nel cuore del centro storico, ideale per pop-up moda, design e accessori.",
      category: "RETAIL",
      address: "Via Paolo Oss Mazzurana 24, 38122 Trento TN",
      district: "Centro Storico",
      location: { type: "Point" as const, coordinates: [11.1221, 46.0688] as [number, number] },
      areaSqm: 58,
      dailyRateEur: 120,
      amenities: ["Wi-Fi Fibra", "Doppia vetrina", "Climatizzazione", "Bagno privato"],
      media: [
        {
          url: "https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=900",
          mimeType: "image/jpeg",
          sizeBytes: 380_000,
          kind: "PHOTO" as const,
          caption: "Sala esposizione principale"
        }
      ],
      status: SpaceStatus.FREE,
      averageRating: 4.9,
      reviewsCount: 4
    },
    {
      _id: new mongoose.Types.ObjectId("661100000000000000000002"),
      title: "Galleria Contemporanea Via San Pietro",
      description:
        "Locale con volte in pietra restaurate e illuminazione a binario regolabile, perfetto per mostre fotografiche e installazioni.",
      category: "GALLERY",
      address: "Via San Pietro 19, 38122 Trento TN",
      district: "Centro Storico",
      location: { type: "Point" as const, coordinates: [11.1243, 46.0695] as [number, number] },
      areaSqm: 84,
      dailyRateEur: 145,
      amenities: ["Illuminazione museale", "Wi-Fi Fibra", "Impianto audio", "Accesso disabili"],
      media: [
        {
          url: "https://images.unsplash.com/photo-1513694203232-719a280e022f?w=900",
          mimeType: "image/jpeg",
          sizeBytes: 410_000,
          kind: "PHOTO" as const,
          caption: "Spazio espositivo con faretti"
        }
      ],
      status: SpaceStatus.FREE,
      averageRating: 4.7,
      reviewsCount: 3
    },
    {
      _id: new mongoose.Types.ObjectId("661100000000000000000003"),
      title: "Bottega Artigiana Quartiere San Martino",
      description:
        "Spazio accogliente nel quartiere creativo di San Martino, ideale per laboratori artigianali, ceramica e micro-editoria.",
      category: "WORKSHOP",
      address: "Via San Martino 51, 38122 Trento TN",
      district: "San Martino",
      location: { type: "Point" as const, coordinates: [11.1235, 46.0734] as [number, number] },
      areaSqm: 42,
      dailyRateEur: 75,
      amenities: ["Wi-Fi", "Tavoli da lavoro", "Lavabo", "Vetrina su strada"],
      media: [
        {
          url: "https://images.unsplash.com/photo-1556909114-f6e7ad7d3136?w=900",
          mimeType: "image/jpeg",
          sizeBytes: 350_000,
          kind: "PHOTO" as const,
          caption: "Area laboratorio e banco"
        }
      ],
      status: SpaceStatus.FREE,
      averageRating: 4.6,
      reviewsCount: 2
    },
    {
      _id: new mongoose.Types.ObjectId("661100000000000000000004"),
      title: "Showroom Moderno Quartiere Le Albere",
      description:
        "Ampio open-space vetrato a pochi passi dal MUSE, progettato per lanci di prodotto, tech showcase ed eventi aziendali.",
      category: "SHOWROOM",
      address: "Corso del Lavoro e della Scienza 12, 38122 Trento TN",
      district: "Le Albere",
      location: { type: "Point" as const, coordinates: [11.1142, 46.0627] as [number, number] },
      areaSqm: 115,
      dailyRateEur: 185,
      amenities: ["Wi-Fi 1Gbps", "Schermo 4K", "Climatizzazione", "Parcheggio vicino", "Accesso disabili"],
      media: [
        {
          url: "https://images.unsplash.com/photo-1497366216548-37526070297c?w=900",
          mimeType: "image/jpeg",
          sizeBytes: 460_000,
          kind: "PHOTO" as const,
          caption: "Open space vetrato Le Albere"
        }
      ],
      status: SpaceStatus.FREE,
      averageRating: 5.0,
      reviewsCount: 5
    },
    {
      _id: new mongoose.Types.ObjectId("661100000000000000000005"),
      title: "Bistrot Pop-Up Piazza Fiera",
      description:
        "Locale predisposto per degustazioni enogastronomiche e temporary food corner con banco refrigerato e affaccio su Piazza Fiera.",
      category: "FOOD_POPUP",
      address: "Piazza di Fiera 14, 38122 Trento TN",
      district: "Centro Storico",
      location: { type: "Point" as const, coordinates: [11.1246, 46.0658] as [number, number] },
      areaSqm: 64,
      dailyRateEur: 135,
      amenities: ["Banco frigo", "Acqua calda/fredda", "Vetrina ampia", "Dehors autorizzabile"],
      media: [
        {
          url: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=900",
          mimeType: "image/jpeg",
          sizeBytes: 440_000,
          kind: "PHOTO" as const,
          caption: "Banco degustazione"
        }
      ],
      status: SpaceStatus.FREE,
      averageRating: 4.8,
      reviewsCount: 3
    },
    {
      _id: new mongoose.Types.ObjectId("661100000000000000000006"),
      title: "Spazio Creativo Piedicastello",
      description:
        "Ex bottega di quartiere ristrutturata vicino alle Gallerie di Piedicastello, ottima per mercatini vintage e collettivi artistici.",
      category: "WORKSHOP",
      address: "Piazza di Piedicastello 8, 38122 Trento TN",
      district: "Piedicastello",
      location: { type: "Point" as const, coordinates: [11.1135, 46.0715] as [number, number] },
      areaSqm: 48,
      dailyRateEur: 65,
      amenities: ["Wi-Fi", "Riscaldamento", "Magazzino", "Carico/scarico facile"],
      media: [
        {
          url: "https://images.unsplash.com/photo-1524758631624-e2822e304c36?w=900",
          mimeType: "image/jpeg",
          sizeBytes: 390_000,
          kind: "PHOTO" as const,
          caption: "Interno luminoso Piedicastello"
        }
      ],
      status: SpaceStatus.FREE,
      averageRating: 4.5,
      reviewsCount: 2
    },
    {
      _id: new mongoose.Types.ObjectId("661100000000000000000007"),
      title: "Corner Boutique Via Oriola",
      description:
        "Piccolo gioiello commerciale nel tratto pedonale tra Piazza Duomo e Piazza Pasi, ideale per capsule collection e gioielli.",
      category: "RETAIL",
      address: "Via Oriola 11, 38122 Trento TN",
      district: "Centro Storico",
      location: { type: "Point" as const, coordinates: [11.1228, 46.0677] as [number, number] },
      areaSqm: 32,
      dailyRateEur: 90,
      amenities: ["Wi-Fi", "Camerino", "Espositori modulari", "Vetrina su strada"],
      media: [
        {
          url: "https://images.unsplash.com/photo-1567401893414-76b7b1e5a7a5?w=900",
          mimeType: "image/jpeg",
          sizeBytes: 370_000,
          kind: "PHOTO" as const,
          caption: "Boutique Via Oriola"
        }
      ],
      status: SpaceStatus.FREE,
      averageRating: 4.9,
      reviewsCount: 6
    },
    {
      _id: new mongoose.Types.ObjectId("661100000000000000000008"),
      title: "Salotto Culturale Corso 3 Novembre",
      description:
        "Ambiente elegante in zona San Giuseppe / Bolghera adatto a presentazioni di libri, vinili, conferenze intime e temporary bookshop.",
      category: "GALLERY",
      address: "Corso 3 Novembre 1918 34, 38122 Trento TN",
      district: "San Giuseppe",
      location: { type: "Point" as const, coordinates: [11.1241, 46.0619] as [number, number] },
      areaSqm: 68,
      dailyRateEur: 105,
      amenities: ["Wi-Fi Fibra", "Sedute 30 posti", "Microfono/Audio", "Bagno privato"],
      media: [
        {
          url: "https://images.unsplash.com/photo-1507842217343-583bb7270b66?w=900",
          mimeType: "image/jpeg",
          sizeBytes: 405_000,
          kind: "PHOTO" as const,
          caption: "Spazio eventi culturali"
        }
      ],
      status: SpaceStatus.FREE,
      averageRating: 4.7,
      reviewsCount: 2
    },
    {
      _id: new mongoose.Types.ObjectId("661100000000000000000009"),
      title: "Studio Pop-Up Via Santa Croce",
      description:
        "Locale versatile vicino al Centro Servizi Culturali Santa Chiara, perfetto per esposizioni studentesche e brand emergenti.",
      category: "RETAIL",
      address: "Via Santa Croce 27, 38122 Trento TN",
      district: "Centro Storico",
      location: { type: "Point" as const, coordinates: [11.1222, 46.0645] as [number, number] },
      areaSqm: 46,
      dailyRateEur: 85,
      amenities: ["Wi-Fi", "Vetrina ampia", "Riscaldamento autonomo"],
      media: [
        {
          url: "https://images.unsplash.com/photo-1555529669-e69e7aa0ba9a?w=900",
          mimeType: "image/jpeg",
          sizeBytes: 420_000,
          kind: "PHOTO" as const,
          caption: "Vetrina Via Santa Croce"
        }
      ],
      status: SpaceStatus.FREE,
      averageRating: 4.4,
      reviewsCount: 1
    },
    {
      _id: new mongoose.Types.ObjectId("661100000000000000000010"),
      title: "Hub Degustazioni Bolghera",
      description:
        "Spazio luminoso con corte interna nel quartiere Bolghera, ideale per produttori agricoli locali, miele, vini trentini e workshop.",
      category: "FOOD_POPUP",
      address: "Via Vicenza 16, 38122 Trento TN",
      district: "Bolghera",
      location: { type: "Point" as const, coordinates: [11.1304, 46.0598] as [number, number] },
      areaSqm: 54,
      dailyRateEur: 80,
      amenities: ["Corte esterna", "Frigo espositori", "Wi-Fi", "Parcheggio"],
      media: [
        {
          url: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=900",
          mimeType: "image/jpeg",
          sizeBytes: 395_000,
          kind: "PHOTO" as const,
          caption: "Area degustazione Bolghera"
        }
      ],
      status: SpaceStatus.FREE,
      averageRating: 4.8,
      reviewsCount: 3
    },
    {
      _id: new mongoose.Types.ObjectId("661100000000000000000011"),
      title: "Atelier Cristo Re (In Validazione)",
      description:
        "Locale commerciale fronte strada in zona Cristo Re con magazzino sul retro, ideale per pop-up ciclismo e attrezzatura outdoor.",
      category: "RETAIL",
      address: "Corso degli Alpini 9, 38121 Trento TN",
      district: "Cristo Re",
      location: { type: "Point" as const, coordinates: [11.1168, 46.0772] as [number, number] },
      areaSqm: 72,
      dailyRateEur: 70,
      amenities: ["Wi-Fi", "Accesso carico/scarico", "Magazzino"],
      media: [
        {
          url: "https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?w=900",
          mimeType: "image/jpeg",
          sizeBytes: 360_000,
          kind: "PHOTO" as const,
          caption: "Ingresso Corso degli Alpini"
        }
      ],
      status: SpaceStatus.PENDING_VALIDATION,
      averageRating: 0,
      reviewsCount: 0
    },
    {
      _id: new mongoose.Types.ObjectId("661100000000000000000012"),
      title: "Spazio Multifunzione Clarina (In Validazione)",
      description:
        "Locale al piano terra con ampia visibilità su Viale Verona, adatto a temporary outlet e laboratori per famiglie.",
      category: "WORKSHOP",
      address: "Viale Verona 82, 38123 Trento TN",
      district: "Clarina",
      location: { type: "Point" as const, coordinates: [11.1288, 46.0518] as [number, number] },
      areaSqm: 90,
      dailyRateEur: 60,
      amenities: ["Parcheggio gratuito", "Accesso disabili", "Wi-Fi"],
      media: [],
      status: SpaceStatus.PENDING_VALIDATION,
      averageRating: 0,
      reviewsCount: 0
    }
  ];

  for (const s of demoSpaces) {
    await SpaceModel.findOneAndUpdate(
      { _id: s._id },
      {
        $set: {
          ...s,
          landlordId: luca._id,
          isDeleted: false,
          ...(s.status === SpaceStatus.FREE ? { validatedBy, validatedAt: addDaysUtc(now, -20) } : {})
        }
      },
      { upsert: true, new: true, runValidators: true }
    );
  }

  const demoEventsSpec = [
    {
      idx: 1,
      spaceIndex: 0,
      title: "Trento Vintage & Archive Fashion Pop-Up",
      description:
        "Selezione curata di capi vintage anni '80-'90, denim rigenerato e accessori indipendenti di stilisti trentini.",
      category: "Moda & Accessori",
      openingHours: "10:00 - 19:30",
      coverImageUrl: "https://images.unsplash.com/photo-1441986300917-64674bd600d8?w=900",
      startOffset: -2,
      endOffset: 5
    },
    {
      idx: 2,
      spaceIndex: 1,
      title: "Dolomiti in Bianco e Nero — Mostra Fotografica",
      description:
        "Stampe fine-art in grande formato dedicate ai ghiacciai del Trentino con incontri serali insieme agli autori.",
      category: "Arte & Fotografia",
      openingHours: "11:00 - 20:00",
      coverImageUrl: "https://images.unsplash.com/photo-1513694203232-719a280e022f?w=900",
      startOffset: -1,
      endOffset: 8
    },
    {
      idx: 3,
      spaceIndex: 2,
      title: "Bottega della Ceramica Alpina",
      description:
        "Laboratorio aperto ed esposizione di tazze, vasi e piatti realizzati a mano al tornio con argille locali.",
      category: "Design & Artigianato",
      openingHours: "09:30 - 18:30",
      coverImageUrl: "https://images.unsplash.com/photo-1565193566173-7a0ee3dbe261?w=900",
      startOffset: 0,
      endOffset: 6
    },
    {
      idx: 4,
      spaceIndex: 3,
      title: "Trento Smart Mobility & E-Bike Lab",
      description:
        "Test ride gratuiti, accessori stampati in 3D e prototipi di mobilità sostenibile sviluppati dalle startup del territorio.",
      category: "Tecnologia & Innovazione",
      openingHours: "10:00 - 19:00",
      coverImageUrl: "https://images.unsplash.com/photo-1497366216548-37526070297c?w=900",
      startOffset: -1,
      endOffset: 4
    },
    {
      idx: 5,
      spaceIndex: 4,
      title: "Sapori di Malga & Vini Eroici",
      description:
        "Degustazione guidata di formaggi d'alpeggio, miele di rododendro e piccoli vignaioli della Valle di Cembra.",
      category: "Enogastronomia Locale",
      openingHours: "11:30 - 21:00",
      coverImageUrl: "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?w=900",
      startOffset: 0,
      endOffset: 3
    },
    {
      idx: 6,
      spaceIndex: 5,
      title: "Mercatino Illustratori & Stampe Risograph",
      description:
        "Collettivo di giovani illustratori trentini: poster numerati, zine indipendenti e sessioni di disegno dal vivo.",
      category: "Arte & Fotografia",
      openingHours: "10:30 - 19:00",
      coverImageUrl: "https://images.unsplash.com/photo-1524758631624-e2822e304c36?w=900",
      startOffset: -3,
      endOffset: 2
    },
    {
      idx: 7,
      spaceIndex: 6,
      title: "Capsule Collection Gioielli in Ottone & Pietra",
      description:
        "Collezione limitata ispirata alle architetture del centro storico di Trento, con personalizzazione sul momento.",
      category: "Moda & Accessori",
      openingHours: "10:00 - 19:00",
      coverImageUrl: "https://images.unsplash.com/photo-1567401893414-76b7b1e5a7a5?w=900",
      startOffset: 0,
      endOffset: 7
    },
    {
      idx: 8,
      spaceIndex: 7,
      title: "Libreria Temporanea di Montagna & Vinili",
      description:
        "Editoria indipendente alpina, guide storiche, vinili jazz e presentazioni pomeridiane con gli autori.",
      category: "Cultura & Editoria",
      openingHours: "10:00 - 20:00",
      coverImageUrl: "https://images.unsplash.com/photo-1507842217343-583bb7270b66?w=900",
      startOffset: -1,
      endOffset: 10
    },
    {
      idx: 9,
      spaceIndex: 8,
      title: "Legno di Cirmolo & Arredo Sostenibile",
      description:
        "Complementi d'arredo minimalisti ricavati da legno certificato delle foreste trentine.",
      category: "Design & Artigianato",
      openingHours: "10:00 - 18:30",
      coverImageUrl: "https://images.unsplash.com/photo-1555529669-e69e7aa0ba9a?w=900",
      startOffset: 2,
      endOffset: 9
    },
    {
      idx: 10,
      spaceIndex: 9,
      title: "Torrefazione Artigianale & Pasticceria Nordica",
      description:
        "Specialty coffee tostato in piccoli lotti abbinato a dolci alla cannella e cardamomo sfornati ogni mattina.",
      category: "Enogastronomia Locale",
      openingHours: "08:30 - 18:00",
      coverImageUrl: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=900",
      startOffset: 3,
      endOffset: 11
    },
    {
      idx: 11,
      spaceIndex: 3,
      title: "AI & Design Generativo — Workshop Aperto",
      description:
        "Tre giorni di talk, demo interattive e portfolio review per designer, sviluppatori e studenti UniTrento.",
      category: "Tecnologia & Innovazione",
      openingHours: "14:00 - 20:00",
      coverImageUrl: "https://images.unsplash.com/photo-1531482615713-2afd69097998?w=900",
      startOffset: 6,
      endOffset: 9
    },
    {
      idx: 12,
      spaceIndex: 7,
      title: "Festival Micro-Editoria & Fumetto Indipendente",
      description:
        "Esposizione di graphic novel, firmacopie e tavole originali di fumettisti del Nord-Est.",
      category: "Cultura & Editoria",
      openingHours: "10:00 - 19:30",
      coverImageUrl: "https://images.unsplash.com/photo-1512820790803-83ca734da794?w=900",
      startOffset: 12,
      endOffset: 16
    }
  ];

  for (const spec of demoEventsSpec) {
    const space = demoSpaces[spec.spaceIndex];
    const startDate = addDaysUtc(now, spec.startOffset);
    const endDate = addDaysUtc(now, spec.endOffset);
    const durationDays = Math.max(1, spec.endOffset - spec.startOffset + 1);
    const baseRentEur = space.dailyRateEur * durationDays;
    const creatorFeeEur = Number((baseRentEur * CREATOR_SERVICE_FEE_RATE).toFixed(2));
    const landlordFeeEur = Number((baseRentEur * LANDLORD_PLATFORM_FEE_RATE).toFixed(2));

    const hexIdx = spec.idx.toString(16).padStart(2, "0");
    const bookingId = new mongoose.Types.ObjectId(`6621000000000000000000${hexIdx}`);
    const eventId = new mongoose.Types.ObjectId(`6641000000000000000000${hexIdx}`);

    await BookingModel.findOneAndUpdate(
      { _id: bookingId },
      {
        $set: {
          _id: bookingId,
          spaceId: space._id,
          creatorId: existingCreator._id,
          landlordId: luca._id,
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
            receiptId: `RCPT-TV-DEMO-${String(spec.idx).padStart(3, "0")}`,
            provider: "SIMULATED_PCI_GATEWAY",
            paidAt: startDate
          },
          status: BookingStatus.CONFIRMED
        }
      },
      { upsert: true, new: true, runValidators: true }
    );

    await EventModel.findOneAndUpdate(
      { _id: eventId },
      {
        $set: {
          _id: eventId,
          bookingId,
          spaceId: space._id,
          creatorId: existingCreator._id,
          title: spec.title,
          description: spec.description,
          category: spec.category,
          openingHours: spec.openingHours,
          coverImageUrl: spec.coverImageUrl,
          address: space.address,
          district: space.district,
          location: space.location,
          startDate,
          endDate,
          isPublished: true
        }
      },
      { upsert: true, new: true, runValidators: true }
    );
  }

  const totalSpaces = await SpaceModel.countDocuments({ isDeleted: false });
  const lucaSpaces = await SpaceModel.countDocuments({ landlordId: luca._id, isDeleted: false });
  const totalEvents = await EventModel.countDocuments({ isPublished: true });

  console.log("[trentoviva-seed-demo] Completato con successo:", {
    landlordEmail: luca.email,
    landlordRoles: luca.roles,
    lucaSpacesCount: lucaSpaces,
    totalSpacesInDb: totalSpaces,
    totalPublishedEventsInDb: totalEvents
  });

  await disconnectDatabase();
}

void main().catch((err) => {
  console.error("[trentoviva-seed-demo] Errore:", err);
  process.exitCode = 1;
});