import { NextFunction, Request, Response } from "express";
import { AuthService } from "../services/auth.service";
import {
  ForgotPasswordBodyInput,
  GoogleAuthBodyInput,
  LoginBodyInput,
  RefreshBodyInput,
  RegisterBodyInput,
  ResetPasswordBodyInput
} from "../validators/auth.validator";

export class AuthController {
  constructor(private readonly authService: AuthService = new AuthService()) {}

  register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const session = await this.authService.register(req.body as RegisterBodyInput);
      res.status(201).json(session);
    } catch (error) {
      next(error);
    }
  };

  login = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const session = await this.authService.login(req.body as LoginBodyInput);
      res.status(200).json(session);
    } catch (error) {
      next(error);
    }
  };

  googleLogin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const session = await this.authService.loginWithGoogle(req.body as GoogleAuthBodyInput);
      res.status(200).json(session);
    } catch (error) {
      next(error);
    }
  };

  refresh = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const session = await this.authService.refresh(req.body as RefreshBodyInput);
      res.status(200).json(session);
    } catch (error) {
      next(error);
    }
  };

  forgotPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.authService.forgotPassword(req.body as ForgotPasswordBodyInput);
      res.status(202).json(result);
    } catch (error) {
      next(error);
    }
  };

  resetPassword = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await this.authService.resetPassword(req.body as ResetPasswordBodyInput);
      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };
}