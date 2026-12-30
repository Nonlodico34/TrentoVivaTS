import { UserRole } from "../constants/roles";
import { NextFunction, Request, Response } from "express";
import { ApiError } from "../errors/ApiError";
import { ReviewService } from "../services/review.service";
import { CreateBookingReviewBodyInput, ReplyReviewBodyInput } from "../validators/review.validator";

export class ReviewController {
  constructor(private readonly reviewService: ReviewService = new ReviewService()) {}

  createBookingReview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser?.userId) {
        throw ApiError.unauthorized();
      }
      const created = await this.reviewService.submitBookingReview(
        String(req.params.id),
        req.authUser.userId,
        req.body as CreateBookingReviewBodyInput
      );
      res.status(201).json(created);
    } catch (error) {
      next(error);
    }
  };

  updateBookingReview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser?.userId) {
        throw ApiError.unauthorized();
      }
      const updated = await this.reviewService.updateBookingReview(
        String(req.params.id),
        String(req.params.reviewId),
        req.authUser.userId,
        req.body as CreateBookingReviewBodyInput
      );
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  };

  replyToReview = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser?.userId) {
        throw ApiError.unauthorized();
      }
      const updated = await this.reviewService.replyToReview(
        String(req.params.reviewId),
        req.authUser.userId,
        req.body as ReplyReviewBodyInput
      );
      res.status(200).json(updated);
    } catch (error) {
      next(error);
    }
  };

  listBookingReviews = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.reviewService.listBookingReviews(
        String(req.params.id),
        req.authUser?.userId
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  listSpaceReviews = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const isAdmin = Boolean(
        req.authUser &&
          (req.authUser.role === UserRole.ADMIN ||
            (Array.isArray(req.authUser.roles) && req.authUser.roles.includes(UserRole.ADMIN)))
      );
      const viewer = req.authUser?.userId
        ? { userId: req.authUser.userId, isAdmin }
        : undefined;
      const result = await this.reviewService.listSpaceReviews(String(req.params.id), viewer);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  listUserReviews = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.reviewService.listUserReceivedReviews(String(req.params.id));
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };
}
