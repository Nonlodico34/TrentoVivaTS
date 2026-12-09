import mongoose from "mongoose";
import { UserRole } from "../src/constants/roles";
import { SpaceStatus } from "../src/constants/statuses";
import { ReviewModel, SpaceModel, UserModel } from "../src/models";
import {
  clearInMemoryDatabase,
  startInMemoryReplicaSet,
  stopInMemoryReplicaSet
} from "./helpers/dbTestHelper";

describe("Database Constraints, Unique Indexes & 2dsphere Geo Queries (Epica 0.2)", () => {
  beforeAll(async () => {
    await startInMemoryReplicaSet();
  }, 30000);

  afterEach(async () => {
    await clearInMemoryDatabase();
  });

  afterAll(async () => {
    await stopInMemoryReplicaSet();
  });

  it("impone l'unicità dell'indirizzo email su User", async () => {
    await UserModel.create({
      email: "mario.rossi@trentoviva.it",
      fullName: "Mario Rossi",
      role: UserRole.LANDLORD
    });

    await expect(
      UserModel.create({
        email: "MARIO.ROSSI@trentoviva.it",
        fullName: "Mario Duplicato",
        role: UserRole.CREATOR
      })
    ).rejects.toThrow(/E11000/);
  });

  it("supporta query geospaziali 2dsphere sui locali sfitti del centro storico di Trento", async () => {
    const landlord = await UserModel.create({
      email: "proprietario@trentoviva.it",
      fullName: "Elena Bianchi",
      role: UserRole.LANDLORD
    });

    // Piazza Duomo, Trento: [11.1211, 46.0679]
    await SpaceModel.create({
      landlordId: landlord._id,
      title: "Bottega Storica Via Belenzani",
      description: "Locale con vetrina su strada pedonale nel cuore di Trento.",
      category: "RETAIL",
      address: "Via Rodolfo Belenzani 18, Trento",
      district: "Centro Storico",
      location: { type: "Point", coordinates: [11.1211, 46.0679] },
      areaSqm: 45,
      dailyRateEur: 90,
      status: SpaceStatus.FREE
    });

    const nearbySpaces = await SpaceModel.find({
      status: SpaceStatus.FREE,
      location: {
        $near: {
          $geometry: { type: "Point", coordinates: [11.1215, 46.0675] },
          $maxDistance: 500
        }
      }
    });

    expect(nearbySpaces).toHaveLength(1);
    expect(nearbySpaces[0].title).toBe("Bottega Storica Via Belenzani");
  });

  it("rifiuta annunci con più di 5 foto o file superiori a 2MB (AC-US02-02)", async () => {
    const landlord = await UserModel.create({
      email: "media.check@trentoviva.it",
      fullName: "Luca Verdi",
      role: UserRole.LANDLORD
    });

    const sixPhotos = Array.from({ length: 6 }, (_, i) => ({
      url: `https://cdn.trentoviva.it/spaces/photo-${i + 1}.jpg`,
      mimeType: "image/jpeg",
      sizeBytes: 500_000,
      kind: "PHOTO" as const
    }));

    await expect(
      SpaceModel.create({
        landlordId: landlord._id,
        title: "Locale con troppe foto",
        description: "Test validazione media embedded.",
        category: "GALLERY",
        address: "Via Manci 40, Trento",
        location: { type: "Point", coordinates: [11.1225, 46.0701] },
        areaSqm: 60,
        dailyRateEur: 120,
        media: sixPhotos
      })
    ).rejects.toThrow(/Massimo 5 foto/);
  });

  it("impedisce recensioni duplicate dallo stesso autore sulla medesima prenotazione", async () => {
    const bookingId = new mongoose.Types.ObjectId();
    const spaceId = new mongoose.Types.ObjectId();
    const authorId = new mongoose.Types.ObjectId();
    const targetUserId = new mongoose.Types.ObjectId();

    await ReviewModel.create({
      bookingId,
      spaceId,
      authorId,
      targetUserId,
      direction: "CREATOR_TO_SPACE",
      rating: 5,
      comment: "Ottima posizione e proprietario disponibile."
    });

    await expect(
      ReviewModel.create({
        bookingId,
        spaceId,
        authorId,
        targetUserId,
        direction: "CREATOR_TO_SPACE",
        rating: 4,
        comment: "Tentativo recensione duplicata."
      })
    ).rejects.toThrow(/E11000/);
  });
});
