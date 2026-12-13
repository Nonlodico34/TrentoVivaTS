import { NextFunction, Request, Response } from "express";
import { AnalyticsService } from "../services/analytics.service";
import { MunicipalityDashboardQueryInput } from "../validators/analytics.validator";

export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService = new AnalyticsService()) {}

  getDashboard = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const query = req.query as unknown as MunicipalityDashboardQueryInput;
      const dashboard = await this.analyticsService.getMunicipalityDashboard(query);
      res.status(200).json(dashboard);
    } catch (error) {
      next(error);
    }
  };

  exportDashboard = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const query = req.query as unknown as MunicipalityDashboardQueryInput & { format?: "csv" | "json" };
      const format = query.format === "json" ? "json" : "csv";
      const dashboard = await this.analyticsService.getMunicipalityDashboard(query);
      const dateStamp = new Date().toISOString().slice(0, 10);

      if (format === "json") {
        res.setHeader("Content-Type", "application/json; charset=utf-8");
        res.setHeader("Content-Disposition", `attachment; filename="trentoviva-analytics-${dateStamp}.json"`);
        res.status(200).json({
          generatedAt: new Date().toISOString(),
          ...dashboard
        });
        return;
      }

      const csv = this.analyticsService.buildCsvExport(dashboard);
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="trentoviva-analytics-${dateStamp}.csv"`);
      res.status(200).send(csv);
    } catch (error) {
      next(error);
    }
  };
}
