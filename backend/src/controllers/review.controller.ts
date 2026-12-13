import { NextFunction, Request, Response } from "express";
import { ApiError } from "../errors/ApiError";
import { ReviewService } from "../services/review.service";
import { CreateBookingReviewBodyInput } from "../validators/review.validator";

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

  listBookingReviews = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.reviewService.listBookingReviews(String(req.params.id));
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
