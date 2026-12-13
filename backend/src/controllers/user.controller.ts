import { NextFunction, Request, Response } from "express";
import { UserService } from "../services/user.service";
import { UpdateMyProfileBodyInput } from "../validators/user.validator";

export class UserController {
  constructor(private readonly userService: UserService = new UserService()) {}

  getMe = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const profile = await this.userService.getMyProfile(req.authUser!.userId!);
      res.status(200).json(profile);
    } catch (error) {
      next(error);
    }
  };

  updateMe = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const updated = await this.userService.updateMyProfile(
        req.authUser!.userId!,
        req.body as UpdateMyProfileBodyInput
      );
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  };

  deleteMe = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.userService.deleteMyAccountGdpr(req.authUser!.userId!);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  listMyFavorites = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.userService.listFavoriteEvents(req.authUser!.userId!);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  addMyFavorite = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.userService.addFavoriteEvent(
        req.authUser!.userId!,
        String(req.params.eventId)
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  removeMyFavorite = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.userService.removeFavoriteEvent(
        req.authUser!.userId!,
        String(req.params.eventId)
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  getPublicProfile = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const profile = await this.userService.getPublicProfile(String(req.params.id));
      res.status(200).json(profile);
    } catch (error) {
      next(error);
    }
  };
}
