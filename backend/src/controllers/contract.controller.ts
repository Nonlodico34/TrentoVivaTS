import { NextFunction, Request, Response } from "express";
import { ApiError } from "../errors/ApiError";
import { ContractService } from "../services/contract.service";

export class ContractController {
  constructor(private readonly contractService: ContractService = new ContractService()) {}

  getContract = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser?.userId) {
        throw ApiError.unauthorized();
      }
      const bookingId = String(req.params.id);
      const contract = await this.contractService.getOrCreateContractForBooking(bookingId, {
        userId: req.authUser.userId,
        roles: req.authUser.roles ?? [req.authUser.role]
      });
      res.status(200).json(contract);
    } catch (error) {
      next(error);
    }
  };

  acceptContract = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser?.userId) {
        throw ApiError.unauthorized();
      }
      const bookingId = String(req.params.id);
      const result = await this.contractService.acceptOrRejectContract(
        bookingId,
        {
          userId: req.authUser.userId,
          roles: req.authUser.roles ?? [req.authUser.role],
          ipAddress: req.ip
        },
        req.body ?? {}
      );
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  downloadContract = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser?.userId) {
        throw ApiError.unauthorized();
      }
      const bookingId = String(req.params.id);
      const format = req.query.format === "html" ? "html" : "pdf";
      const file = await this.contractService.downloadContractDocument(
        bookingId,
        {
          userId: req.authUser.userId,
          roles: req.authUser.roles ?? [req.authUser.role]
        },
        format
      );
      res.setHeader("Content-Type", file.contentType);
      res.setHeader("Content-Disposition", `attachment; filename="${file.filename}"`);
      res.status(200).send(file.content);
    } catch (error) {
      next(error);
    }
  };

  downloadReceipt = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser?.userId) {
        throw ApiError.unauthorized();
      }
      const bookingId = String(req.params.id);
      const format = req.query.format === "html" ? "html" : "pdf";
      const file = await this.contractService.downloadReceiptDocument(
        bookingId,
        {
          userId: req.authUser.userId,
          roles: req.authUser.roles ?? [req.authUser.role]
        },
        format
      );
      res.setHeader("Content-Type", file.contentType);
      res.setHeader("Content-Disposition", `attachment; filename="${file.filename}"`);
      res.status(200).send(file.content);
    } catch (error) {
      next(error);
    }
  };

  downloadTaxReceipt730 = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      if (!req.authUser?.userId) {
        throw ApiError.unauthorized();
      }
      const bookingId = String(req.params.id);
      const file = await this.contractService.downloadTaxReceipt730Pdf(bookingId, {
        userId: req.authUser.userId,
        roles: req.authUser.roles ?? [req.authUser.role]
      });
      res.setHeader("Content-Type", file.contentType);
      res.setHeader("Content-Disposition", `attachment; filename="${file.filename}"`);
      res.status(200).send(file.content);
    } catch (error) {
      next(error);
    }
  };

  downloadHandoverReport = async (
    req: Request,
    res: Response,
    next: NextFunction
  ): Promise<void> => {
    try {
      if (!req.authUser?.userId) {
        throw ApiError.unauthorized();
      }
      const bookingId = String(req.params.id);
      const file = await this.contractService.downloadHandoverReportPdf(bookingId, {
        userId: req.authUser.userId,
        roles: req.authUser.roles ?? [req.authUser.role]
      });
      res.setHeader("Content-Type", file.contentType);
      res.setHeader("Content-Disposition", `attachment; filename="${file.filename}"`);
      res.status(200).send(file.content);
    } catch (error) {
      next(error);
    }
  };
}
