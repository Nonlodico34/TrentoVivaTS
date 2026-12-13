import {
  CREATOR_SERVICE_FEE_RATE,
  LANDLORD_PLATFORM_FEE_RATE
} from "../constants/fees";

export interface ExactSplitFeeBreakdown {
  baseRentEur: number;
  creatorFeeEur: number;
  landlordFeeEur: number;
  totalChargedToCreatorEur: number;
  netPayoutToLandlordEur: number;
  platformRevenueEur: number;
}

function centsToEur(cents: number): number {
  return Math.round(cents) / 100;
}

/**
 * Motore di calcolo exact-decimal in centesimi interi per le commissioni split-fee (RF-10):
 * - +10% a carico del Creatore (AC-US03-02)
 * - -5% trattenuta piattaforma a carico del Proprietario (AC-US03-05)
 */
export class FeeCalculatorService {
  calculate(dailyRateEur: number, durationDays: number): ExactSplitFeeBreakdown {
    const dailyRateCents = Math.round(dailyRateEur * 100);
    const baseRentCents = dailyRateCents * durationDays;

    const creatorFeeCents = Math.round(baseRentCents * CREATOR_SERVICE_FEE_RATE);
    const landlordFeeCents = Math.round(baseRentCents * LANDLORD_PLATFORM_FEE_RATE);

    const totalChargedCents = baseRentCents + creatorFeeCents;
    const netPayoutCents = baseRentCents - landlordFeeCents;
    const platformRevenueCents = creatorFeeCents + landlordFeeCents;

    return {
      baseRentEur: centsToEur(baseRentCents),
      creatorFeeEur: centsToEur(creatorFeeCents),
      landlordFeeEur: centsToEur(landlordFeeCents),
      totalChargedToCreatorEur: centsToEur(totalChargedCents),
      netPayoutToLandlordEur: centsToEur(netPayoutCents),
      platformRevenueEur: centsToEur(platformRevenueCents)
    };
  }
}
