import { BookingStatus, SpaceStatus } from "../constants/statuses";
import { ApiError } from "../errors/ApiError";
import { BookingModel, EventModel, SpaceModel } from "../models";
import { MunicipalityDashboardQueryInput } from "../validators/analytics.validator";

export interface MunicipalityKpisDto {
  totalApprovedSpaces: number;
  reactivatedSpacesCount: number;
  occupancyRatePercent: number;
  activeOrScheduledPopupsCount: number;
  totalBookedDays: number;
  averageBookingDurationDays: number;
}

export interface DistrictAnalyticsDto {
  district: string;
  approvedSpaces: number;
  reactivatedSpaces: number;
  popupsCount: number;
  bookedDays: number;
}

export interface TimelineAnalyticsDto {
  period: string;
  bookingsCount: number;
  popupsCount: number;
  bookedDays: number;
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
  };
  kpis: MunicipalityKpisDto;
  byDistrict: DistrictAnalyticsDto[];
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

export class AnalyticsService {
  async getMunicipalityDashboard(
    query: MunicipalityDashboardQueryInput = {}
  ): Promise<MunicipalityDashboardDto> {
    const now = new Date();
    const defaultFrom = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 90));
    const defaultTo = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 30, 23, 59, 59, 999));

    const fromDate = query.from ? parseUtcDateStart(query.from) : defaultFrom;
    const toDate = query.to ? parseUtcDateEnd(query.to) : defaultTo;

    if (toDate < fromDate) {
      throw ApiError.badRequest("La data di fine periodo (to) deve essere successiva o uguale a (from)");
    }

    const districtFilter = query.district?.trim() || null;
    const districtRegex = districtFilter ? new RegExp(`^${escapeRegex(districtFilter)}$`, "i") : null;

    const spaceFilter: Record<string, unknown> = {
      isDeleted: false,
      status: { $in: [SpaceStatus.FREE, SpaceStatus.OCCUPIED] }
    };
    if (districtRegex) {
      spaceFilter.district = districtRegex;
    }

    const approvedSpaces = await SpaceModel.find(spaceFilter)
      .select("_id district")
      .lean()
      .exec();

    const spaceDistrictMap = new Map<string, string>();
    for (const sp of approvedSpaces) {
      spaceDistrictMap.set(sp._id.toString(), sp.district || "Centro Storico");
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

    const events = await EventModel.find(eventFilter)
      .select("title category district location startDate endDate")
      .lean()
      .exec();

    // Calcolo KPI aggregati (zero PII)
    const reactivatedSpaceIds = new Set<string>();
    let totalBookedDays = 0;
    let totalRawDuration = 0;

    const districtStatsMap = new Map<
      string,
      {
        approvedSpaces: number;
        reactivatedSpaceIds: Set<string>;
        popupsCount: number;
        bookedDays: number;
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
          bookedDays: 0
        };
        districtStatsMap.set(key, item);
      }
      return item;
    };

    for (const sp of approvedSpaces) {
      const dItem = ensureDistrict(sp.district || "Centro Storico");
      dItem.approvedSpaces += 1;
    }

    const timelineMap = new Map<
      string,
      { period: string; bookingsCount: number; popupsCount: number; bookedDays: number }
    >();

    const ensurePeriod = (dt: Date) => {
      const period = new Date(dt).toISOString().slice(0, 7);
      let item = timelineMap.get(period);
      if (!item) {
        item = { period, bookingsCount: 0, popupsCount: 0, bookedDays: 0 };
        timelineMap.set(period, item);
      }
      return item;
    };

    for (const b of bookings) {
      const spId = b.spaceId.toString();
      const bStart = new Date(b.startDate);
      const bEnd = new Date(b.endDate);
      const overlapStart = bStart > fromDate ? bStart : fromDate;
      const overlapEnd = bEnd < toDate ? bEnd : toDate;
      const overlapDays = Math.max(
        1,
        Math.floor(
          (Date.UTC(overlapEnd.getUTCFullYear(), overlapEnd.getUTCMonth(), overlapEnd.getUTCDate()) -
            Date.UTC(overlapStart.getUTCFullYear(), overlapStart.getUTCMonth(), overlapStart.getUTCDate())) /
            MS_PER_DAY
        ) + 1
      );

      totalBookedDays += overlapDays;
      totalRawDuration += b.durationDays;
      if (spaceDistrictMap.has(spId)) {
        reactivatedSpaceIds.add(spId);
      }

      const distName = spaceDistrictMap.get(spId) || districtFilter || "Centro Storico";
      const dItem = ensureDistrict(distName);
      dItem.reactivatedSpaceIds.add(spId);
      dItem.bookedDays += overlapDays;

      const tItem = ensurePeriod(bStart);
      tItem.bookingsCount += 1;
      tItem.bookedDays += overlapDays;
    }

    const popupDensityPoints: PopupDensityPointDto[] = [];
    for (const ev of events) {
      const distName = ev.district || "Centro Storico";
      const dItem = ensureDistrict(distName);
      dItem.popupsCount += 1;

      const tItem = ensurePeriod(new Date(ev.startDate));
      tItem.popupsCount += 1;

      if (ev.location && Array.isArray(ev.location.coordinates) && ev.location.coordinates.length >= 2) {
        popupDensityPoints.push({
          lat: ev.location.coordinates[1],
          lng: ev.location.coordinates[0],
          district: distName,
          category: ev.category,
          title: ev.title
        });
      }
    }

    const periodDays = Math.max(
      1,
      Math.floor(
        (Date.UTC(toDate.getUTCFullYear(), toDate.getUTCMonth(), toDate.getUTCDate()) -
          Date.UTC(fromDate.getUTCFullYear(), fromDate.getUTCMonth(), fromDate.getUTCDate())) /
          MS_PER_DAY
      ) + 1
    );

    const totalApprovedSpaces = approvedSpaces.length;
    const occupancyRatePercent =
      totalApprovedSpaces > 0
        ? Number(Math.min(100, (totalBookedDays / (totalApprovedSpaces * periodDays)) * 100).toFixed(2))
        : 0;

    const byDistrict: DistrictAnalyticsDto[] = Array.from(districtStatsMap.entries())
      .map(([district, val]) => ({
        district,
        approvedSpaces: val.approvedSpaces,
        reactivatedSpaces: val.reactivatedSpaceIds.size,
        popupsCount: val.popupsCount,
        bookedDays: val.bookedDays
      }))
      .sort(
        (a, b) =>
          b.bookedDays - a.bookedDays ||
          b.popupsCount - a.popupsCount ||
          b.approvedSpaces - a.approvedSpaces ||
          a.district.localeCompare(b.district)
      );

    const timeline: TimelineAnalyticsDto[] = Array.from(timelineMap.values()).sort((a, b) =>
      a.period.localeCompare(b.period)
    );

    return {
      filters: {
        from: fromDate.toISOString().slice(0, 10),
        to: toDate.toISOString().slice(0, 10),
        district: districtFilter
      },
      kpis: {
        totalApprovedSpaces,
        reactivatedSpacesCount: reactivatedSpaceIds.size,
        occupancyRatePercent,
        activeOrScheduledPopupsCount: events.length,
        totalBookedDays,
        averageBookingDurationDays:
          bookings.length > 0 ? Number((totalRawDuration / bookings.length).toFixed(1)) : 0
      },
      byDistrict,
      timeline,
      popupDensityPoints
    };
  }

  buildCsvExport(dashboard: MunicipalityDashboardDto): string {
    const header = "Quartiere;Locali_Approvati;Locali_Riattivati;PopUp_Attivi;Giorni_Occupati";
    const rows = dashboard.byDistrict.map(
      (d) => `${d.district};${d.approvedSpaces};${d.reactivatedSpaces};${d.popupsCount};${d.bookedDays}`
    );
    return [header, ...rows].join("\r\n");
  }
}
