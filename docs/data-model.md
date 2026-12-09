# Modello Dati & Collezioni MongoDB — Trento Viva

- **Versione:** 1.0 (Sprint 0 Baseline)
- **Implementazione Mongoose:** `backend/src/models/*.model.ts`
- **Vincoli di scope:** Nessun campo o collezione per Gamification (`RF-07`) o TARI/IMU (`RF-11`).

---

## 1. Collezioni e Relazioni Logiche

1. **`users` (`UserModel`)**
   - Campi chiave: `_id`, `email` (unique, lowercase), `passwordHash` (`select: false`), `googleId` (sparse), `fullName`, `role` (`CITIZEN | CREATOR | LANDLORD | ADMIN | PUBLIC_ENTITY`), `organizationName`, `vatOrTaxCode`, `preferredCategories[]`, `favoriteEventIds[]` (ref `Event`), `isAnonymized`, `anonymizedAt`.
   - Indici: `{ email: 1 }` (unique), `{ role: 1 }`.

2. **`spaces` (`SpaceModel`)**
   - Campi chiave: `_id`, `landlordId` (ref `User`), `title`, `description`, `category`, `address`, `district`, `location` (`GeoJSON Point [lng, lat]`), `areaSqm`, `dailyRateEur`, `amenities[]`, `media[]` (embedded: max 5 `PHOTO`, max `2MB`/file), `status` (`SpaceStatus`), `rejectionReason`, `validatedBy`, `validatedAt`, `unavailablePeriods[]`, `averageRating`, `reviewsCount`.
   - Indici: `{ location: "2dsphere" }`, `{ status: 1, category: 1, dailyRateEur: 1 }`, `{ landlordId: 1, status: 1 }`.

3. **`bookings` (`BookingModel`)**
   - Campi chiave: `_id`, `spaceId` (ref `Space`), `creatorId` (ref `User`), `landlordId` (ref `User`), `startDate`, `endDate`, `durationDays` (`1..30`), `fees` embedded (`baseRentEur`, `creatorFeeEur`, `landlordFeeEur`, `totalChargedToCreatorEur`, `netPayoutToLandlordEur`), `payment` embedded (`status`, `receiptId`, `provider`, `paidAt`), `status` (`BookingStatus`), `cancellationReason`, `cancelledAt`.
   - Indici: `{ spaceId: 1, status: 1, startDate: 1, endDate: 1 }`, `{ creatorId: 1, createdAt: -1 }`, `{ landlordId: 1, createdAt: -1 }`.

4. **`contracts` (`ContractModel`)**
   - Campi chiave: `_id`, `bookingId` (ref `Booking`, unique), `contractNumber` (unique), `renderedHtml`, `otpCodeHash` (`select: false`), `otpExpiresAt`, `otpAttempts`, `isSigned`, `signedAt`, `signerIp`.
   - Indici: `{ bookingId: 1 }` (unique), `{ contractNumber: 1 }` (unique).

5. **`events` (`EventModel`)**
   - Campi chiave: `_id`, `bookingId` (ref `Booking`, unique), `spaceId` (ref `Space`), `creatorId` (ref `User`), `title`, `description`, `category`, `openingHours`, `coverImageUrl`, `address`, `district`, `location` (`GeoJSON Point`), `startDate`, `endDate`, `isPublished`.
   - Indici: `{ bookingId: 1 }` (unique), `{ location: "2dsphere" }`, `{ isPublished: 1, startDate: 1, endDate: 1 }`, `{ category: 1, isPublished: 1 }`.

6. **`reviews` (`ReviewModel`)**
   - Campi chiave: `_id`, `bookingId` (ref `Booking`), `spaceId` (ref `Space`), `authorId` (ref `User`), `targetUserId` (ref `User`), `direction` (`CREATOR_TO_SPACE | LANDLORD_TO_CREATOR`), `rating` (`1..5`), `comment`.
   - Indici: `{ bookingId: 1, authorId: 1 }` (unique), `{ spaceId: 1, createdAt: -1 }`, `{ targetUserId: 1, createdAt: -1 }`.
