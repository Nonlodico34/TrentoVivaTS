import { UserRole } from "../constants/roles";
import { NextFunction, Request, Response } from "express";
import { EventSearchCriteria } from "../repositories/event.repository";
import { EventService } from "../services/event.service";

export class EventController {
  constructor(private readonly eventService: EventService = new EventService()) {}

  listEvents = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const startNs = process.hrtime.bigint();
    try {
      const q = (req.validatedEventsQuery ?? { page: 1, limit: 20 }) as EventSearchCriteria;
      const result = await this.eventService.listPublicEvents(q);
      const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1_000_000;
      res.setHeader("X-Response-Time-Ms", elapsedMs.toFixed(2));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  getRecommendedEvents = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const startNs = process.hrtime.bigint();
    try {
      const rawLimit = Number(req.query.limit ?? 12);
      const limit = Number.isFinite(rawLimit) && rawLimit >= 1 && rawLimit <= 50 ? Math.floor(rawLimit) : 12;
      const result = await this.eventService.getRecommendedEvents(req.authUser?.userId, limit);
      const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1_000_000;
      res.setHeader("X-Response-Time-Ms", elapsedMs.toFixed(2));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  getEventById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    const startNs = process.hrtime.bigint();
    try {
      const id = String(req.params.id);
      const isAdmin = Boolean(
        req.authUser &&
          (req.authUser.role === UserRole.ADMIN ||
            (Array.isArray(req.authUser.roles) && req.authUser.roles.includes(UserRole.ADMIN)))
      );
      const viewer = req.authUser?.userId
        ? { userId: req.authUser.userId, isAdmin }
        : undefined;
      const detail = await this.eventService.getPublicEventById(id, viewer);
      const elapsedMs = Number(process.hrtime.bigint() - startNs) / 1_000_000;
      res.setHeader("X-Response-Time-Ms", elapsedMs.toFixed(2));
      res.status(200).json(detail);
    } catch (error) {
      next(error);
    }
  };
}
