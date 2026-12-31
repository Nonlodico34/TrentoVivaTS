import { BookingStatus, SpaceStatus } from "../constants/statuses";
import { ApiError } from "../errors/ApiError";
import { BookingModel, EventModel, SpaceModel } from "../models";
import { MunicipalityDashboardQueryInput } from "../validators/analytics.validator";

export interface MunicipalityKpisDto {
  periodDays: number;
  totalApprovedSpaces: number;
  reactivatedSpacesCount: number;
  reactivationRatePercent: number | null;
  occupancyRatePercent: number | null;
  activeOrScheduledPopupsCount: number;
  totalBookingsCount: number;
  totalBookedDays: number;
  averageBookingDurationDays: number | null;
  totalApprovedAreaSqm: number;
  reactivatedAreaSqm: number;
  averageDailyRateEur: number | null;
}

export interface DistrictAnalyticsDto {
  district: string;
  approvedSpaces: number;
  reactivatedSpaces: number;
  reactivationRatePercent: number | null;
  popupsCount: number;
  bookingsCount: number;
  bookedDays: number;
  occupancyRatePercent: number | null;
  totalAreaSqm: number;
  avgDailyRateEur: number | null;
}

export interface TimelineAnalyticsDto {
  period: string;
  bookingsCount: number;
  popupsCount: number;
  bookedDays: number;
  uniqueSpacesReactivated: number;
  occupancyRatePercent: number | null;
}

export interface CategoryAnalyticsDto {
  category: string;
  popupsCount: number;
  sharePercent: number;
}

export interface DurationBucketAnalyticsDto {
  bucket: string;
  bookingsCount: number;
  bookedDays: number;
  sharePercent: number;
}

export interface PopupDensityPointDto {
  lat: number;
  lng: number;
  district: string;
  category: string;
  title: string;
}

export interface MunicipalityDashboardDto {
  filters: {
    from: string;
    to: string;
    district: string | null;
    category: string | null;
  };
  availableDistricts: string[];
  availableCategories: string[];
  kpis: MunicipalityKpisDto;
  byDistrict: DistrictAnalyticsDto[];
  byCategory: CategoryAnalyticsDto[];
  byDurationBucket: DurationBucketAnalyticsDto[];
  timeline: TimelineAnalyticsDto[];
  popupDensityPoints: PopupDensityPointDto[];
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

function parseUtcDateStart(isoDate: string): Date {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0));
}

function parseUtcDateEnd(isoDate: string): Date {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 23, 59, 59, 999));
}

function escapeRegex(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function sanitizeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "N/D";
  let str = String(value).replace(/\r?\n/g, " ").trim();
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (str.includes(";") || str.includes('"')) {
    str = `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function getDurationBucket(days: number): string {
  if (days <= 3) return "1-3 gg";
  if (days <= 7) return "4-7 gg";
  if (days <= 14) return "8-14 gg";
  return "15-30 gg";
}

const DURATION_BUCKET_ORDER = ["1-3 gg", "4-7 gg", "8-14 gg", "15-30 gg"];

export class AnalyticsService {
  async getMunicipalityDashboard(
    query: MunicipalityDashboardQueryInput = {}
  ): Promise<MunicipalityDashboardDto> {
    const now = new Date();
    const defaultFrom = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 90)
    );
    const defaultTo = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 30, 23, 59, 59, 999)
    );

    const fromDate = query.from ? parseUtcDateStart(query.from) : defaultFrom;
    const toDate = query.to ? parseUtcDateEnd(query.to) : defaultTo;

    if (toDate < fromDate) {
      throw ApiError.badRequest(
        "La data di fine periodo (to) deve essere successiva o uguale a (from)"
      );
    }

    const districtFilter = query.district?.trim() || null;
    const districtRegex = districtFilter
      ? new RegExp(`^${escapeRegex(districtFilter)}$`, "i")
      : null;

    const categoryFilter = query.category?.trim() || null;
    const categoryRegex = categoryFilter
      ? new RegExp(`^${escapeRegex(categoryFilter)}$`, "i")
      : null;

    // Liste dinamiche di quartieri e categorie disponibili (senza PII)
    const [rawSpaceDistricts, rawEventDistricts, rawEventCategories] = await Promise.all([
      SpaceModel.distinct("district", {
        isDeleted: false,
        status: { $in: [SpaceStatus.FREE, SpaceStatus.OCCUPIED] }
      }).exec(),
      EventModel.distinct("district", { isPublished: true }).exec(),
      EventModel.distinct("category", { isPublished: true }).exec()
    ]);

    const availableDistricts = Array.from(
      new Set(
        [...rawSpaceDistricts, ...rawEventDistricts]
          .filter((d): d is string => typeof d === "string" && d.trim().length > 0)
          .map((d) => d.trim())
      )
    ).sort((a, b) => a.localeCompare(b, "it"));

    const availableCategories = Array.from(
      new Set(
        rawEventCategories
          .filter((c): c is string => typeof c === "string" && c.trim().length > 0)
          .map((c) => c.trim())
      )
    ).sort((a, b) => a.localeCompare(b, "it"));

    const spaceFilter: Record<string, unknown> = {
      isDeleted: false,
      status: { $in: [SpaceStatus.FREE, SpaceStatus.OCCUPIED] }
    };
    if (districtRegex) {
      spaceFilter.district = districtRegex;
    }

    const approvedSpaces = await SpaceModel.find(spaceFilter)
      .select("_id district areaSqm dailyRateEur")
      .lean()
      .exec();

    const spaceInfoMap = new Map<
      string,
      { district: string; areaSqm: number; dailyRateEur: number }
    >();
    let totalApprovedAreaSqm = 0;
    let totalDailyRateSum = 0;

    for (const sp of approvedSpaces) {
      const dist = sp.district?.trim() || "Centro Storico";
      const area = typeof sp.areaSqm === "number" ? sp.areaSqm : 0;
      const rate = typeof sp.dailyRateEur === "number" ? sp.dailyRateEur : 0;
      spaceInfoMap.set(sp._id.toString(), { district: dist, areaSqm: area, dailyRateEur: rate });
      totalApprovedAreaSqm += area;
      totalDailyRateSum += rate;
    }
    const approvedSpaceIds = approvedSpaces.map((s) => s._id);

    const bookingFilter: Record<string, unknown> = {
      status: { $in: [BookingStatus.CONFIRMED, BookingStatus.ACTIVE, BookingStatus.COMPLETED] },
      startDate: { $lte: toDate },
      endDate: { $gte: fromDate }
    };
    if (districtRegex) {
      bookingFilter.spaceId = { $in: approvedSpaceIds };
    }

    const bookings = await BookingModel.find(bookingFilter)
      .select("spaceId startDate endDate durationDays")
      .lean()
      .exec();

    const eventFilter: Record<string, unknown> = {
      isPublished: true,
      startDate: { $lte: toDate },
      endDate: { $gte: fromDate }
    };
    if (districtRegex) {
      eventFilter.district = districtRegex;
    }
    if (categoryRegex) {
      eventFilter.category = categoryRegex;
    }

    const events = await EventModel.find(eventFilter)
      .select("title category district location startDate endDate")
      .lean()
      .exec();

    const periodDays = Math.max(
      1,
      Math.floor(
        (Date.UTC(toDate.getUTCFullYear(), toDate.getUTCMonth(), toDate.getUTCDate()) -
          Date.UTC(fromDate.getUTCFullYear(), fromDate.getUTCMonth(), fromDate.getUTCDate())) /
          MS_PER_DAY
      ) + 1
    );

    const reactivatedSpaceIds = new Set<string>();
    let totalBookedDays = 0;
    let totalRawDuration = 0;

    const districtStatsMap = new Map<
      string,
      {
        approvedSpaces: number;
        reactivatedSpaceIds: Set<string>;
        popupsCount: number;
        bookingsCount: number;
        bookedDays: number;
        totalAreaSqm: number;
        dailyRateSum: number;
      }
    >();

    const ensureDistrict = (name: string) => {
      const key = name.trim() || "Centro Storico";
      let item = districtStatsMap.get(key);
      if (!item) {
        item = {
          approvedSpaces: 0,
          reactivatedSpaceIds: new Set<string>(),
          popupsCount: 0,
          bookingsCount: 0,
          bookedDays: 0,
          totalAreaSqm: 0,
          dailyRateSum: 0
        };
        districtStatsMap.set(key, item);
      }
      return item;
    };

    for (const sp of approvedSpaces) {
      const dItem = ensureDistrict(sp.district || "Centro Storico");
      dItem.approvedSpaces += 1;
      dItem.totalAreaSqm += typeof sp.areaSqm === "number" ? sp.areaSqm : 0;
      dItem.dailyRateSum += typeof sp.dailyRateEur === "number" ? sp.dailyRateEur : 0;
    }

    const timelineMap = new Map<
      string,
      {
        period: string;
        bookingsCount: number;
        popupsCount: number;
        bookedDays: number;
        reactivatedIds: Set<string>;
      }
    >();

    const ensurePeriod = (dt: Date) => {
      const period = new Date(dt).toISOString().slice(0, 7);
      let item = timelineMap.get(period);
      if (!item) {
        item = {
          period,
          bookingsCount: 0,
          popupsCount: 0,
          bookedDays: 0,
          reactivatedIds: new Set<string>()
        };
        timelineMap.set(period, item);
      }
      return item;
    };

    const durationBucketsMap = new Map<string, { bookingsCount: number; bookedDays: number }>();
    for (const bKey of DURATION_BUCKET_ORDER) {
      durationBucketsMap.set(bKey, { bookingsCount: 0, bookedDays: 0 });
    }

    for (const b of bookings) {
      const spId = b.spaceId.toString();
      const bStart = new Date(b.startDate);
      const bEnd = new Date(b.endDate);
      const overlapStart = bStart > fromDate ? bStart : fromDate;
      const overlapEnd = bEnd < toDate ? bEnd : toDate;
      const overlapDays = Math.max(
        1,
        Math.floor(
          (Date.UTC(
            overlapEnd.getUTCFullYear(),
            overlapEnd.getUTCMonth(),
            overlapEnd.getUTCDate()
          ) -
            Date.UTC(
              overlapStart.getUTCFullYear(),
              overlapStart.getUTCMonth(),
              overlapStart.getUTCDate()
            )) /
            MS_PER_DAY
        ) + 1
      );

      totalBookedDays += overlapDays;
      totalRawDuration += b.durationDays;
      if (spaceInfoMap.has(spId)) {
        reactivatedSpaceIds.add(spId);
      }

      const distName = spaceInfoMap.get(spId)?.district || districtFilter || "Centro Storico";
      const dItem = ensureDistrict(distName);
      dItem.reactivatedSpaceIds.add(spId);
      dItem.bookingsCount += 1;
      dItem.bookedDays += overlapDays;

      const tItem = ensurePeriod(bStart);
      tItem.bookingsCount += 1;
      tItem.bookedDays += overlapDays;
      tItem.reactivatedIds.add(spId);

      const bucketKey = getDurationBucket(b.durationDays);
      const bucket = durationBucketsMap.get(bucketKey)!;
      bucket.bookingsCount += 1;
      bucket.bookedDays += overlapDays;
    }

    const categoryMap = new Map<string, number>();
    const popupDensityPoints: PopupDensityPointDto[] = [];

    for (const ev of events) {
      const distName = ev.district?.trim() || "Centro Storico";
      const dItem = ensureDistrict(distName);
      dItem.popupsCount += 1;

      const tItem = ensurePeriod(new Date(ev.startDate));
      tItem.popupsCount += 1;

      const catKey = ev.category?.trim() || "Altro";
      categoryMap.set(catKey, (categoryMap.get(catKey) ?? 0) + 1);

      if (
        ev.location &&
        Array.isArray(ev.location.coordinates) &&
        ev.location.coordinates.length >= 2
      ) {
        popupDensityPoints.push({
          lat: ev.location.coordinates[1],
          lng: ev.location.coordinates[0],
          district: distName,
          category: catKey,
          title: ev.title
        });
      }
    }

    const totalApprovedSpaces = approvedSpaces.length;
    const occupancyRatePercent =
      totalApprovedSpaces > 0
        ? Number(Math.min(100, (totalBookedDays / (totalApprovedSpaces * periodDays)) * 100).toFixed(2))
        : null;

    const reactivationRatePercent =
      totalApprovedSpaces > 0
        ? Number(((reactivatedSpaceIds.size / totalApprovedSpaces) * 100).toFixed(1))
        : null;

    let reactivatedAreaSqm = 0;
    for (const spId of reactivatedSpaceIds) {
      reactivatedAreaSqm += spaceInfoMap.get(spId)?.areaSqm ?? 0;
    }

    const byDistrict: DistrictAnalyticsDto[] = Array.from(districtStatsMap.entries())
      .map(([district, val]) => {
        const reactivatedCount = val.reactivatedSpaceIds.size;
        return {
          district,
          approvedSpaces: val.approvedSpaces,
          reactivatedSpaces: reactivatedCount,
          reactivationRatePercent:
            val.approvedSpaces > 0
              ? Number(((reactivatedCount / val.approvedSpaces) * 100).toFixed(1))
              : null,
          popupsCount: val.popupsCount,
          bookingsCount: val.bookingsCount,
          bookedDays: val.bookedDays,
          occupancyRatePercent:
            val.approvedSpaces > 0
              ? Number(
                  Math.min(100, (val.bookedDays / (val.approvedSpaces * periodDays)) * 100).toFixed(2)
                )
              : null,
          totalAreaSqm: Math.round(val.totalAreaSqm),
          avgDailyRateEur:
            val.approvedSpaces > 0 ? Number((val.dailyRateSum / val.approvedSpaces).toFixed(2)) : null
        };
      })
      .sort(
        (a, b) =>
          b.bookedDays - a.bookedDays ||
          b.popupsCount - a.popupsCount ||
          b.approvedSpaces - a.approvedSpaces ||
          a.district.localeCompare(b.district, "it")
      );

    const totalEvents = events.length;
    const byCategory: CategoryAnalyticsDto[] = Array.from(categoryMap.entries())
      .map(([category, popupsCount]) => ({
        category,
        popupsCount,
        sharePercent: totalEvents > 0 ? Number(((popupsCount / totalEvents) * 100).toFixed(1)) : 0
      }))
      .sort((a, b) => b.popupsCount - a.popupsCount || a.category.localeCompare(b.category, "it"));

    const totalBookingsCount = bookings.length;
    const byDurationBucket: DurationBucketAnalyticsDto[] = DURATION_BUCKET_ORDER.map((bucket) => {
      const val = durationBucketsMap.get(bucket)!;
      return {
        bucket,
        bookingsCount: val.bookingsCount,
        bookedDays: val.bookedDays,
        sharePercent:
          totalBookingsCount > 0
            ? Number(((val.bookingsCount / totalBookingsCount) * 100).toFixed(1))
            : 0
      };
    });

    const timeline: TimelineAnalyticsDto[] = Array.from(timelineMap.values())
      .map((t) => {
        const [yr, mo] = t.period.split("-").map(Number);
        const daysInMonth = new Date(Date.UTC(yr, mo, 0)).getUTCDate();
        return {
          period: t.period,
          bookingsCount: t.bookingsCount,
          popupsCount: t.popupsCount,
          bookedDays: t.bookedDays,
          uniqueSpacesReactivated: t.reactivatedIds.size,
          occupancyRatePercent:
            totalApprovedSpaces > 0
              ? Number(
                  Math.min(100, (t.bookedDays / (totalApprovedSpaces * daysInMonth)) * 100).toFixed(2)
                )
              : null
        };
      })
      .sort((a, b) => a.period.localeCompare(b.period));

    return {
      filters: {
        from: fromDate.toISOString().slice(0, 10),
        to: toDate.toISOString().slice(0, 10),
        district: districtFilter,
        category: categoryFilter
      },
      availableDistricts,
      availableCategories,
      kpis: {
        periodDays,
        totalApprovedSpaces,
        reactivatedSpacesCount: reactivatedSpaceIds.size,
        reactivationRatePercent,
        occupancyRatePercent,
        activeOrScheduledPopupsCount: totalEvents,
        totalBookingsCount,
        totalBookedDays,
        averageBookingDurationDays:
          totalBookingsCount > 0 ? Number((totalRawDuration / totalBookingsCount).toFixed(1)) : null,
        totalApprovedAreaSqm: Math.round(totalApprovedAreaSqm),
        reactivatedAreaSqm: Math.round(reactivatedAreaSqm),
        averageDailyRateEur:
          totalApprovedSpaces > 0 ? Number((totalDailyRateSum / totalApprovedSpaces).toFixed(2)) : null
      },
      byDistrict,
      byCategory,
      byDurationBucket,
      timeline,
      popupDensityPoints
    };
  }

  buildCsvExport(dashboard: MunicipalityDashboardDto): string {
    const lines: string[] = [];

    // Sezione 1: Riepilogo KPI
    lines.push("SEZIONE;RIEPILOGO_KPI_COMUNE_DI_TRENTO");
    lines.push(
      `Periodo_Dal;${sanitizeCsvCell(dashboard.filters.from)};Periodo_Al;${sanitizeCsvCell(dashboard.filters.to)};Quartiere;${sanitizeCsvCell(dashboard.filters.district ?? "Tutti")};Categoria;${sanitizeCsvCell(dashboard.filters.category ?? "Tutte")}`
    );
    lines.push("Indicatore;Valore");
    lines.push(`Giorni_Periodo;${sanitizeCsvCell(dashboard.kpis.periodDays)}`);
    lines.push(`Locali_Approvati;${sanitizeCsvCell(dashboard.kpis.totalApprovedSpaces)}`);
    lines.push(`Locali_Riattivati;${sanitizeCsvCell(dashboard.kpis.reactivatedSpacesCount)}`);
    lines.push(`Tasso_Riattivazione_Percent;${sanitizeCsvCell(dashboard.kpis.reactivationRatePercent)}`);
    lines.push(`Indice_Occupazione_Percent;${sanitizeCsvCell(dashboard.kpis.occupancyRatePercent)}`);
    lines.push(`Prenotazioni_Confermate;${sanitizeCsvCell(dashboard.kpis.totalBookingsCount)}`);
    lines.push(`Giorni_Occupati_Totali;${sanitizeCsvCell(dashboard.kpis.totalBookedDays)}`);
    lines.push(`Durata_Media_Giorni;${sanitizeCsvCell(dashboard.kpis.averageBookingDurationDays)}`);
    lines.push(`PopUp_Attivi_Programmati;${sanitizeCsvCell(dashboard.kpis.activeOrScheduledPopupsCount)}`);
    lines.push(`Superficie_Approvata_Mq;${sanitizeCsvCell(dashboard.kpis.totalApprovedAreaSqm)}`);
    lines.push(`Superficie_Riattivata_Mq;${sanitizeCsvCell(dashboard.kpis.reactivatedAreaSqm)}`);
    lines.push(`Tariffa_Media_Giornaliera_Eur;${sanitizeCsvCell(dashboard.kpis.averageDailyRateEur)}`);
    lines.push("");

    // Sezione 2: Distribuzione per Quartiere (mantiene prefisso colonne retrocompatibile)
    lines.push("SEZIONE;DISTRIBUZIONE_PER_QUARTIERE");
    lines.push(
      "Quartiere;Locali_Approvati;Locali_Riattivati;PopUp_Attivi;Giorni_Occupati;Prenotazioni;Tasso_Riattivazione_Percent;Occupazione_Percent;Superficie_Totale_Mq;Tariffa_Media_Eur"
    );
    for (const d of dashboard.byDistrict) {
      lines.push(
        [
          sanitizeCsvCell(d.district),
          sanitizeCsvCell(d.approvedSpaces),
          sanitizeCsvCell(d.reactivatedSpaces),
          sanitizeCsvCell(d.popupsCount),
          sanitizeCsvCell(d.bookedDays),
          sanitizeCsvCell(d.bookingsCount),
          sanitizeCsvCell(d.reactivationRatePercent),
          sanitizeCsvCell(d.occupancyRatePercent),
          sanitizeCsvCell(d.totalAreaSqm),
          sanitizeCsvCell(d.avgDailyRateEur)
        ].join(";")
      );
    }
    lines.push("");

    // Sezione 3: Andamento Mensile
    lines.push("SEZIONE;ANDAMENTO_MENSILE");
    lines.push("Mese;Prenotazioni;PopUp_Attivi;Giorni_Occupati;Locali_Riattivati_Unici;Occupazione_Mensile_Percent");
    for (const t of dashboard.timeline) {
      lines.push(
        [
          sanitizeCsvCell(t.period),
          sanitizeCsvCell(t.bookingsCount),
          sanitizeCsvCell(t.popupsCount),
          sanitizeCsvCell(t.bookedDays),
          sanitizeCsvCell(t.uniqueSpacesReactivated),
          sanitizeCsvCell(t.occupancyRatePercent)
        ].join(";")
      );
    }
    lines.push("");

    // Sezione 4: Distribuzione per Categoria
    lines.push("SEZIONE;DISTRIBUZIONE_PER_CATEGORIA");
    lines.push("Categoria;PopUp_Attivi;Quota_Percent");
    for (const c of dashboard.byCategory) {
      lines.push(
        [
          sanitizeCsvCell(c.category),
          sanitizeCsvCell(c.popupsCount),
          sanitizeCsvCell(c.sharePercent)
        ].join(";")
      );
    }
    lines.push("");

    // Sezione 5: Distribuzione per Fascia di Durata
    lines.push("SEZIONE;DISTRIBUZIONE_PER_FASCIA_DURATA");
    lines.push("Fascia_Durata;Prenotazioni;Giorni_Occupati;Quota_Percent");
    for (const b of dashboard.byDurationBucket) {
      lines.push(
        [
          sanitizeCsvCell(b.bucket),
          sanitizeCsvCell(b.bookingsCount),
          sanitizeCsvCell(b.bookedDays),
          sanitizeCsvCell(b.sharePercent)
        ].join(";")
      );
    }

    return "\uFEFF" + lines.join("\r\n");
  }
}