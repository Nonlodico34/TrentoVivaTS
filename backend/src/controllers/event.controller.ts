import { NextFunction, Request, Response } from "express";
import { EventSearchCriteria } from "../repositories/event.repository";
import { EventService } from "../services/event.service";

export class EventController {
  constructor(private readonly eventService: EventService = new EventService()) {}

  listEvents = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const q = (req.validatedEventsQuery ?? { page: 1, limit: 20 }) as EventSearchCriteria;
      const result = await this.eventService.listPublicEvents(q);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  getEventById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = String(req.params.id);
      const detail = await this.eventService.getPublicEventById(id);
      res.status(200).json(detail);
    } catch (error) {
      next(error);
    }
  };
}
